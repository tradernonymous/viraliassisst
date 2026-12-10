"""Overlapping window packets for long media.

Turns a word-timed transcript into 20-minute windows (2-minute overlap) with
absolute timestamps, topic segments and extractive summaries. No LLM: summaries
quote the transcript and rank keywords by frequency.
"""
import json
import os
import re
from collections import Counter

STOP = set("""a an the and or but if then than that this these those to of in on for with without from by as is are was were be been being it its it's i you he she we they me him her us them my your our their at so just not no yes do does did done have has had can could should would will may might must about into over under again more most very really actually like what when where who why how there here out up down off own same too only also"""
    .split())


def _load_segments(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if isinstance(data, dict) and "segments" in data:
        return data["segments"]
    if isinstance(data, list):
        return data
    raise ValueError("transcript must be ASR JSON with segments[]")


def _sentences(text):
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p for p in parts if p]


def _keywords(texts, limit=8):
    counts = Counter()
    for text in texts:
        for word in re.findall(r"[a-zA-Z][a-zA-Z'-]{2,}", text.lower()):
            if word not in STOP:
                counts[word] += 1
    return [w for w, _ in counts.most_common(limit)]


def _topics(segments, gap_sec=1.5, max_topic_sec=90.0):
    topics = []
    current = []
    start = None
    last_end = None
    for seg in segments:
        if start is None:
            start = seg["start"]
            current = [seg]
        elif seg["start"] - last_end >= gap_sec or seg["start"] - start >= max_topic_sec:
            topics.append({"startSec": round(current[0]["start"], 3), "endSec": round(current[-1]["end"], 3),
                           "text": " ".join(s["text"] for s in current).strip()})
            current = [seg]
            start = seg["start"]
        else:
            current.append(seg)
        last_end = seg["end"]
    if current:
        topics.append({"startSec": round(current[0]["start"], 3), "endSec": round(current[-1]["end"], 3),
                       "text": " ".join(s["text"] for s in current).strip()})
    return topics


def run(input_path, out_dir, params):
    transcript = params.get("transcriptFile") or (input_path if str(input_path).endswith(".json") else "")
    if not transcript or not os.path.exists(transcript):
        return {"status": "unavailable", "error": "windows needs params.transcriptFile pointing at ASR JSON"}
    try:
        segments = _load_segments(transcript)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        return {"status": "error", "error": str(exc)}

    window_sec = float(params.get("windowSec", 1200))
    overlap_sec = float(params.get("overlapSec", 120))
    duration = max((s["end"] for s in segments), default=0.0)
    if duration <= 0:
        return {"status": "error", "error": "empty transcript"}

    windows = []
    start = 0.0
    index = 0
    while start < duration:
        end = min(duration, start + window_sec)
        inside = [s for s in segments if s["end"] > start and s["start"] < end]
        context = [s for s in segments if s["end"] > max(0, start - 15) and s["start"] < min(duration, end + 15)]
        text = " ".join(s["text"] for s in inside).strip()
        sentences = _sentences(text)
        windows.append({
            "index": index,
            "startSec": round(start, 3),
            "endSec": round(end, 3),
            "segmentCount": len(inside),
            "wordCount": sum(len(s.get("words", [])) for s in inside),
            "topics": _topics(inside),
            "summary": {
                "first": sentences[0] if sentences else "",
                "last": sentences[-1] if sentences else "",
                "keywords": _keywords([s["text"] for s in inside]),
                "method": "extractive (quotes + keyword frequency); not semantic judgment"
            },
            "contextLead": " ".join(s["text"] for s in context[:2]),
            "contextTail": " ".join(s["text"] for s in context[-2:]),
        })
        index += 1
        if end >= duration:
            break
        start = end - overlap_sec
    return {
        "status": "ok",
        "tool": "avs-windows",
        "durationSec": round(duration, 3),
        "windowSec": window_sec,
        "overlapSec": overlap_sec,
        "windowCount": len(windows),
        "windows": windows,
        "notes": ["Windows overlap; candidate selection must deduplicate across them."],
    }
