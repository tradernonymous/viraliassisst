---
name: avs-anti-slop
description: Final editorial hygiene pass before QA.
---

# avs-anti-slop

Final editorial hygiene pass before QA.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Reject: filler shots, preview footage, fake proof/claims, gratuitous effects, repeated zooms, generic generated scenes.
- Every graphic/text element needs a shot-level reason; every claim needs a source.
- Report remaining defects honestly instead of regenerating endlessly (default 2 repair rounds).

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
