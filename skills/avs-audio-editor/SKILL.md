---
name: avs-audio-editor
description: Dialogue/music/ambience stem policy, mixes, loudness.
---

# avs-audio-editor

Dialogue/music/ambience stem policy, mixes, loudness.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Independent audio vs caption policy; keep requested speech even without captions.
- Music-led: mute or ask about irrelevant dialogue; preserve stems; disclose inseparable mixes.
- Default loudness -16 LUFS / -1.5 dBTP at 48 kHz; measure the export, never double-normalize.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
