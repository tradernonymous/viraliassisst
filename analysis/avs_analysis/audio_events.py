"""Audio events: silence intervals and loudness, from FFmpeg filters."""
import json
import os
import re
import subprocess


def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    noise = params.get("silenceDb", -35)
    min_sil = params.get("minSilenceSec", 0.5)

    silencedetect = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", input_path,
         "-af", f"silencedetect=noise={noise}dB:d={min_sil}", "-f", "null", "-"],
        capture_output=True, text=True, timeout=1800,
    )
    silences = []
    start = None
    for line in silencedetect.stderr.splitlines():
        m = re.search(r"silence_start: ([\d.]+)", line)
        if m:
            start = float(m.group(1))
        m = re.search(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", line)
        if m and start is not None:
            silences.append({"startSec": round(start, 3), "endSec": round(float(m.group(1)), 3), "durationSec": round(float(m.group(2)), 3)})
            start = None

    loud = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", input_path, "-af", "ebur128", "-f", "null", "-"],
        capture_output=True, text=True, timeout=1800,
    )
    integrated = None
    for line in loud.stderr.splitlines():
        m = re.search(r"I:\s+(-?[\d.]+) LUFS", line)
        if m:
            integrated = float(m.group(1))

    return {
        "status": "ok",
        "tool": "ffmpeg",
        "silence": {"noiseDb": noise, "minSilenceSec": min_sil, "intervals": silences, "totalSec": round(sum(s["durationSec"] for s in silences), 3)},
        "loudness": {"integratedLufs": integrated},
        "notes": ["Silence detection is amplitude-based; it cannot tell a dramatic pause from dead air."],
    }
