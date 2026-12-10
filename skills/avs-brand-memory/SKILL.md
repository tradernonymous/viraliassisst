---
name: avs-brand-memory
description: Persistent per-brand grade/assets/outro memory across sessions.
---

# avs-brand-memory

Persistent per-brand grade/assets/outro memory across sessions.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Store: brands/<brand-id>/memory/brand-memory.json (schema avs.brand-edit-memory/1), atomic writes, revisioned.
- Lock revision + source revision per project; hash-mismatched LUT/assets block or use documented approved fallback.
- Chat overrides are project-only unless the user explicitly says to remember; first-use profiles need approval before persisting.
- Never apply the creative grade to captions/UI/charts/logos; never touch reference typography.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
