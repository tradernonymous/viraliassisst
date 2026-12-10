---
name: avs-text-fidelity
description: Measured typography fingerprints and faithful reproduction.
---

# avs-text-fidelity

Measured typography fingerprints and faithful reproduction.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Anchor, bounds, size (cap height), weight, case, spacing, stroke/shadow, grouping, timing, easing.
- Brand fonts never replace reference typography; only explicit chat instruction may.
- Verify on rendered frames at delivery size for 9:16 and independently for 16:9.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
