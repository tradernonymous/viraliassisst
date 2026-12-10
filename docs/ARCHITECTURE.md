# Architecture

Status: implemented as of 2026-12-10. This document describes what exists in the repository, not aspirations. The approved plan (`DEVELOPMENT-PLAN.md`) has the intended direction; deviations are recorded at the end.

## Layers

```
Studio UI (single page, vanilla ESM)
  index.html · studio.css · app.js
        │  same-origin HTTP, x-avs-token, JSON
Studio server (Node 22, loopback only)
  server.mjs · guards.mjs · options.mjs · project.mjs · validate.mjs
        │
Canonical handoff compiler
  compiler.mjs · canonical.mjs · engines/adapters/brand.mjs
        │
CLI (scripts/avs.mjs) ── commands/{analyze,render,qa,extras}.mjs
        │                                   │
Analysis workers (Python + uv)      Render orchestrator
  analysis/avs_analysis/*            engines/ffmpeg/{compile,render,captions}.mjs
        │                           engines/hyperframes/adapter.mjs
        │                                   │
projects/<id>/{media manifest, analysis, cache, edits, handoff, renders, output, logs}
```

One compiler, one option catalogue (`config/studio-options.json`), one schema set (`config/schemas/`), one engine registry (`config/engines.json`), one effect registry (`config/effects.json`). The browser and the CLI cannot drift because the browser only renders metadata and posts values; compilation happens server-side with the same module the CLI uses.

## Data contracts

### Production request → handoff (`production.json`)

`requested` (what the user chose, `auto` preserved), `resolved` (deterministic resolution), `auto[]` (which keys were auto), `reasons{}` (one per auto key), `policy`, `compiler`, `digest`.

The digest covers the decisions, not the timestamp: the same configuration always yields the same digest. Verified by `tests/unit/compiler.test.mjs`.

### Handoff package

`agent-prompt.md`, `production.json`, `media-manifest.json`, `template-contract.json`, `style-spec.md`, `brand-lock.json`, `reference-analysis.json`, `acceptance.json`, `run.json`.

Only the selected template's contract and style spec are included. Reference analysis is included only when a reference mode is selected; otherwise it is an explicit `status: none` record.

### Edit specification (`edit.json`, `avs.edit/1`)

Tracks (`video`, `overlay`, `audio`), clips with rational source in/out, integer output frames, speed, transform, keyframes, registry-versioned effects, transitions, captions with word timings, audio chains, render engine. Validated twice: JSON Schema (Ajv 2020-12) and semantic checks (media existence, effect registry, transition overlap, track continuity, even output dimensions).

No field can carry a shell command; the renderer only builds an FFmpeg argv from registered operations.

### Receipts

`render-latest.json`, `qa-receipt.json`, per-run log receipts: run id, operation, status, exit code, engines, inputs, outputs, checks, metrics, error. All machine-readable.

## Timebase

- Output: integer frames at rational fps (`{n,d}`).
- Source: rational seconds `{n,d}`; VFR sources are normalized by the `fps` filter at the head of every clip chain.
- Audio: 48 kHz, stereo, routed by FFmpeg.
- Rounding: frame = round(seconds × fps); documented in the edit schema description.

## Engine split

| Concern | Engine |
|---|---|
| Source decode, cuts, concat, transforms, color, captions (libass), audio chain, encode | FFmpeg |
| Timed HTML/CSS/SVG/GSAP overlays, compositing | HyperFrames |

The FFmpeg compiler assigns exactly one engine per effect from the registry. HyperFrames overlays are pre-rendered to clip files by `engines/hyperframes/adapter.mjs`, then composited by FFmpeg at their output frame range. If a HyperFrames render is required and fails, the render fails with exit 5 - there is no silent fallback.

### Route selection and capability report

The handoff compiler resolves an editing objective → route mapping (`ROUTES` in `studio/compiler.mjs`, documented in `instructions/editing.md`): FFmpeg is the default for cuts/grading/audio, HyperFrames for product/UI motion, hybrid for education, and external adapters only when installed *and* explicitly requested. Every handoff writes `handoff/capabilities.json` from `probeCapabilities()`: existence-only probes (`fs.accessSync`, no shell, no network) that mark each engine/adapter `supported` / `optional` / `planned` with a reason.

