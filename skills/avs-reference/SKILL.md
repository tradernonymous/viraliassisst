---
name: avs-reference
description: Analyze a reference video or local file into a provenance-recorded AVS style record - measured craft separated from inferred style - without copying any assets.
---

# avs-reference

**Input:** authorized URL or local file, project.

**Output:** `projects/<slug>/references/reference.style.json` + `findings.md`.

## Steps

1. `avs reference analyze <url|path> --project <slug>`.
2. Review the measured fields: duration, aspect, shot count, average shot, cuts, dominant colors, text regions.
3. Fill `inferred` only if you can actually see frames; otherwise leave it null and say so.
4. Record provenance: source, creator if known, date, usage note, segments analyzed, confidence.
5. Use it as style evidence in the template contract or a temporary reference-first contract. Never copy footage, logos, music or assets.

## Rules

- Inaccessible URL → ask for a local file. Never bypass access controls.
- Brand overrides reference palette/typography unless the owner authorizes otherwise.
- A reference-first contract is temporary until the owner approves a permanent template.
