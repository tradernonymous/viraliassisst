---
name: avs-caption-editor
description: Faithful speech captions: phrase/word cues, ASS/libass.
---

# avs-caption-editor

Faithful speech captions: phrase/word cues, ASS/libass.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Transcribe actual speech in its language; preserve spelling/acronyms; no hallucinated words.
- Burned-in subs present -> keep/crop/rebuild decision; never double-burn.
- Static reference captions stay static; animate only what the reference/template calls for.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