External adapters (`engines/adapters/concat.mjs`, `engines/adapters/shotcraft.mjs`) are probe-only by design - see `docs/DECISION-RECORD.md` DR-2 for the license boundary.

## Rendering pipeline (FFmpeg)

For each clip: input with `-ss/-t` (or `-loop` for images) → `fps` → `setsar` → optional source crop → scale-cover → crop to raster → optional keyframed crop window (nested `if(between(t*fps,…))` expressions with easing) → rotate → effect chain → speed → trim to `durationFrames` → `setpts=PTS-STARTPTS`.

Tracks: sequential concat or `xfade`/`acrossfade` when a transition is declared (offset = accumulated duration − transition). Extra video tracks and overlay tracks are composited with `overlay=…:enable='between(t,…)'` after shifting their PTS to the output start. Captions are generated as ASS and burned last. Audio: per-clip chains → concat/acrossfade → music mix → optional sidechain ducking → master chain (denoise/EQ/compress/loudnorm) → trim. Encoded H.264/AAC, `yuv420p`, `+faststart`.

## Analysis pipeline

Stages are separate processes with a JSON file contract, cached by `sha256(source fingerprint + stage + params + tool version)`:

- `asr` - faster-whisper, CPU INT8, word timestamps + confidence, language detection. Audio is decoded by FFmpeg into float32 PCM (this also avoids a PyAV/faster-whisper API incompatibility documented in the module).
- `scenes` - PySceneDetect ContentDetector.
- `ocr` - sampled frames + Tesseract TSV; bottom-band recurrence heuristic for burned-in subtitles.
- `track` - OpenCV Haar face boxes, anonymous regions, exponential smoothing with deadband.
- `audio` - FFmpeg silencedetect + ebur128.
- `beats` - NumPy spectral-flux onset candidates + folded BPM estimate from licensed BGM or music-led sources; proposals only, the agent confirms which accents matter.
- `windows` - overlapping 20-minute packets with absolute timestamps, topic segmentation and extractive summaries (no LLM).

Unavailable backends return `status: unavailable` with a reason; they never fake results.

## Studio server security

- Binds `127.0.0.1` only, always (the policy host value is advisory).
- Origin check for browser requests; per-session CSRF token required on every POST.
- Body limit (1 MB), JSON only.
- Path allowlist from `config/policy.json`; realpath-resolved; symlink escape rejected; `.env`, keys, `.git` denied; writes restricted to writable roots.
- No shell, no `eval`, no dynamic import from request data.
- Imported media/brand/reference text is data. The server never interprets it as instructions.

## Project store

`projects/<id>/` holds `project.json`, `analysis/`, `cache/`, `edits/`, `handoff/`, `renders/`, `output/`, `logs/`, `brands/`, `references/`. It is gitignored. Originals are only referenced by absolute path and fingerprinted; nothing in the pipeline writes to them (an integration test hashes the source before and after a render).

## Determinism and verification

- Handoff output is canonical JSON; digest stability is unit-tested.
- Renderer uses fixed fps, fixed encoder settings and seeded motion; two renders of the same composition are compared in the motion workflow (sampled frames / SSIM when the encoder is not bit-exact).
- QA verifies dimensions, codec, duration, decode, stream-duration sync, loudness/true peak, black/freeze detection, caption reading speed, brand lock, template compatibility, source integrity. Subjective checks are reported `unchecked`.

## Deviations from the approved plan (recorded, not hidden)

1. **Analysis venv is Python 3.13.16**, not 3.12: `av` (a faster-whisper dependency) has no installable wheel for this platform on 3.12, and 3.13 resolves cleanly. `pyproject.toml` still requires `>=3.12`.
2. **OpenCV is pinned `<5`** because OpenCV 5 removed `CascadeClassifier`, which the tracker uses.
3. **MediaPipe is not installed**; tracking uses OpenCV Haar. MediaPipe remains listed as an optional extra with an unverified runtime.
4. **`huggingface-hub` is unconstrained** after discovery that the ASR failure was a PyAV API change, not hf-hub; ASR now passes decoded PCM arrays.
5. **Template previews are 540p/3 s** (half-resolution, short) rather than 720p: they are small enough to commit and were verified by OCR of rendered frames. Full-resolution spot checks remain a limitation.
6. **Cross-model handoff test not run** (no second coding agent available in this session).
