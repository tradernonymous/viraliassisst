"""One text map of a whole video: the stage that makes a reference readable.

Composes the existing workers - scenes (shot boundaries), OCR (text per
sampled frame), ASR (word-timed transcript), beats (onsets) - and adds per-shot
measurements computed directly from decoded frames with OpenCV/NumPy:

  - duration, start/end frame
  - mean luminance and contrast (std of luma)
  - dominant colors (k-means on a downscaled frame)
  - motion energy (mean absolute frame difference inside the shot)
  - text (OCR boxes grouped into the shot, with their normalized position)
  - transcript words spoken during the shot

This is NOT visual understanding. It measures pixels and reads text; it cannot
say "this is a person holding a mug". Semantic facts come from the transcript,
the captions, or a user note - never invented here.
"""
import os
import subprocess
import tempfile


def _probe(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,r_frame_rate,nb_frames:format=duration",
         "-of", "json", path],
        capture_output=True,
    )
    if r.returncode != 0:
        return None
    import json
    data = json.loads(r.stdout.decode("utf8", "replace") or "{}")
    stream = (data.get("streams") or [{}])[0]
    num, _, den = str(stream.get("r_frame_rate") or "30/1").partition("/")
    fps = (float(num) / float(den or 1)) if float(den or 1) else 30.0
    return {
        "width": int(stream.get("width") or 0),
        "height": int(stream.get("height") or 0),
        "fps": round(fps, 3),
        "durationSec": round(float(data.get("format", {}).get("duration") or 0), 3),
    }


def _runs(times, gap=0.75):
    """Group sorted times into [start, end] runs no further apart than `gap`."""
    runs = []
    for t in times:
        if runs and t - runs[-1][1] <= gap:
            runs[-1][1] = t
        else:
            runs.append([t, t])
    return runs


