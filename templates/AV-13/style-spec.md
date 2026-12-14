# AV-13 — Cinematic Lifestyle / Reaction / Event Documentary (Munah Rashid)

Reference creator: **@munahrashid**. Three **sample-studied** recipes
(machine-readable maps in `recipes.json`): `setup-reaction-proof`,
`lifestyle-montage`, `event-mini-documentary`. This replaces the former
provisional POV direction entirely. (AV-14 payoff-counter is a separate template and does not change AV-13.) Real user footage leads; never recreate people or generate
generic luxury B-roll.

**Status:** `research=sample_studied`, `audio_identity=partial`,
`implementation=not_tested` until rendered previews pass review,
`style_approval=pending`. Exact fonts, LUTs and music identities are
**unverified**. Cut candidates are sampled-frame estimates; several
AV13-03 candidates are within-shot motion, not hard cuts.

## Shared rules (all recipes)

- Preserve meaningful setup/context long enough for the payoff to be
  intelligible. Never fabricate news context, earnings or claims.
- Reference text styling is protected from brand overrides; the saved
  brand grade applies to footage, never to evidence/UI/text graphics.
- Proof inserts come from actual supplied screenshots/recordings only;
  mask personal identifiers only as requested.
- No intro unless requested. Approved brand outro by default when a
  design system is attached; reference mode without a brand adds zero
  bookend frames and preserves the reference ending treatment.

## AV-13A `setup-reaction-proof` (sample 20.767 s)

- 0–4 s doorway/context; ~4–11.167 s podium/news context (only accurate,
  authorized context). 11.167 s–end: reaction/desk, proof-screen insert,
  alternate reaction, phone close-ups, transaction view, desk accent,
  chart insert, final reaction. Payoff shots mostly .5–1.8 s (map in
  `recipes.json`). ~16.17 s luminous/blur accent: reproduce only with a
  short justified light/blur layer, never random effects.
- Text: hook small white sans, two lines, x≈.50 y≈.17–.20. Payoff small
  white outlined text/emoji x≈.50 y≈.73–.77. Large vertical evidence
  insert centered, width ≈.68–.72, context still visible behind it.
- Sound: context dialogue/meaningful sounds retained; music emphasis at
  payoff only if the reference audio confirms it. Track unknown
  (~103.7 BPM candidate, unverified). No fake news voice.
- Grade: warm desk light, cool chart blues, natural skin, night contrast;
  retain true evidence colors; no global saturation boost.

## AV-13B `lifestyle-montage` (sample 23.840 s)

- 0–9.583 s establish place/person (ground/arrival, vehicle exit, walk,
  architectural wide; shots ~2–3 s). 9.583–15.667 s dining detail/person.
  15.667–23.84 s escalating vehicle/night-city shots (.7–1.6 s), final
  landmark. Wide/medium/detail/cutaway variety from real footage.
- Typography: small white serif-like text, center x=.50 y=.50, width
  .25–.45, sparse short phrases, some shots intentionally text-free.
  Trial 25–35 px at 1080 wide, refined against the reference crop. No
  brand font substitution, no oversized captions, no word-by-word fill.
- Movement: action match, vehicle movement, handheld motion from the
  original footage; mainly cuts. Velocity changes only with mapped
  action + music; avoid optical-interpolation artifacts.
- Grade (trial, not an exact LUT): saturation .85–1.05, contrast
  1.03–1.12, cool teal-blue exterior, warm amber interior, highlight
  protection.
- Music: unknown; competing weak 69.9/176.9/167 BPM candidates. Do not
  pick arbitrarily — identify the track/phrase or use a licensed
  replacement with similar editability.

## AV-13C `event-mini-documentary` (sample 73.300 s)

- 0–2.75 s human announcement hook → ~2.75 s streak/light transitional
  accent → 4.17–11 s vehicle/trailer reveal (wide/close/macro) →
  11–32.75 s arrivals/greetings/reactions → 32.75–57.17 s spoken story
  with reaction/evidence cutaways (hold longer on the speaker) →
  57.17–73.3 s celebration, interior details, final exterior/hero.
  Full candidate map in `recipes.json`; inspect native fps per section.
  Default 45–75 s; shorter only when complete meaning survives.
- Text: opening centered white x≈.50 y≈.23–.25. Speech captions near
  x≈.50 y≈.73–.78, small white sans with dark edge, 1–2 lines, actual
  language/phrasing. No kinetic speech captions unless requested.
  Intro/montage may carry no subtitles.
- Light streak/flare and whip-like motion only at corresponding
  narrative events; maintain action continuity. J/L cuts where evidence
  overlays continuous speech; never quantize dialogue cuts to music.
- Grade: night low-key, warm faces, cyan practicals, highlight rolloff;
  no generic flare overlay, no crushed faces.
- Audio: unknown mixed candidates (167/82.4 BPM). Separate music and
  dialogue sections; speech takes precedence in the spoken middle;
  preserve meaningful ambience.

## Anti-patterns

Fake reaction/proof/earnings, unrelated news context, generated charts
or people, forcing the documentary into a short montage, brand restyling
of reference text, applying the creative grade to screenshots/UI,
mandatory bookends without a design system in reference mode.

## Skills

Required: avs-handoff, avs-master-editor, avs-media-analysis, avs-reference,
avs-reference-forensics, avs-text-fidelity, avs-beat-sync, avs-footage-editor,
avs-color-grading, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa.
Conditional (per shot plan): avs-clipper, avs-semantic-selection,
avs-shot-matching, avs-cinematography, avs-reframing, avs-velocity,
avs-transitions, avs-caption-editor, avs-brand, avs-brand-memory,
avs-bookends, avs-motion, avs-product-motion.
