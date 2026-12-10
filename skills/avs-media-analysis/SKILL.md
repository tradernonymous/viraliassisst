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
