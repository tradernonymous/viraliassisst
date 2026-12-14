# Decision record - AVS upgrade

Decisions taken during the footage-first / animation-capable upgrade. Each entry records what was decided, why, and the boundary that must not be crossed.

## DR-1: Renderer routing is per shot, not per brand

**Decision.** Editing route is chosen from the content objective (`viral-montage`, `speech-led`, `product-cinematic`, `product-ui`, `education`, `silent-music`, `repurposing`) recorded in `production.json` and resolved in `resolved-production.json`. The mapping lives in `ROUTES` (`studio/compiler.mjs`) and is documented in `instructions/editing.md`.

**Why.** Renderer selection is an editing decision, not a brand decision. Two videos in the same brand routinely need different routes (podcast speech cuts vs. a music-led montage).

**Boundary.** An explicit user choice is never silently replaced; an unavailable route falls back and the reason is recorded.

## DR-2: External tools are probe-only adapters

**Decision.** Concat (AGPL-3.0-or-later) and Video Shotcraft (Apache-2.0, Remotion runtime has separate terms) ship as probes in `engines/adapters/`. They report availability, capability, license and fallback reason. No client, no invocation, no vendored code.

**Why.** AGPL code must never be vendored or linked into this MIT repository; even an optional route needs an explicit user opt-in before any process starts. Shotcraft's Remotion runtime carries company licensing terms that must be reviewed before rendering.

**Boundary.** `renderWithConcat()` returns `unavailable`/`unsupported` and the caller renders with FFmpeg. A future client requires: user opt-in, process-boundary isolation, and a license review recorded here.

## DR-3: Capability flags are honest

**Decision.** Every effect in `config/effects.json` carries `capability`: `supported` (compiled and tested), `optional` (needs an installed tool), `planned` (designed, not implemented). The two HyperFrames registry entries (`opacity`, `gsap-timeline`) are `planned` because the adapter does not apply clip-level effects - motion is authored in overlay HTML/CSS.

**Why.** A registry entry is a contract, not a claim. Marking unimplemented entries `supported` would let an agent promise rendering the engine cannot do.

**Boundary.** Never mark an effect `supported` without a passing render test.

## DR-4: Beat anchors are proposals, not grids

**Decision.** `avs analyze --beats` adds a local spectral-flux onset worker (`analysis/avs_analysis/beats.py`, NumPy, no network) that proposes onset candidates and a folded BPM estimate. `instructions/editing.md` states candidates must be confirmed and not every cut lands on a beat.

**Why.** Music-led cuts need anchors, but forcing every cut onto an onset grid produces robotic edits and fails on music without a steady pulse.

**Boundary.** The worker proposes; the agent decides and records why.

## DR-5: AV-12 / AV-13 are provisional

**Decision.** Both new templates are marked **provisional** with empty `styleEvidence`: authored from public reference descriptions of @ezekiel_fx and @billsricci without a playback study. They render and pass hard QA in both aspect ratios (previews visually inspected), but activation stays gated on review.

**Why.** No fabricated claims: without watching the reference we cannot claim measured style fidelity. Their editing grammar is original; no creator assets, logos or footage are copied.

**Boundary.** Do not describe AV-12/AV-13 as reference-validated until a playback study records observations in `styleEvidence`.

## DR-6: J/L audio offsets use a dedicated input

**Decision.** `audioOffsetFrames` (new in `edit.schema.json`) is compiled by seeking a second FFmpeg input for the clip's audio when the offset is negative (audio leads video) and by `adelay` when positive (audio lags). `audioPolicy: keep|mute` resolves per clip to real audio or aligned silence.

**Why.** J/L cuts are the core speech-led technique; a schema field with no compiler support would be a lie. Seeking a separate input keeps video timing untouched.

**Boundary.** Negative offsets may not read before the start of the source (validated). Cross-clip J/L (audio spanning a cut) still requires a separate audio track - documented, not silently approximated.

## DR-7: AV-13 identity correction and AV-12/13 measured recipes (V3)

