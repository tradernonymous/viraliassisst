# AV-14 — Payoff Counter / Money Escalation (PlanFomo clone)

Reference creator: **@planfomo**. One **sample-studied** recipe
(`payoff-counter`, machine-readable map in `recipes.json`), measured from the
reference the user supplied in the founding production (2026-12-14): TikTok
`@planfomo` video `7711367941224287510` (1080×1920, 30 fps, 15.068 s) with
sound `original-sound-7711368085571128086`, cloned onto the user's own Sam
footage (47 portrait MOVs: car branding sticker, tablet chart work, hooded
building/car scenes). The founding render was produced code-only (local
Hypit), reviewed and re-timed by the user shot by shot, and approved
("that's good"). AVS-native reproduction compiles the same measurements
into the canonical `edit.json`; the Hypit build is the founding exhibit, not
a second contract.

**Status:** `research=sample_studied`, `audio_identity=partial`,
`implementation=not_tested` (no AVS-native render yet),
`style_approval=pending`. The reference font's exact identity is
**unverified** — see the measured font fit below. No creator footage, audio,
logos or branding are copied; the sticker in frame is the subject's own
branding filmed in the user's assets.

## How to call this template (three inputs only)

The user supplies exactly three things:

1. **Reference video** — URL or path (e.g. a TikTok link). The agent
   downloads it to `references/<slug>/source.mp4`, measures cut times,
   caption texts, caption geometry and beat evidence. Reference media is
   evidence only, never production footage.
2. **Audio** — the sound file (or its source URL/ID). This is the *only*
   audio in the master. Asset original audio is always discarded.
3. **Assets path** — folder of the user's own footage (portrait phone MOVs
   are typical; stored-rotated files are handled by normal decode).

Everything else is derived: shot windows are searched under the hard rules
below, the font is fit by measurement, captions are locked to the measured
eyeline, and the user reviews the first render before anything is
re-arranged. Workflow rule from the founding session: **generate first,
review, iterate, then codify** — do not front-load system changes before
the user has seen a render.

## The grammar (founding sample; re-measure every new reference)

- **Shot count and cuts copy the reference exactly.** Founding sample: 8
  shots, cuts at 0, 2.417, 4.167, 5.75, 7.50, 9.25, 11.0, 12.583, 15.068 s.
  The supplied sound measured 123 BPM (29 beats, ~0.488 s); the reference's
  own cut times win over the beat grid.
- **One caption per shot, held for the full shot window**, escalating:
  `$8`, `$78`, `$678`, `$5,678`, `$45,678`, `$345,678`, `$234,567.8`,
  `$1,234,567.8`. Caption texts are reproduced from the measured reference
  (or supplied by the user) — never invent counter figures or earnings
  claims.
- **Caption eyeline lock (the rule the user stated explicitly):** the
  caption stays at the reference position because that band is the viewer's
  eyeline while scrolling. Founding measurement on 1080×1920: ink center
  x=539, `$` top y=893, digits y901–999 (98 px), comma descends to y=1019.
  **Never move the text** to dodge bright footage or a sticker — pick
  footage windows that avoid the caption box instead.
- **Text treatment:** pure white (`#FFFFFF`), bold sans, no stroke, no
  shadow. Font by measurement, not by name: measure glyph ink width and
  digit height on the reference (longest caption + one short caption), then
  pick the candidate whose size-from-width and size-from-height agree best.
  Founding result: **Nimbus Sans Bold, 128 px, weight 700** (project-local
  font file; keep its license with it) — rendered `$5,678` at 375 px vs ref
  373 px, `$1,234,567.8` at 731 px vs ref 713 px, digits y902–996 vs ref
  901–999, center x=539 exact. Inter was rejected by the same fit (spread
  15.0 vs 8.0). Re-measure the font on every new reference; re-measure the
  render after building.
- **Full-bleed 9:16, no letterbox bars.** The founding reference has black
  bars top/bottom; the user chose full-bleed Sam footage filling
  1080×1920 instead. Bars only if a future user explicitly asks to replicate
  them.

## Footage rules (hard constraints, searched not eyeballed once)

Themes cycle per shot function from the reference: **chart/screen work**
(the subject doing chart things on a tablet), **branding-sticker focus**
(the subject's sticker on the car), and **faceless character intro** (the
main character hooded / back-to-camera). Two focuses only: the main
character and the branding sticker.

Every candidate window (0.25 s in-point steps, 5 sampled frames) must pass:

1. **No faces** — zero frontal+profile Haar detections in all samples, and
   no visually visible face on the eyeball sheet (hooded/back/cropped
   framing). Haar false positives on car panels happen; eyeball before
   rejecting or accepting.
2. **No crowds** — no many-people shots unless one focus subject dominates.
3. **Caption band readable** — bright-pixel share in the caption band
   (gray > 170 over y893–1018) < 30 %, so white text reads.
4. **Sticker legible** — for sticker shots, sticker dark strokes (adjacent
   to the bright car body) must be present outside the caption box
   (>1500 px) and essentially absent inside it (<400 px in
   x353–725/y893–1018): fully in frame, not cropped by an edge, not covered
   by the caption. For chart shots a bright screen must be present in frame.
5. **Distinct windows** — no source file window reused in two shots.

First passing window wins (starting candidate first, then theme alternates);
if none passes, take the least-penalised window and flag it — never silently
ship a failing window as clean.

**User overrides win.** The user may reorder shots (numbers refer to the
current shot numbering; in-points travel with their clips, lengths follow
the position's timing) and may dictate exact in/out seconds per shot. Apply
them exactly, re-verify, and honestly flag any readability cost (founding
examples: shot5 at 2.25–4.00 s puts the tablet edge under the caption's
first digits for ~0.5 s; the closing sticker shot at 0.10–2.59 s is partly
covered by the sitter in its last half-second). Never silently substitute a
"better" window for a user-dictated one.

## Audio and deliverables

- Audio bed = the supplied sound file only, from 0 s, full timeline. Footage
  is normalized video-only (`audio=none`); original asset audio never ships.
- **Two masters, identical picture:** `final-with-audio.mp4` and
  `final-no-audio.mp4` (silent picture copy for cross-platform posting where
  the platform sound must be native). Both 1080×1920, same duration.
- Orientation: phone assets may be stored 3840×2160 with a ±90° display
  matrix (true frames 2160×3840). Decode applies rotation; plan in-points
  in decoded time.

## QA gates (all measured, none faked)

- Caption ink bbox per shot vs the reference targets (center x, digit
  top/bottom, longest/short caption widths) — re-measure the render.
- Face/crowd/sticker eyeball sheet of one mid-frame per shot.
- Both deliverables probed: streams, dimensions, duration match.
- Subjective checks (pacing, hook) stay `unchecked` unless actually viewed.
  This template's founding render was user-reviewed shot by shot; future
  renders are `unchecked` until the user watches.

## Founding production (worked example)

Order finally approved by the user: **8, 3, 7, 2, 6, 1, 4, 5** (old shot
numbers), with position 5 (was 6) re-timed to IMG_8970 2.25–4.00 s and
position 8 (was 5) to IMG_9002 0.10–2.59 s; all other in-points as searched
(2.7 / 0.2 / 2.2 / 0.2 / 2.7 / 0.2 s respectively). Full per-shot table and
measurements live in `recipes.json` and the founding project
(`projects/hypit-sam-clone/`, gitignored working files — this template
directory is the durable record).
