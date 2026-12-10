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
- Reference typography is protected: brand memory never replaces measured reference font/size/position/animation. Brand applies only its authorized fields (grade on footage, compatible assets, approved outro). Only an explicit current-chat instruction changes reference typography.
- A reference-first contract is temporary until the owner approves a permanent template.
