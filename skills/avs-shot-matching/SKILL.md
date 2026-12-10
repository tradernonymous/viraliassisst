---
name: avs-shot-matching
description: Match user footage to reference shot functions.
---

# avs-shot-matching

Match user footage to reference shot functions.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Match by purpose/composition/camera, never by copying creator footage.
- Record per-shot match reason in the shot plan; reject mismatches instead of forcing the map.
- Unknown/unavailable slots stay explicit - provisional approximation only if accepted.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
