# AV-12 — Cinematic Discipline / Perseverance (Ezekiel FX)

Editing grammar for cinematic discipline/perseverance content. Reference creator:
**@ezekiel_fx**. Three **sample-studied** recipes (machine-readable maps in
`recipes.json`): `rapid-contrast`, `lyric-perseverance`, `before-after-proof`.
Content is generic — trading is only the sampled topic. Production footage is
always the user's own authorized media; creator footage/audio is never copied.

**Status:** `research=sample_studied`, `audio_identity=partial`,
`implementation=not_tested` until rendered previews pass review,
`style_approval=pending`. Exact fonts, commercial LUTs, source retiming and
most music identities are **unverified** — see `recipes.json` unknowns.
Cut candidates are sampled-frame estimates (~83 ms); refine on native fps
for exact reference replication.

## Shared rules (all recipes)

- Footage first: real angles/motion from the source; hard cuts between real
  shots. No title cards, synthetic illustrations, imported preview footage.
- Text: small, upper-center, static per phrase. Never substitute brand fonts
  into reference/template signature text (brand grade applies to footage only).
- Grade: per-shot technical rebalance first, then the saved brand-approved
  grade if a design system is attached. No blanket crushed blacks.
- Music: choose before final edit for music-led cuts. Licensed track or
  music-free master + `music-cue-sheet.json`. Beat accents measured on the
  export; intentional offbeat cuts are not penalized.
- Bookends: no intro unless requested. Approved brand outro by default when
  a design system is attached; no design system in reference mode = no
  additional intro/outro frames at all.

## AV-12A `rapid-contrast` (sample 12.012 s)

- 0–4.17 s: slower emotion/setup, four shots ≈0.83–1.33 s holds
  (wide/close/rear/profile variety). Pivot ≈4.167 s: text changes, pace
  accelerates. 4.17–11.75 s: mostly 0.25–0.42 s shots where content
  supports (see `recipes.json` shot map). End returns to the opening
  composition when the source offers a meaningful loop.
- Text: small white sans regular/medium, lowercase, compact dark
  outline/shadow, emoji + short phrase. Anchor x≈.50 y≈.24, width ≈.30 of
  frame. Trial 26–38 px at 1080 wide; measure against the reference crop
  before locking. Static hold through the cut sequence; no giant karaoke.
- Camera: hard cuts; native motion; modest crop only when needed; no
  whip/punch on every shot. Retiming 1.0× by default (source speed unknown).
- Grade (proposed reconstruction, not a measured creator filter):
  contrast 1.05–1.15, saturation .75–.90, subtle cool shadows, warm
  practical accent, preserve skin/chart text.
- Music: unidentified (weak 97 BPM candidate). The post-pivot cut spacing
  is the stronger pacing fingerprint. Lock the pivot to an identified
  drop/phrase change; search the original TikTok sound before claiming a
  track.

## AV-12B `lyric-perseverance` (sample 29.321 s)

- 0–2.25 s opening discouragement; then lyric/phrase-length shots
  (candidates in `recipes.json`), many ≈1.92 s with ~1 s subdivisions.
  Final shot reconnects to the opening imagery when available.
- Text: small white outlined/shadowed sans, small red icon above the
  phrase (opening icon differs), x≈.50 y≈.26, one/two short lines,
  phrase-synced. If lyric text is not licensed for reuse, use approved
  original short text with the same treatment. Speech captions always
  transcribe actual speech.
- Grade: cool-muted daylight + deep blue night variants, warm/orange
  practicals; rebalance per shot before any brand grade.
- Music: lyric evidence strongly matches Shakira — *Waka Waka (This Time
  for Africa)*; exact sound ID/remix/offset **unverified**. 125.3 BPM
  signal candidate (period .479 s; ≈4 periods ≈ 1.92 s shots). Do not
  declare exact BPM/downbeat until the version is verified. With alternate
  licensed music, anchor cuts to phrases/accents, not frozen timestamps.

## AV-12C `before-after-proof` (sample 7.466 s)

- 0–3.25 s: one principal shot; top hook, full-width proof strip
  (y≈.20–.28, centered strong blue numerics), centered year/phase label
  (x=.50 y≈.50). The strip changes while the shot holds (0.667 s / 1.583 s
  candidates are overlay changes, not cuts). Pivot ≈3.25 s (onset
  ≈3.273 s) into the contrasting after-state, held to the end.
- Proof must be authorized, real, legible and never fabricated. For other
  industries use a truthful before/after measurement.
- Grade: before = low-key neutral/cool; after = saturated warm/cool
  practical contrast. Same saved brand grade across both; per-shot
  correction keeps the contrast clear.
- Music: unidentified (75.2/150.3 BPM half/double-time candidates). Lock
  the transition to a confirmed accent/drop.

## Anti-patterns

Copied creator footage/audio, fabricated results/earnings, transition or
zoom spam, random fast cuts detached from action/phrase/beat evidence,
brand typography overwriting reference text, preview media as source,
mandatory intro/outro in reference mode without a design system.

## Skills

Required: avs-handoff, avs-master-editor, avs-media-analysis, avs-reference,
avs-reference-forensics, avs-text-fidelity, avs-beat-sync, avs-footage-editor,
avs-color-grading, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa.
Conditional (per shot plan): avs-clipper, avs-semantic-selection,
avs-shot-matching, avs-cinematography, avs-reframing, avs-velocity,
avs-transitions, avs-caption-editor, avs-brand, avs-brand-memory,
avs-bookends, avs-motion, avs-product-motion.
