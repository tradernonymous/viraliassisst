---
name: avs-reframing
description: Crop/zoom/track with ROI confidence and smooth bounds.
---

# avs-reframing

Crop/zoom/track with ROI confidence and smooth bounds.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Zoom/punch only on meaningful change; smoothed center/scale with deadband, shot resets, clamped bounds.
- Low tracking confidence -> wide/split/preserve-frame fallback; never a blind center zoom.
- Independent 9:16 and 16:9 compositions; never scale the portrait template.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
