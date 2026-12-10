---
name: avs-motion
description: Build deterministic HyperFrames motion overlays for AVS - composition HTML, paused GSAP timelines, masks, SVG paths and optional 3D - then pre-render and composite them through the edit specification.
---

# avs-motion

**Input:** template contract, brand tokens, edit beat map, overlay time ranges.

**Output:** overlay HTML compositions under `projects/<slug>/overlays/` + overlay clips in `edit.json` + rendered composites.

## Steps

1. Read `instructions/motion.md` and the template's style spec.
2. For each overlay beat, create `overlays/<id>.html`:
   - root `#stage` with `data-composition-id`, `data-start`, `data-width`, `data-height`, `data-duration`;
   - local assets only (brand fonts, SVG, GSAP file from the project);
   - a paused GSAP timeline registered on `window.__timelines[compositionId]`.
3. Add the overlay to `edit.json` on an `overlay` track:
   ```json
   { "id": "o1", "html": "overlays/hook.html", "outputStartFrame": 0, "durationFrames": 90, "engine": "hyperframes" }
   ```
4. Validate and render. The adapter pre-renders each overlay with HyperFrames, then FFmpeg composites it.
5. Determinism check: render twice, compare sampled frames; record the result.
6. If alpha is unsupported, use the documented opaque composite and record the fallback.

## Rules

- No wall-clock or unseeded randomness.
- One focal motion per beat; motion must mean something.
- No CDN, no hidden fonts, no network at render.
- Do not claim visual quality checks you cannot perform.
