---
name: avs-clipper
description: Run AVS Auto Clipper on long or short media - analyze, generate candidates, rank semantically, dedupe, refine boundaries, reframe and export clips. Use for shorts extraction from podcasts, talks, tutorials, gameplay or any recording.
---

# avs-clipper

**Input:** project with media (`avs ingest`), mode `auto-clipper`, duration and count (explicit or auto).

**Output:** ranked clip list with source ranges, reasons, reject reasons, uncertainty, and rendered clips.

## Steps

1. `avs analyze <slug>` - probe, ASR, scenes, audio events, subject boxes, optional OCR. Keep the cache.
2. Read `analysis/<source>/asr.json` (words with timestamps and confidence), `scenes.json`, `track.json`, `audio.json`, `windows.json` (long media).
3. Generate candidates from complete sentences, topic segments, event clusters and user markers. Record `startSec`, `endSec`, `evidence`.
4. Score each candidate with the six weights (context 25, hook 20, value 20, payoff 15, visual 10, audience 10). These are heuristics, not view predictions.
5. Reject and record why: generic intro, mid-sentence start, missing context, repetition, no payoff, unsuitable visuals.
6. Deduplicate overlaps and repeated content. Return fewer clips rather than weak ones.
7. Snap boundaries to sentences, preserve breath, verify source timestamps.
8. Reframe per aspect with tracked boxes; fall back to wide/letterbox when confidence is low; protect HUD and text.
9. Build `edit.json`, validate, draft render, repair twice max, final render, `avs qa`, `avs package`.

## Honesty

- Silent or visually driven content: say the semantic judgment is limited without vision, and use markers or a vision-capable reviewer.
- No speaker identity without grounded evidence.
- No fabricated context or quotes.
