---
name: avs-color-grading
description: Per-shot correction, then approved creative grade on footage only.
---

# avs-color-grading

Per-shot correction, then approved creative grade on footage only.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Normalize color space/exposure/WB per shot first; preserve skin, evidence and product colors.
- Saved brand LUT/recipe applied once, with hash + input/output space recorded; strength via documented blend.
- No crushed blacks or clipped highlights to imitate a preset; a flattened reference never yields an 'exact' LUT.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
