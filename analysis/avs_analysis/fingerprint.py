"""Local Chromaprint fingerprinting (fpcalc) for music-identity evidence.

Fingerprints are computed locally and never uploaded. A fingerprint alone
identifies nothing: matching it against a candidate recording (or an
authorized lookup) is a separate, explicit step recorded in the music cue
sheet. Unknown stays unknown.
"""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    if not shutil.which("fpcalc"):
        return {"status": "unavailable", "error": "fpcalc not found on PATH (apt: libchromaprint-tools)"}

    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "audio.wav")
        decode = subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", input_path,
             "-vn", "-ac", "1", "-ar", "11025", wav],
            capture_output=True, text=True, timeout=1800,
        )
        if decode.returncode != 0 or not os.path.exists(wav):
            return {"status": "error", "error": f"ffmpeg decode failed: {(decode.stderr or '')[-300:]}"}
        r = subprocess.run(
            ["fpcalc", "-json", wav],
            capture_output=True, text=True, timeout=600,
        )
        if r.returncode != 0:
            return {"status": "error", "error": f"fpcalc failed: {(r.stderr or '')[-300:]}"}
    try:
        data = json.loads(r.stdout)
    except json.JSONDecodeError as exc:
        return {"status": "error", "error": f"fpcalc output unparseable: {exc}"}

    fingerprint = data.get("fingerprint") or ""
    return {
        "status": "ok",
        "tool": "fpcalc (chromaprint)",
        "durationSec": data.get("duration"),
        "fingerprint": fingerprint,
        "fingerprintSha256": "sha256:" + hashlib.sha256(fingerprint.encode()).hexdigest() if fingerprint else None,
        "notes": [
            "Local Chromaprint fingerprint computed from decoded mono audio at 11025 Hz; nothing was uploaded.",
            "A fingerprint alone does not identify a track. Compare against a licensed candidate recording or an authorized lookup, and record the outcome in the music cue sheet.",
        ],
    }
