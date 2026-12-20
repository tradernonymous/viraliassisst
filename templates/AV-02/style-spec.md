# AV-02 - Token-Driven Motion System (element + style presets)

A **proposed-default** template (not sample-studied: no reference video is
measured yet). It turns a brand's design tokens into a theme, generates
motion / 2D / 3D / background / chart elements from that theme, and composes
viral editing styles from those elements as data.

```
tokens (design/<brand>/tokens/*.css  or  brands/<brand>/tokens.json + motion.json)
  -> theme (color, typography, spacing, radii, shadow, motion, captions)
  -> element generators (18 elements, elements/manifest.json)
  -> style presets (8 presets, styles/presets.json)
  -> beat plan (planning/plan.mjs: hook formula, beat sheet, gates)
  -> template layouts (9x16, 16x9)
```

**Status:** `research=proposed-default`, `audioIdentity=unknown`,
`implementation=not_tested` (elements generate and render through HyperFrames;
no full AV production has been reviewed), `style_approval=pending`.

Everything is data-driven: a new element is an entry in
`elements/manifest.json` + a generator + a params schema; a new trend is an
entry in `styles/presets.json`. No component carries a trend name.

## Renderer and compiler routes

The template works with multiple compilers and renderers, but each route is
probed, not assumed (`docs/UPSTREAM-EVALUATION.md`):

| Route | Role here | Status |
|---|---|---|
| FFmpeg | edit clip cutting, media, compositing, captions | in-use (external binary) |
| HyperFrames | compiles the generated HTML overlays to PNG / MP4 / ProRes 4444 alpha | in-use (pinned `config/engines.json`) |
| Concat | optional external montage compiler | optional - AGPL, external process only, explicit request |
| OpenMontage | idea-level reference only | reference - AGPL, no code may be copied or run in-tree |
| three.js | selective 3D inside overlays | optional (MIT) |
| Blender | offline 3D pre-renders / glTF export | optional external (GPL) - not installed here |
| OpenMotion | reference-video -> motion-graph reconstruction | optional later, out of scope |
| RE:AE / Motion Canvas / Manim | alternative motion engines | optional external |

Honest limits on this machine (2026-12-21): HyperFrames 0.8.113 + Chrome +
FFmpeg are present; `concat` is on PATH; **Blender, three.js, OpenMotion and
RE:AE are not installed**, so 3D elements render as CSS 3D (deterministic in
headless Chrome) and `.glb`/`.obj` export reports `planned` with a reason
instead of pretending.

## Files

| Path | Holds |
|---|---|
| `template.json` | descriptor (schema `template.schema.json`) |
| `contract.json` | required / prohibited treatments, asset roles, timing law |
| `qa.json` | hard checks, forbidden treatments, subjective checks |
| `av-02.json` | brand directory resolution, fps, currency hints |
| `_shared/tokens.mjs` | token pipeline: CSS vars + bundle JSON -> theme; off-token validation |
| `elements/manifest.json` | element registry (kind, exports, params, token keys, materials, motion primitives) |
| `elements/params.mjs` | typed params schema + validation per element |
| `elements/generate.mjs` | element generators -> seekable HyperFrames overlay HTML |
| `styles/presets.json` | 8 viral editing style presets, token references only |
| `styles/compose.mjs` | preset -> full composition (safe zones, caption look, CTA, effects) |
| `planning/plan.mjs` | planning layer: hook formula vocabulary, preset -> beat plan, plan validation, plan -> markdown |
| `layouts/9x16.html`, `layouts/16x9.html` | committed compositions (hook-first preset, demo-alpha tokens) |
| `scripts/av02.mjs` | agent CLI: list / create / plan / plan:validate / validate / tokens / export:png / export:clip |

## Usage

```bash
# what exists
node templates/AV-02/scripts/av02.mjs list elements
node templates/AV-02/scripts/av02.mjs list styles
node templates/AV-02/scripts/av02.mjs list tokens --brand demo-alpha

# generate one element overlay (HTML; validates params and tokens)
node templates/AV-02/scripts/av02.mjs create --brand demo-alpha --element sticker-badge \
  --params '{"label":"VIRAL","tone":"accent","atSec":0.2,"durationSec":1}' --out /tmp/opencode/av02-out

# render it through HyperFrames
node templates/AV-02/scripts/av02.mjs export:png  --brand demo-alpha --element counter --params '{"to":1234,"prefix":"$"}' --out /tmp/opencode/av02-out
node templates/AV-02/scripts/av02.mjs export:clip --brand demo-alpha --element coin-3d --params '{"material":"metallic-gold"}' --alpha --out /tmp/opencode/av02-out

# every element x every demo brand, tokens only
node templates/AV-02/scripts/av02.mjs validate
```

