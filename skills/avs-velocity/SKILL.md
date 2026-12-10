---
name: avs-velocity
description: Speed curves and retiming mapped to action anchors.
---

# avs-velocity

Speed curves and retiming mapped to action anchors.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Pick the action start/peak/end and target output frame first; speed = source duration / target duration.
- Mild range (.85-1.20x) by default; slower/faster only on suitable source fps with approval.
- Speech at 1.0x by default; retimed speech pitch-preserved with captions remapped identically. No duplicated/missing PTS.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
