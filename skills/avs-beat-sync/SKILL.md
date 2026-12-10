---
name: avs-beat-sync
description: Music description: markers, phrases, drops, accents - then shot timing.
---

# avs-beat-sync

Music description: markers, phrases, drops, accents - then shot timing.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Store actual detected marker arrays (music-cue-sheet.json), not just a BPM guess; confirm by listening.
- Snap only strong intended accents (initial tolerance 1 output frame); distinguish action peak from cut onset.
- Tempo candidates are unverified until phase + track version are confirmed. Unknown is a valid answer.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
