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
