---
name: avs-payoff-counter
description: Run AV-14 Payoff Counter on user footage - clone a reference counter video's exact cuts, captions and text eyeline onto new assets. Use when the user calls AV-14 / payoff counter / money-escalation clone and supplies a reference video, an audio file and an assets path (only those three inputs).
---

# avs-payoff-counter

**Input (only three things):** reference video (URL or path), audio/sound
file, assets path. **Output:** `final-with-audio.mp4` + `final-no-audio.mp4`
(identical picture), 1080x1920 full-bleed, shot-for-shot on the reference's
cuts, with a per-shot source/timing table for the user.

Read `templates/AV-14/style-spec.md` + `recipes.json` first (the durable
spec); this skill is the operating procedure. Also apply `avs-handoff`,
`avs-reference-forensics`, `avs-text-fidelity`, `avs-shot-matching`,
`avs-footage-editor`, `avs-beat-sync`, `avs-audio-editor`, `avs-qa`.

## Steps

1. **Ingest evidence.** Save the reference under `references/<slug>/`
   (never production footage). Probe duration/fps/resolution; download the
   supplied audio to the project `assets/`; inventory the assets folder
   (probe rotation metadata — phone MOVs may be stored rotated; plan in
   decoded time). Preserve originals; write only under `projects/<id>/`.
2. **Measure the reference.**
   - Cuts: scene-boundary detection + frame-diff around candidates; record
     every cut time. Shot count and cut times are copied exactly.
   - Captions: extract one mid frame per shot; OCR/read each caption text
     in order; measure ink geometry (white px V>230/S<30 in the caption
     band; glyph column runs) — center x, `$`/digit top, digit bottom,
     comma bottom, width of the longest and one short caption.
   - Beat: measure tempo/onsets on the supplied audio as evidence; the
     reference cut times win.
3. **Fit the font.** For each candidate bold sans, compute size-from-width
   (longest + short caption) and size-from-height (digit ink height) with
   real font metrics (fontTools/pillow on project-local font files); pick
   the minimum-spread font+size. Founding sample: Nimbus Sans Bold 128px
   (Inter rejected). Keep the chosen font file + license in the project.
   Color/weight/stroke from the measurement (founding: #FFFFFF, 700, none).
4. **Search footage windows.** Themes per shot function (founding cycle:
   chart/screen, branding sticker, faceless character intro). Slide
   0.25s-step windows of the reference shot length over themed candidates;
   sample 5 frames per window and enforce ALL hard constraints:
   - zero face detections (Haar frontal `haarcascade_frontalface_default.xml`
     + profile `haarcascade_profileface.xml`, minSize 60) — eyeball
     false positives (car panels) before rejecting;
   - no crowds unless one focus dominates;
   - caption band (measured eyeline box) bright share < 30%;
   - sticker shots: sticker strokes present outside the caption box and
     <400px inside it; chart shots: bright screen present;
   - distinct source windows across shots.
   First passing window wins; otherwise least-penalty window, flagged.
   Cache extracted frames; write the plan (file, in, len, theme) as JSON.
5. **User overrides.** Reorders refer to current shot numbers (in-points
   travel with clips; lengths follow position timing). Exact in/out seconds
   from the user always win over search results — apply, re-verify, and
   flag readability costs honestly (e.g. caption over bright tablet).
   "Don't fix it yet" notes are recorded, not applied.
6. **Cut + compose.** Cut each window muted (`-an`), normalized 1080x1920
   30fps. One caption per shot at the measured eyeline (frame centered on
   the measured x-center; ink top/bottom targets from step 2), held for the
   full shot. Audio: supplied sound only, full timeline. No bars, no intro,
   no added brand elements. Canonical AVS path compiles this to `edit.json`;
   the founding Hypit build is the worked example of the same recipe.
7. **Render both masters.** `final-with-audio.mp4` and `final-no-audio.mp4`
   (silent copy of the identical picture). Probe both (streams, size,
   duration).
8. **QA + report.** Re-measure caption ink bbox on the render vs targets;
   eyeball one mid-frame per shot (faces, crowds, sticker legibility,
   caption readability); report the shot table (timing, source file,
   in→out seconds, caption) and every flagged compromise. Subjective
   checks stay `unchecked` until the user watches — ask for their review,
   then iterate only on their notes.

## Honesty

- Never claim a font identity, cut time, caption text or tempo you did not
  measure; mark estimates as estimates.
- A window that fails a hard constraint ships only if the user dictated it,
  and the failure is reported in plain words.
- Reference/creator media is evidence, never footage. No fabricated counter
  figures beyond the measured/user-supplied captions.
