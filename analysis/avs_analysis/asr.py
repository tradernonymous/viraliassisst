"""Word-timed ASR with faster-whisper (CPU INT8 by default).

Audio is decoded by FFmpeg into a float32 mono 16 kHz array before transcription.
Reason: faster-whisper 1.2.1 calls av.open(..., metadata_errors=...) which PyAV 19
no longer accepts; decoding ourselves also keeps FFmpeg the single media source.
"""
import os
import subprocess

import numpy as np


def _decode_audio(path, sample_rate=16000):
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
           "-i", path, "-vn", "-f", "f32le", "-ac", "1", "-ar", str(sample_rate), "-"]
    proc = subprocess.run(cmd, capture_output=True)
    if proc.returncode != 0:
        raise RuntimeError("ffmpeg could not decode audio: " + proc.stderr.decode("utf-8", "replace")[-600:])
    return np.frombuffer(proc.stdout, dtype=np.float32)



def run(input_path, out_dir, params):
    if not input_path or not os.path.exists(input_path):
        return {"status": "error", "error": f"input not found: {input_path}"}
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        return {"status": "unavailable", "error": f"faster-whisper not installed: {exc}"}

    model_id = params.get("model", "small")
    device = params.get("device", "cpu")
    compute_type = params.get("computeType", "int8")
    threads = int(params.get("threads", 4))
    try:
        model = WhisperModel(model_id, device=device, compute_type=compute_type, cpu_threads=threads)
    except Exception as exc:
        return {"status": "unavailable", "error": f"could not load whisper model '{model_id}': {exc}"}

    segments, info = model.transcribe(
        _decode_audio(input_path),
        language=params.get("language") or None,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400},
        beam_size=int(params.get("beamSize", 5)),
        condition_on_previous_text=False,
    )

    out_segments = []
    words_total = 0
    for seg in segments:
        words = [
            {"word": w.word, "start": round(w.start, 3), "end": round(w.end, 3), "probability": round(w.probability, 4)}
            for w in (seg.words or [])
        ]
        words_total += len(words)
        out_segments.append({
            "id": seg.id,
            "start": round(seg.start, 3),
            "end": round(seg.end, 3),
            "text": seg.text.strip(),
            "noSpeechProb": round(getattr(seg, "no_speech_prob", 0.0), 4),
            "avgLogprob": round(getattr(seg, "avg_logprob", 0.0), 4),
            "words": words,
        })

    return {
        "status": "ok",
        "tool": "faster-whisper",
        "model": model_id,
        "device": device,
        "computeType": compute_type,
        "language": info.language,
        "languageProbability": round(info.language_probability, 4),
        "durationSec": round(info.duration, 3),
        "segmentCount": len(out_segments),
        "wordCount": words_total,
        "segments": out_segments,
        "notes": [
            "Word timings are model estimates; confidence is per word.",
            "No speaker identity is inferred.",
        ],
    }