def _shot_frames(cap, cv2, np, start_sec, end_sec, fps, max_frames):
    """Measure a shot by sampling evenly spaced frames across its whole span.

    Decoding every frame of a long shot is wasteful and, worse, capping the
    count would measure only the shot's beginning. Seek to evenly spaced times
    instead, so a 30 s shot and a 2 s shot are both described by their span.
    """
    duration = end_sec - start_sec
    step = max(1.0 / fps, duration / max_frames) if max_frames > 0 else 1.0 / fps
    prev = None
    luma_sum, luma_n, motion_sum = 0.0, 0, 0.0
    color_sample = []
    t = start_sec
    while t < end_sec:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            break
        small = cv2.resize(frame, (160, 90), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)
        luma_sum += float(gray.mean())
        luma_n += 1
        if prev is not None:
            motion_sum += float(np.abs(gray - prev).mean())
        prev = gray
        rgb = small[:, :, ::-1].reshape(-1, 3).astype(np.float32)
        color_sample.append(rgb[::7])
        t += step
    if not color_sample:
        return None
    # Dominant colors: k-means on a sample of the shot's pixels.
    sample = np.vstack(color_sample)
    sample = sample[::max(1, sample.shape[0] // 3000)]
    k = min(3, len(sample))
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 1.0)
    _, labels, centers = cv2.kmeans(sample, k, None, crit, 2, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.ravel(), minlength=k)
    order = np.argsort(-counts)
    colors = [
        {"hex": "#%02X%02X%02X" % tuple(int(round(c)) for c in centers[i][:3]),
         "share": round(float(counts[i]) / counts.sum(), 3)}
        for i in order
    ]
    return {
        "meanLuma": round(luma_sum / max(1, luma_n), 1),
        "motionEnergy": round(motion_sum / max(1, luma_n - 1), 2),
        "dominantColors": colors,
        "framesMeasured": luma_n,
    }


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    try:
        import cv2
        import numpy as np
    except ImportError as exc:
        return {"status": "unavailable", "error": f"opencv/numpy not installed: {exc}"}

    meta = _probe(input_path)
    if not meta:
        return {"status": "error", "error": "ffprobe could not read the video"}
    fps = meta["fps"] or 30.0
    duration = meta["durationSec"]

    # --- the existing workers, in dependency order. A source without audio
    # still maps: ASR and beats are skipped with an explicit reason instead of
    # failing the stage.
    from . import asr, beats, ocr, scenes

    has_audio = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", input_path],
        capture_output=True,
    ).stdout.strip() != b""

    scene_res = scenes.run(input_path, out_dir, {"threshold": float(params.get("sceneThreshold", 27.0))})
    ocr_res = ocr.run(input_path, out_dir, {
        "sampleSec": float(params.get("ocrSampleSec", 1.0)),
        "maxFrames": int(params.get("ocrMaxFrames", 240)),
    })
    if has_audio:
        asr_res = asr.run(input_path, out_dir, {"model": params.get("asrModel", "small"), "device": params.get("asrDevice", "cpu")})
        beats_res = beats.run(input_path, out_dir, {})
    else:
        skip = "source has no audio stream; stage skipped"
        asr_res, beats_res = {"status": "skipped", "reason": skip, "segments": []}, {"status": "skipped", "reason": skip, "onsets": []}

    cuts = [0.0] + list(scene_res.get("cuts") or []) + [duration]
    cut_times = sorted(set(round(c, 3) for c in cuts))

    # OCR boxes into absolute-time triples, so a shot can claim the ones inside it.
    ocr_boxes = []
    for f in (ocr_res.get("frames") or []):
        for b in f.get("boxes") or []:
            ocr_boxes.append({"timeSec": f["timeSec"], "text": b.get("text", ""), "ny": b.get("ny"), "nx": b.get("nx"), "confidence": b.get("confidence")})

    words = []
    for seg in (asr_res.get("segments") or []):
        words.extend(seg.get("words") or [])

    # --- per-shot measurements
    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        return {"status": "error", "error": "could not open video"}
    max_shot_frames = int(params.get("maxShotFrames", 90))
    shots = []
    for i in range(len(cut_times) - 1):
        start, end = cut_times[i], cut_times[i + 1]
        if end - start < 0.05:
            continue
        measured = _shot_frames(cap, cv2, np, start, end, fps, max_shot_frames) or {}
        text = [
            {"text": b["text"], "ny": b["ny"], "nx": b["nx"]}
            for b in ocr_boxes
            if start - 0.01 <= b["timeSec"] < end and b["text"].strip()
        ]
        # Dedupe repeated OCR of the same line across sampled frames.
        seen, uniq = set(), []
        for t in text:
            key = t["text"].strip().lower()
            if key not in seen:
                seen.add(key)
                uniq.append(t)
        # Where the text sits and how big it is: a template match needs the
        # caption band and a font-size proxy, not just the words.
        text_style = None
        if uniq:
            entries = [b for b in ocr_boxes if start - 0.01 <= b["timeSec"] < end and b["text"].strip() and b.get("ny") is not None]
            ny = sorted(e["ny"] for e in entries)
            nh = sorted(e["nh"] for e in entries if e.get("nh"))
            median = lambda xs: xs[len(xs) // 2] if xs else None
            mny = median(ny)
            text_style = {
                "boxCount": len(entries),
                "medianNy": None if mny is None else round(mny, 3),
                "band": None if mny is None else ("top" if mny < 0.33 else "middle" if mny < 0.66 else "bottom"),
                "medianHeight": None if not nh else round(median(nh), 4),
                "ySpread": None if not ny else round(ny[-1] - ny[0], 3),
            }
        spoken = [w["word"].strip() for w in words if start <= float(w.get("start", 0)) < end]
        shots.append({
            "index": i,
            "startSec": round(start, 3),
            "endSec": round(end, 3),
            "durationSec": round(end - start, 3),
            "startFrame": int(round(start * fps)),
            **measured,
            "text": uniq,
            "textStyle": text_style,
            "transcript": " ".join(spoken)[:400],
        })
    cap.release()

    # --- whole-video rhythm
    onsets = list(beats_res.get("onsets") or [])
    cut_hits = []
    for c in cut_times[1:-1]:
        near = min((abs(c - o) for o in onsets), default=None)
        cut_hits.append({"cutSec": c, "nearestOnsetSec": near, "deltaSec": None if near is None else round(near, 3)})

    motif_runs = _runs([c for c in cut_times[1:-1]])
    inter_cut = [round(cut_times[i + 1] - cut_times[i], 3) for i in range(len(cut_times) - 1)]
    mean_shot = sum(inter_cut) / len(inter_cut) if inter_cut else None

    return {
        "status": "ok",
        "tool": "avs-video-map/0.1",
        "input": os.path.basename(input_path),
        "video": meta,
        "summary": {
            "shotCount": len(shots),
            "meanShotSec": None if mean_shot is None else round(mean_shot, 3),
            "shortestShotSec": min(inter_cut) if inter_cut else None,
            "longestShotSec": max(inter_cut) if inter_cut else None,
            "bpm": beats_res.get("bpm"),
            "onsetCount": len(onsets),
            "transcriptSegments": len(asr_res.get("segments") or []),
            "ocrFramesWithText": ocr_res.get("framesWithText"),
            "burnedInSubtitles": (ocr_res.get("burnedInSubtitles") or {}).get("detected"),
        },
        "shots": shots,
        "cutRhythm": {
            "cutTimesSec": cut_times[1:-1],
            "groups": [{"startSec": a, "endSec": b, "cuts": sum(1 for c in cut_times[1:-1] if a <= c <= b)} for a, b in motif_runs],
            "cutsVsOnsets": cut_hits,
            "note": "deltaSec is |cut - nearest onset|; small deltas suggest cut-on-beat, large ones off-beat or dialogue-led.",
        },
        "onsetsSec": onsets,
        "transcript": {"segments": asr_res.get("segments") or []},
        "sources": {
            "scenes": scene_res.get("tool"),
            "ocr": ocr_res.get("tool"),
            "asr": asr_res.get("model") if asr_res.get("status") == "ok" else asr_res.get("reason"),
            "beats": beats_res.get("tool") if beats_res.get("status") == "ok" else beats_res.get("reason"),
        },
        "notes": [
            "Measured, not understood: pixels, text and timings only. No claim about what appears on screen beyond OCR'd text.",
            "Motion energy is a mean frame difference inside a shot; compare shots to each other, not to an absolute scale.",
            "Dominant colors are k-means centers of a frame sample, not a grade analysis.",
        ],
    }
