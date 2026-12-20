---
name: avs-media-analysis
description: Probe/ASR/VAD/scene/OCR/tracking/audio analysis, cached by content hash.
---

# avs-media-analysis

Probe/ASR/VAD/scene/OCR/tracking/audio analysis, cached by content hash.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Hash every source; reuse cache across template/brand/music changes (invalidate by content+params+tool version only).
- Store measured facts with confidence; unknowns stay unknown. Silent footage: motion/OCR propose ranges only - never claim visual judgment.
- No full-video frame extraction by default; proxies + sparse samples on modest hardware.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.

## video-map: one text map of a whole video

`avs analyze <slug> --map` (or `python -m avs_analysis video-map --input <file> --out <dir>`)
composes the local workers into one JSON map per source:

- shots from PySceneDetect cuts; per shot: duration, mean luma, motion energy,
  dominant colors (k-means), OCR text with normalized position, the caption
  band and a font-size proxy, and the words spoken in it;
- cut rhythm vs onset times (is a cut on the beat?), BPM, onset list;
- the word-timed transcript;
- explicit skips when a source has no audio stream.

It measures pixels, text and timings. It does not understand what appears on
screen: use it to match motion, cuts, text and pacing beat by beat, and take
semantic facts only from the transcript, the captions or the user's notes.
Cached like every worker (content hash + params + tool version).
