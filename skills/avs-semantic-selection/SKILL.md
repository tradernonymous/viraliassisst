---
name: avs-semantic-selection
description: Rank candidate moments by meaning: hook, standalone context, payoff, relevance.
---

# avs-semantic-selection

Rank candidate moments by meaning: hook, standalone context, payoff, relevance.

**Stage:** see `skills/avs-master-editor/SKILL.md` routing and `docs/PRODUCTION-RUNBOOK.md` gates.

## Rules
- Motion/activity scores only propose candidates; the coding agent judges meaning and salience.
- Deduplicate overlapping windows and near-identical ideas; record reject reasons; fewer strong clips beats filler.
- Never present an activity score as virality. No biometric identity inference.

Related canonical instructions live in `instructions/`; template `requiredSkills`/`conditionalSkills` in `templates/AV-xx/template.json` decide when this skill loads.