## Planning a piece (preset -> beat plan)

A preset says how the piece looks; the plan says how it is built beat by beat.
Every preset carries `planning.hookFormula` (one of the ten short-form hook
shapes, `HOOK_FORMULAS` in `planning/plan.mjs`) and `planning.pillar`
(Teach / Story / Trend / Promotion).

```bash
# beat sheet + plan JSON for a preset
node templates/AV-02/scripts/av02.mjs plan --style hook-first --duration 30 --out /tmp/opencode/av02-plan

# re-validate an edited plan
node templates/AV-02/scripts/av02.mjs plan:validate /tmp/opencode/av02-plan/plan-hook-first-9x16.json
```

The plan fixes the hook window, the pattern-interrupt frame, each body beat's
frame range / element / effect / entry budget, the CTA, the end hold (30-45
frames) and the gates it unlocks (runbook states: `confirmed` ->
`treatment_locked` -> `brand_locked` -> `draft` -> `qa`). Cut lengths come from
the preset's own `pacing.cutSec`, floored by `contract.json`
`timingConstraints.fastCutSec`; nothing in a plan is a literal color, font or
duration. Cuts are expected on beat onsets within +/-3 frames - check them
against the audio map before the fine cut.

## Reference and QA tooling (vendored skills)

`skills/vendor/reelbench-skills/` holds three Apache-2.0 skills from
[eternityspring/reelbench-skills](https://github.com/eternityspring/reelbench-skills),
unmodified, with their LICENSE:

| Skill | Use here |
|---|---|
| `video-shots` | shot breakdown of a produced piece or a reference: measured cuts/durations (ffmpeg) + judged shot size / category / camera / frame description, 15 deterministic quality gates |
| `video-sync` | composite a video with its shot data alongside it; a portrait (9:16) source stacks side by side, footage left, panel right |
| `video-scrub` | strip metadata before sharing media (whitelist rebuild; SEI / AAC DSE / compressorname handled, byte-level verification) |

Each runs on `node` + `ffmpeg`/`ffprobe` with no npm dependencies; `video-sync`
also needs a headless Chrome. They complement `analysis/avs_analysis/video_map.py`:
video-map measures a whole video in one pass (scenes, OCR, ASR, beats, per-shot
color/luma/motion), video-shots produces the reviewed, gate-checked shot table
and report. Run their own selftests after touching anything there:
`node skills/vendor/reelbench-skills/video-shots/scripts/selftest.mjs`.

## Adding a style (a new trend)

1. Add an entry to `styles/presets.json` with the caption look, pacing,
   transitions and effects, referencing token roles only (for example
   `"activeWord": "accent"`, never `"#FBBF24"`), plus `planning`:
   `{ "hookFormula": "T3", "pillar": "Teach" }`.
2. Run `node templates/AV-02/scripts/av02.mjs create --brand <b> --style <id>`.
3. Run `node templates/AV-02/scripts/av02.mjs plan --style <id>` and read the
   beat sheet before editing anything.
4. Validate tokens and render a preview. Nothing else changes: no component
   knows the trend's name.

## Adding an element

1. Register it in `elements/manifest.json` (kind, exports, params, token keys).
2. Add its params schema to `elements/params.mjs`.
3. Add its generator to `elements/generate.mjs` (use `var(--color-*)`,
   `var(--font-*)`, `var(--motion-*)` only; author a paused `AVSTl` timeline).
4. Add a `.prompt.md` next to it describing when an agent should call it.
5. Run `av02.mjs validate` and render a PNG + clip sample.

## Brand sources

The brief names `design/aish-capital/` and `design/sambanggold/` as token
folders. When those design systems are mounted at that path, `av02.mjs`
reads their `tokens/*.css` (plus `styles.css`). This repo currently ships
three demo bundles under `brands/` (`neutral`, `demo-alpha`, `demo-beta`),
which use the `tokens.json + motion.json` shape - both shapes normalize into
the same theme. A brand is attached per project by `avs brand import ...`;
one brand per composition, never two.
