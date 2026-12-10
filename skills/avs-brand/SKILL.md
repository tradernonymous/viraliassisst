---
name: avs-brand
description: Import, normalize and lock an AVS brand from a local folder, DESIGN.md, token file, GitHub repo or website, and verify brand compliance before rendering.
---

# avs-brand

**Input:** brand source (neutral | saved | local | design-md | tokens | github | website) + project.

**Output:** normalized bundle (`brands/<id>/` or `projects/<slug>/brands/<id>/`), `brand-lock.json`, QA evidence.

## Steps

1. `avs brand import <kind> <value> --project <slug>`.
2. Inspect the bundle: `tokens.json` (semantic roles), `brand.json`, `motion.json`, `asset-manifest.json`.
3. Verify:
   - every asset has `approved` + license; unapproved assets never render;
   - fonts resolve locally with a documented fallback;
   - contrast of foreground/background and caption pairs is readable;
   - no asset from another brand.
4. If DESIGN.md and tokens disagree, tokens win for a folder import; record the conflict in the reply.
5. Re-import only when the source revision changes; the lock digest must change with it.
6. Render with no network access and confirm the render uses the locked revision.

## Rules

- Website extraction is inferred; validate before trusting.
- Never impose another project's palette.
- Flag core-identity conflicts for an override instead of silently changing them.
