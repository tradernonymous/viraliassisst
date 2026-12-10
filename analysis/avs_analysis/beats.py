"""Beat/onset candidates from a licensed BGM or music-led source.

Local, keyless and cheap: FFmpeg decodes to mono PCM, NumPy computes a
spectral-flux novelty curve, and peaks above an adaptive threshold become
onset candidates. This proposes anchors only - the agent confirms which
accents are meaningful and never forces every cut onto the grid.
"""
import json
import os
import subprocess

import numpy as np

DEFAULTS = {
    "sampleRate": 22050,
    "hopSec": 512 / 22050,
    "sensitivity": 1.5,
    "minGapSec": 0.15,
    "minBpm": 60.0,
    "maxBpm": 180.0,
}


def _decode_mono(path, sample_rate):
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-vn",
         "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "-"],
        capture_output=True, timeout=1800,
    )
    if r.returncode != 0:
        return None, (r.stderr or b"").decode("utf8", "replace")[-500:]
    return np.frombuffer(r.stdout, dtype=np.float32).copy(), None


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    sr = int(params.get("sampleRate", DEFAULTS["sampleRate"]))
    hop = max(64, int(round(sr * float(params.get("hopSec", DEFAULTS["hopSec"])))))
    win = hop * 2
    sensitivity = float(params.get("sensitivity", DEFAULTS["sensitivity"]))
    min_gap = float(params.get("minGapSec", DEFAULTS["minGapSec"]))
    min_bpm = float(params.get("minBpm", DEFAULTS["minBpm"]))
    max_bpm = float(params.get("maxBpm", DEFAULTS["maxBpm"]))

    x, err = _decode_mono(input_path, sr)
    if x is None:
        return {"status": "error", "error": f"ffmpeg decode failed: {err}"}
    if x.size < win * 4:
        return {"status": "error", "error": "audio too short for onset detection"}

    # Preferred engine: librosa onset detection (backtracked). Benchmarked
    # 2026-12-11 on AV12-02: 98% of research onsets matched within 100ms vs
    # 85% for spectral flux, tempo 123.0 vs flux 117.6 (research candidate
    # 125.3). Costs ~6x flux time on short clips; results are cached by
    # content hash + tool version, so it runs once per source.
    try:
        import librosa

        onset_frames = librosa.onset.onset_detect(y=x, sr=sr, hop_length=hop, backtrack=True)
        raw_onsets = [round(float(librosa.frames_to_time(int(f), sr=sr, hop_length=hop)), 3) for f in onset_frames]
        # Denser than the flux default: librosa ranks onsets better, so keep
        # more candidates for the agent to judge (benchmark: unfiltered
        # recall 134/137 vs flux 116/137 at its default density).
        lib_gap = min(min_gap, 0.08)
        lib_onsets = []
        for t in raw_onsets:
            if not lib_onsets or t - lib_onsets[-1] >= lib_gap:
                lib_onsets.append(t)
        tempo_arr, _beat_frames = librosa.beat.beat_track(y=x, sr=sr, hop_length=hop, units="frames")
        tempo_val = float(tempo_arr[0]) if hasattr(tempo_arr, "__len__") else float(tempo_arr)
        bpm = tempo_val
        while bpm < min_bpm:
            bpm *= 2
        while bpm > max_bpm:
            bpm /= 2
        return {
            "status": "ok",
            "tool": "avs-beats/0.2 librosa-onset",
            "sampleRate": sr,
            "hopSec": round(hop / sr, 4),
            "onsets": lib_onsets,
            "onsetCount": len(lib_onsets),
            "bpm": round(bpm, 1),
            "notes": [
                "Onset candidates from librosa onset detection (backtracked); the agent confirms which accents are meaningful.",
                "Tempo is librosa's estimate folded into the configured BPM range; verify by listening before snapping cuts.",
                "Do not force every cut onto a beat; prefer meaningful hard cuts.",
            ],
        }
    except Exception:
        pass  # fall through to the dependency-free spectral-flux engine

    n_frames = 1 + (x.size - win) // hop
    idx = np.arange(win)[None, :] + hop * np.arange(n_frames)[:, None]
    window = np.hanning(win).astype(np.float32)
    spectrum = np.abs(np.fft.rfft(x[idx] * window[None, :], axis=1))
    flux = np.diff(spectrum, axis=0)
    flux = np.maximum(flux, 0.0).sum(axis=1)
    peak = float(flux.max()) if flux.size else 0.0
    if peak <= 0:
        return {
            "status": "ok", "tool": "avs-beats/0.1 spectral-flux",
            "onsets": [], "bpm": None,
            "notes": ["No transient energy found; no beat candidates."],
        }
    flux = flux / peak

    # Adaptive baseline: moving average over ~1 s of the novelty curve.
    k = max(3, int(round(1.0 * sr / hop)) | 1)
    baseline = np.convolve(flux, np.ones(k) / k, mode="same")
    threshold = baseline * sensitivity + 0.02

    onsets = []
    last = -1e9
    for i in range(1, flux.size - 1):
        if flux[i] >= threshold[i] and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]:
            t = i * hop / sr
            if t - last >= min_gap:
                onsets.append(round(float(t), 3))
                last = t

    bpm = None
    ioi_note = "Fewer than four onsets; no BPM estimate."
    if len(onsets) >= 4:
        ioi = np.diff(onsets)
        ioi = ioi[ioi > 1e-6]
        if ioi.size:
            period = float(np.median(ioi))
            bpm = 60.0 / period
            while bpm < min_bpm:
                bpm *= 2
            while bpm > max_bpm:
                bpm /= 2
            bpm = round(bpm, 1)
            ioi_note = f"Median inter-onset interval {period:.3f}s folded into {min_bpm:.0f}-{max_bpm:.0f} BPM."

    return {
        "status": "ok",
        "tool": "avs-beats/0.1 spectral-flux",
        "sampleRate": sr,
        "hopSec": round(hop / sr, 4),
        "onsets": onsets,
        "onsetCount": len(onsets),
        "bpm": bpm,
        "notes": [
            "Onset candidates from local spectral flux; the agent confirms which accents are meaningful.",
            ioi_note,
            "Do not force every cut onto a beat; prefer meaningful hard cuts.",
        ],
    }
