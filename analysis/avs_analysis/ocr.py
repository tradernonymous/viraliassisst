"""Sampled OCR: RapidOCR (ONNX) preferred, Tesseract CLI fallback.

Benchmarked 2026-12-11 on a burned-caption frame: RapidOCR found the
stylized caption (conf 0.94, correct box) that Tesseract missed entirely.
Text and regions only - not visual understanding.
"""
import os
import shutil
import subprocess
import tempfile

_ENGINE = None
_ENGINE_TRIED = False


def _rapidocr_engine():
    global _ENGINE, _ENGINE_TRIED
    if _ENGINE_TRIED:
        return _ENGINE
    _ENGINE_TRIED = True
    try:
        from rapidocr_onnxruntime import RapidOCR
        _ENGINE = RapidOCR()
    except Exception:
        _ENGINE = None
    return _ENGINE


def _rapidocr_boxes(image_path):
    """Same box shape as _tesseract_tsv, or None when RapidOCR is unavailable."""
    engine = _rapidocr_engine()
    if engine is None:
        return None
    try:
        result, _elapse = engine(image_path)
    except Exception:
        return None
    rows = []
    for box, text, score in (result or []):
        xs = [float(p[0]) for p in box]
        ys = [float(p[1]) for p in box]
        rows.append({
            "text": text,
            "conf": round(float(score), 3),
            "x": int(min(xs)), "y": int(min(ys)),
            "w": int(max(xs) - min(xs)), "h": int(max(ys) - min(ys)),
        })
    return rows


def _tesseract_tsv(image_path):
    if not shutil.which("tesseract"):
        return None
    out = subprocess.run(
        ["tesseract", image_path, "stdout", "tsv", "--psm", "6"],
        capture_output=True, text=True, timeout=120,
    )
    if out.returncode != 0:
        return []
    rows = []
    lines = out.stdout.splitlines()
    if not lines:
        return rows
    header = lines[0].split("\t")
    idx = {name: i for i, name in enumerate(header)}
    for line in lines[1:]:
        parts = line.split("\t")
        if len(parts) < len(header):
            continue
        try:
            conf = float(parts[idx["conf"]])
        except ValueError:
            continue
        text = parts[idx["text"]].strip()
        if not text or conf < 40:
            continue
        rows.append({
            "text": text,
            "conf": round(conf / 100.0, 3),
            "x": int(parts[idx["left"]]),
            "y": int(parts[idx["top"]]),
            "w": int(parts[idx["width"]]),
            "h": int(parts[idx["height"]]),
        })
    return rows


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    try:
        import cv2
    except ImportError as exc:
        return {"status": "unavailable", "error": f"opencv not installed: {exc}"}
    use_rapid = _rapidocr_engine() is not None
    if not use_rapid and not shutil.which("tesseract"):
        return {"status": "unavailable", "error": "neither RapidOCR (rapidocr-onnxruntime) nor tesseract CLI available"}

    sample_sec = float(params.get("sampleSec", 2.0))
    max_frames = int(params.get("maxFrames", 120))
    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        return {"status": "error", "error": "could not open video"}
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total / fps if fps else 0

    frames = []
    t = 0.0
    count = 0
    with tempfile.TemporaryDirectory() as tmp:
        while t < duration and count < max_frames:
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
            ok, frame = cap.read()
            if not ok:
                break
            h, w = frame.shape[:2]
            img = os.path.join(tmp, "f.png")
            cv2.imwrite(img, frame)
            boxes = _rapidocr_boxes(img)
            if boxes is None:
                boxes = _tesseract_tsv(img)
            if boxes:
                for b in boxes:
                    b["nx"] = round(b["x"] / w, 4)
                    b["ny"] = round(b["y"] / h, 4)
                    b["nw"] = round(b["w"] / w, 4)
                    b["nh"] = round(b["h"] / h, 4)
                frames.append({"timeSec": round(t, 3), "boxes": boxes})
            t += sample_sec
            count += 1
    cap.release()

    # Bottom-band text recurring across many frames is likely burned-in subtitles.
    bottom = [f for f in frames if any(b["ny"] > 0.72 for b in f["boxes"])]
    burned = len(bottom) >= max(3, int(len(frames) * 0.5)) if frames else False

    return {
        "status": "ok",
        "tool": "rapidocr-onnxruntime" if use_rapid else "tesseract",
        "sampledFrames": count,
        "framesWithText": len(frames),
        "frames": frames,
        "burnedInSubtitles": {
            "detected": burned,
            "note": "Heuristic: recurring text in the bottom band. Verify before suppressing captions.",
        },
        "notes": ["OCR reads text; it does not understand images."],
    }
