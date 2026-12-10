---
name: avs-editor
description: Author and render an AVS edit.json - tracks, trims, transforms, transitions, speed, grading, captions and audio - and validate it before rendering.
---

# avs-editor

**Input:** project, resolved production, template contract, brand lock, media.

**Output:** `projects/<slug>/edits/edit.json` + renders + receipt.

## Steps

1. Probe the media if the project changed (`avs analyze --stages probe`).
2. Sketch the cut list on paper (in your reply): clip id, source range, output range, intent.
3. Author `edit.json`:
   - `output` from the resolved aspect and platform (1080p default).
   - `media[]` with real paths, kinds and stream kinds.
   - `intent` recording the objective, timing, caption/audio mode and chosen route (from `capabilities.json`).
   - `tracks[]`: main video, overlays, audio.
   - clips with rational source times, integer output frames, effects from `config/effects.json`.
   - per-clip audio: `audioPolicy: keep|mute`, `audioOffsetFrames` for J/L offsets (validate: negative offsets must not read before source start).
   - `freeze` effect (at most one per clip) for hold frames; source audio continues underneath.
4. `avs validate <slug>`. Fix every error.
5. `avs render <slug> --draft`. Inspect the draft (frames via OCR/frame stats if you cannot see; say so).
6. Repair targeted issues (max 2), then `avs render <slug>`.
7. `avs qa <slug>`, then `avs package <slug>`.

## Rules

- One master audio chain; never double-normalize.
- Captions word-mapped, safe area, readable speed.
- Transitions shorter than both clips.
- Do not use unimplemented effects; the registry is the truth.
- Report exactly what was verified and what remains unchecked.