**Decision.** AV-13 is @munahrashid (setup-reaction-proof, lifestyle-montage,
event-mini-documentary), replacing the former provisional POV direction. AV-12
is @ezekiel_fx (rapid-contrast, lyric-perseverance, before-after-proof). Both
are sample-studied from authorized uploads: `templates/AV-xx/recipes.json`
carries shot maps, audio onsets, tempo candidates, text geometry, grade trials
and explicit unknowns. Statuses: `research=sample_studied`,
`audio_identity=partial`, `implementation=not_tested` (until user approval),
`style_approval=pending`. AV-14 was added later (DR-11).

**Why.** The V3 master handoff supersedes earlier provisional briefs; measured
evidence replaces creator guesses. Exact fonts/LUTs/retiming and most music
identities stay unknown (Waka Waka is a composition match by lyric evidence
only) and are recorded as such, never fabricated.

**Boundary.** No creator footage/audio is copied; previews use the user's own
authorized media. Do not claim verified production style until rendered
fidelity comparison and user approval.

## DR-8: Reference typography protection replaces brand-over-reference precedence

**Decision.** The old rule "brand overrides reference palette/fonts" is
removed everywhere (instructions, skills, compiler policy). Reference
treatment matches the measured reference fingerprint; brand memory applies
only its authorized fields (grade on footage, compatible/requested assets,
approved outro). Explicit current-chat instruction may change a font.

**Why.** V3 production policy: two independent dimensions (operation clip/edit
x treatment template/reference/neutral) with mode-specific layers. Brand
memory must be invariant-preserving for reference text across brands.

## DR-9: Persistent brand editing memory

**Decision.** Per-design-system memory lives at
`<bundleDir>/memory/brand-memory.json` (`avs.brand-edit-memory/1`): approved
grade (LUT hash or eq fallback), assets, bookends. Publication requires
`approved=true` + `approval.source`; drafts via `propose`. Writes are atomic
and revisioned; the brand lock embeds revision+hash and reports
missing/proposed/locked/asset-mismatch/source-changed. Chat overrides are
project-only unless explicitly persistent.

**Why.** Same brand must reuse its grade/outro across sessions and agents
without conversation memory as the source of truth, and without leaking
across brands.

## DR-10: Piecewise speed curves and keyframed rotate/opacity are compiled, not schema-only

**Decision.** `clip.speedCurve` (points over output frames, linear interp)
compiles as per-segment average speeds with cumulative frame-rounded source
accounting validated against the clip window. `transform.rotate` keyframes
compile to per-frame rotate expressions; `opacity` keyframes compile via geq
RGB scaling (linear, clamped). The per-segment `fps` renormalisation is
required: sub-tick PTS otherwise collapses frames in concat (60 -> 36,
verified).

**Boundary.** Opacity fades RGB toward black (fade-effect semantics), it does
not alpha-composite. Speech speed curves still require pitch-preserving
atempo (already the audio path) and caption remapping by the same map.


## DR-11: AV-14 payoff-counter template (three-input clone call)

**Decision.** AV-14 (@planfomo payoff-counter, `templates/AV-14/`) is added
at the user's request from the founding 2026-12-14 production, superseding
DR-7's "no AV-14" line (which referred to the discarded provisional
direction). Call shape: the user supplies only a reference video, an audio
file and an assets path (`skills/avs-payoff-counter/SKILL.md`); the agent
measures cuts/captions/font, searches footage under hard constraints (no
faces, no crowds, caption-eyeline lock, sticker legibility, distinct
windows), and delivers with-audio + no-audio masters. User-dictated timings
and reorders always win, with conflicts flagged, never silently substituted.

**Why.** The founding clone was iterated and approved by the user shot by
shot (exact reference cuts, eyeline-locked counter captions, measured
Nimbus Sans Bold 128px fit, full-bleed 9:16 by user choice over reference
bars). Codifying it makes every future call a three-input job.

**Boundary.** Sample-studied from one reference; `implementation=not_tested`
until an AVS-native (`edit.json`) render passes, `style_approval=pending`.
Counter captions are reproduced from the measured reference or supplied by
the user — never invented earnings claims. No creator media/audio copied.
