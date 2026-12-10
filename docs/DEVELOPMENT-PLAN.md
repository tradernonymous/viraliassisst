# AVS / viraliassisst - development plan

Status: **approved by the owner on 2026-12-10.** Implementation is in this repository; the current capability, deviations and benchmarks are recorded in `README.md`, `docs/ARCHITECTURE.md` and `docs/BENCHMARKS.md`.
Prepared 2026-12-10. Working name: **AVS** (Agentic Video Studio). The owner may rename the product; the repository is `tradernonymous/viraliassisst` and its display name is the owner's call.

This plan implements the attached `AGENTIC-VIDEO-STUDIO-AGENT-SPEC.md`. Where the spec offers options, this document records the concrete choice and why. Where the spec asks for research, the findings are summarized here and detailed in [`UPSTREAM-EVALUATION.md`](UPSTREAM-EVALUATION.md).

---

## 0. Decisions already fixed by the brief

- Local-first, Linux-first, model-independent. Any coding agent that reads `AGENTS.md` can run the handoff; no provider-specific runtime, no mandatory LLM/VLM/cloud API.
- Studio is a **single-page configurator**: media → options → handoff. No timeline, storyboard, scene, canvas or keyframe editor anywhere in the product.
- The coding agent does creative execution; the user directs.
- Originals are immutable. All writes go to project work directories.
- FFmpeg + HyperFrames are the primary render engines.
- Eleven templates (AV-01…AV-11) with independently composed 9:16 and 16:9 layouts; 1:1 / 4:5 only when tested.
- No parity claims with CapCut/Premiere/After Effects until a capability is implemented and tested.
- EzyMap repositories are **read-only inspiration** and were not modified. No EzyMap branding is carried over.

---

## 1. This PC - measured baseline

Measured now, so defaults are grounded rather than guessed:

| Resource | Value | Consequence |
|---|---|---|
| CPU | Intel i3-10100F, 4 cores / 8 threads, 3.6 GHz (4.3 boost), 6 MB L3 | Bounded parallelism: 4-6 workers max; one heavy analysis job at a time. |
| RAM | 15 GiB total, ~4.2 GiB available in this session, 9.7 GiB swap | Hard memory budgets; proxies and streaming; never load a full video into RAM. |
| GPU | NVIDIA GTX 1050 Ti, 4 GB VRAM, driver 580.196.07 (Pascal, compute 6.1) | CPU is the default. GPU is optional and only after a benchmark; no bf16, tight VRAM. |
| Disk | 555 GB free on `/mnt/hdd` (project), 55 GB free on `/` | Projects, proxies and renders live under `projects/` on the HDD; caches have a quota. |
| OS | Linux Mint 22.3 (Ubuntu 24.04 base), kernel 7.0.0-44 | `apt` packages available; no Flatpak requirement. |
| FFmpeg | 6.1.1, GPL-enabled Ubuntu build, libass/x264/x265/libvpx present | Sufficient for the MVP. Minimum supported: 6.1. |
| Node | 22.24.0 (HyperFrames needs ≥ 22.19.0) | OK. |
| Python | 3.12.3 with uv 0.13.5 | Analysis workers run under uv-managed environments. |
| Browsers | Google Chrome installed; Puppeteer/Playwright caches present | HyperFrames can render locally; no download needed. |
| Other | git 2.43, yt-dlp 2026.08.19, tesseract present | URL intake and OCR available immediately. |

Resolved Python set on 3.12 (verified with `uv pip compile`, not yet installed): `faster-whisper 1.2.1`, `ctranslate2 4.9.2`, `av 19.0.2`, `mediapipe 1.3.0`, `onnxruntime 1.32.0`, `scenedetect 0.7.4`, `opencv-python-headless 5.1.0.95`, `numpy 2.5.5`.

All speed numbers in this plan are **targets to measure**, not measured results. The plan deliberately avoids claiming benchmark numbers before running them.

---

## 2. Repository and dependency evaluation

Full matrix with licenses and verdicts: [`UPSTREAM-EVALUATION.md`](UPSTREAM-EVALUATION.md). Summary:

### Adopted as real dependencies

| Area | Choice | License |
|---|---|---|
| Render (motion/overlays) | HyperFrames CLI `0.10.29` (pin after smoke test) | Apache-2.0 |
| Render (footage/audio/encode) | System FFmpeg ≥ 6.1 | LGPL/GPL build, external binary |
| ASR | faster-whisper + CTranslate2, CPU INT8 | MIT |
| Shot detection | PySceneDetect | BSD-3-Clause |
| Frames/boxes/sheets | OpenCV headless | Apache-2.0 |
| Face/pose/hand detection | MediaPipe (candidate; runtime smoke test in Phase 2) | Apache-2.0 |
| OCR | Tesseract CLI | Apache-2.0 |
| Subtitles | libass via FFmpeg | ISC |
| URL intake | yt-dlp (authorized media only) | Unlicense |
| Schema validation | Ajv (JSON Schema 2020-12) | MIT |
| Interchange | OpenTimelineIO (optional export) | Apache-2.0 |
| Motion runtime | GSAP inside HyperFrames paused timelines | Free-for-all custom license |
| Studio tests | Playwright (dev only) | Apache-2.0 |
| Brand input format | DESIGN.md (one of several accepted formats) | Apache-2.0 |

### Architectural references (no code copied)

OpenMontage (AGPL-3.0 — reference only), Kinocut (guarded CLI/MCP receipts), Cutscene (structured edit decisions), OpenClipper, autoclip, ShortsFlow, ClippyMe, FluxClip, Clipyyy, ClipsAI, MLT/Kdenlive (timeline semantics), EzyMap Video System (single-page intake + handoff compiler pattern; read-only), Spec Kit, PromptKit, DTCG.

### Rejected or deferred

- No editor UI, no Electron desktop shell, no cloud render, no mandatory model API.
- OpenMotion and Blender-driven 3D are deferred beyond MVP.
- Any project requiring a paid service or an external LLM/VLM is reference-only.

---

## 3. System architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│ Studio (single page, vanilla ESM, no build step)                      │
│  pickers · validation · preset save/restore · resolved summary        │
└───────────────┬──────────────────────────────────────────────────────┘
                │ loopback HTTP (127.0.0.1), CSRF token, path allowlist
┌───────────────▼──────────────────────────────────────────────────────┐
│ Node 22 local server + CLI (scripts/avs.mjs)                          │
│  one canonical compiler: studio/compiler.mjs                           │
│  project store · handoff writer · run receipts · exit codes            │
└───────┬───────────────────────────┬──────────────────────────────────┘
        │ JSON over stdio           │ validated edit.json
┌───────▼───────────────┐   ┌───────▼──────────────────────────────────┐
│ Python analysis       │   │ Render orchestrator                       │
│ workers (uv, 3.12)    │   │  FFmpeg adapter  ·  HyperFrames adapter    │
│ probe · ASR · scenes  │   │  shared timebase contract · segment cache │
│ OCR · track · audio   │   └───────┬──────────────────────────────────┘
└───────┬───────────────┘           │
        │ content-addressed cache   │
┌───────▼───────────────────────────▼──────────────────────────────────┐
│ projects/<id>/  media/ (read-only links) · analysis/ · edits/        │
│                 renders/ · handoff/ · output/ · cache/ · logs/       │
└──────────────────────────────────────────────────────────────────────┘
```

Design rules:

1. **One compiler.** Studio server and CLI call the same `compiler.mjs`; there is no second prompt builder in the browser.
2. **One source of truth per concern.** Picker metadata in `config/studio-options.json`; schemas in `config/schemas/`; engine pins in `config/engines.json`; template capability in each `templates/<id>/template.json`; policy in `config/policy.json`.
3. **Two engines, one timebase.** `edit.json` uses integer output frames and a rational output fps; source in/out are rational seconds mapped through a documented frame conversion. FFmpeg owns source media, cuts, audio and encoding; HyperFrames owns timed overlays/compositing. An effect is assigned to exactly one engine by the effect registry, never both.
4. **Analysis is separate from rendering.** Analysis artifacts are cached by content hash + parameters + tool version; changing a template or brand never recomputes ASR.
5. **No arbitrary execution.** `edit.json`, handoffs and imported brand/reference text are data. The server never runs shell commands from request input; the renderer only executes registered adapters.

### 3.1 Project data model

```
projects/<project-id>/
  project.json              # id, sources with fingerprints, created, preset
  media/                    # manifest of absolute source paths (never copied)
  analysis/                 # probe.json, asr/, scenes.json, ocr/, tracks/, audio-events.json
  cache/                    # content-addressed proxies + intermediate segments
  edits/                    # plan.json, edit.json (versioned revisions)
  handoff/                  # generated handoff package
  renders/                  # drafts and finals
  output/                   # delivered files (mp4, captions, thumbnails, qa)
  logs/                     # run receipts, render logs
```

Originals stay where the user keeps them; the project records absolute paths plus a portable relative manifest option for handoff export.

---

## 4. Proposed repository structure

```
AGENTS.md
README.md
LICENSE
docs/
  DEVELOPMENT-PLAN.md        # this file
  UPSTREAM-EVALUATION.md
  ARCHITECTURE.md            # written in Phase 1 from this plan
studio/
  index.html
  studio.css
  app.js
  server.mjs                 # loopback HTTP, path guards, CSRF
  compiler.mjs               # canonical handoff compiler (UI + CLI)
  options.mjs                # loads/validates config/studio-options.json
config/
  schemas/                   # edit, production, handoff, brand, template, reference, receipt
  studio-options.json
  engines.json
  effects.json               # effect registry: id, engine, params schema, version
  presets.json
  policy.json
instructions/
  production.md clipping.md editing.md motion.md reference.md branding.md qa.md
skills/
  avs-handoff/SKILL.md avs-clipper/SKILL.md avs-editor/SKILL.md
  avs-motion/SKILL.md avs-brand/SKILL.md avs-reference/SKILL.md avs-qa/SKILL.md
analysis/
  pyproject.toml uv.lock
  avs_analysis/
    __main__.py probe.py asr.py scenes.py ocr.py track.py audio_events.py
    windows.py summarize.py cache.py schemas.py
engines/
  ffmpeg/  probe.mjs compiler.mjs filters.mjs audio.mjs render.mjs
  hyperframes/ adapter.mjs compositions/ recipes/
  adapters/  otio.mjs brand.mjs reference.mjs
templates/
  AV-01/ template.json contract.json style-spec.md qa.json
        layouts/9x16.html layouts/16x9.html previews/
  ... AV-11
brands/
  neutral/ DESIGN.md brand.json tokens.json motion.json asset-manifest.json
references/
  README.md schema/ (style records live in projects, not the repo)
scripts/
  avs.mjs studio.mjs preflight.mjs install.mjs qa.mjs package.mjs
tests/
  fixtures/ (generated, tiny) unit/ integration/ regression/ ui/
projects/                    # gitignored working media/cache/renders
```

Notes: `projects/` is gitignored. Template previews are the only committed renders, kept small (720p, short). `brands/neutral` is the only built-in brand.

---

## 5. Studio - single-page configurator

Vanilla HTML/CSS/ESM served by `studio/server.mjs` on `127.0.0.1:4317` (configurable). No framework, no CDN, no build step: it must work offline. Keyboard accessible, progressive disclosure, desktop and responsive.

### 5.1 Picker contract

Option IDs are stable strings; labels come from `config/studio-options.json`. Defaults are `auto` wherever the agent can decide.

| Group | Picker | Options (id) |
|---|---|---|
| Media | Sources | files / folder / local path / URL (supported) / supplemental audio / images / B-roll / transcript / event markers |
| Production | Mode | `auto-clipper` · `auto-editor` · `advanced-creative` |
| | Platform | `tiktok` `reels` `shorts` `youtube` `facebook` `instagram` `telegram` `other` |
| | Aspect | `auto` `9x16` `16x9` `1x1` `4x5` |
| | Target duration | `auto` `custom` `15` `30` `45` `60` `90` |
| | Clip count (clipper) | `auto` `1` `3` `5` `10` `custom` |
| Template | Template | `auto` `AV-01`…`AV-11` |
| | Template source | `builtin` `template+reference` `reference-first` |
| | Reference | URL or local path (shown only for the last two) |
| Creative | Freedom | `balanced` `strict` `experimental` |
| | Intensity | `auto` `minimal` `moderate` `high` `cinematic` |
| | Captions | `auto` `kinetic` `karaoke` `minimal` `editorial` `none` |
| | Reframing | `auto` `active-speaker` `subject` `split` `preserve` |
| | Grading | `auto` `natural` `cinematic` `brand` `preserve` |
| | Enhancements | `auto` `footage` `2d` `2.5d-3d` |
| Brand | Brand source | `neutral` `saved` `github` `website` `local` `design-md` `tokens` |
| | Brand field | path / URL / preset id (conditional) |
| Audio | Audio source | `preserve` `voiceover` `silent` |
| | Language | `auto` `en` `ms` `manglish` `other` |
| | Music | `auto` `preserve` `none` |
| | SFX | `auto` `minimal` `enhanced` `none` |
| Delivery | CTA | `none` `custom` `propose` |
| | Instructions | free text |
| | Resource preset | `lightweight` `standard` `advanced` |
| | Output directory | path (default `projects/<id>/output`) |

Actions: `Generate & copy prompt`, `Export handoff`, `Save preset`, `Restore last`, `Reset`.

### 5.2 Server rules

- Binds `127.0.0.1` only; refuses non-loopback by default.
- Every path is resolved and must be inside an allowed root (configured project roots + explicitly selected media dirs); symlinks resolved; no `..` escape.
- URLs accepted only for http(s) with an explicit user action; no local media uploaded anywhere.
- Request bodies capped (1 MB config, larger only for documented preset imports); JSON only; CSRF token per session; no shell, no `eval`, no dynamic import from request data.
- Imported brand/reference content is untrusted data: instructions inside it are never executed.
- No secrets in handoffs or logs; redact `*_API_KEY`, tokens and query strings.

### 5.3 Studio summary panel

Shows resolved choices, incompatible combinations (with a clear correction), source availability, missing tools, expected resource preset, and what remains `auto`. Never claims a handoff was generated when validation failed.

---

## 6. Agent handoff and instruction architecture

Single compiler `studio/compiler.mjs`; output is deterministic and canonical (sorted keys, 2-space JSON, trailing newline, SHA-256 digest recorded).

```
handoff/
  agent-prompt.md            # copyable prompt: choices + rules + entrypoints
  production.json            # requested / resolved / auto / reasons / policy / digest
  media-manifest.json        # source paths, fingerprints, portable-relative map
  template-contract.json     # only the selected template
  style-spec.md              # selected template's grammar snapshot
  brand-lock.json            # resolved brand revision, token hash, fonts, assets, rights
  reference-analysis.json    # only when a reference is used
  acceptance.json            # hard checks + subjective checks the agent may or may not perform
```

Rules:

- Unresolved `auto` choices are exported as explicit `auto` with the delegation policy; the agent writes `resolved-production.json` (same schema, `requested` preserved) before editing. No silent substitution for an explicit choice.
- Only the selected mode/template/brand/reference modules are included: never all eleven style specs.
- `agent-prompt.md` is self-contained; it references files in the package and inline critical rules. It never relies on a chat link.
- Invalid or incompatible picks fail compilation with exit code 3 and a field-level error list.

Instruction modules (`instructions/*.md`) are the shared knowledge; `AGENTS.md` is the root entrypoint mapping which module/skill applies when. Skills (`skills/*/SKILL.md`) are scoped operations with their own inputs/outputs and are referenced from the handoff by path.

Agent sequence (also written into `acceptance.json`):

`inspect → analyze → plan → resolve defaults → validate → edit → draft render → review → targeted correction → final render → verify → deliver`

---

## 7. Canonical edit specification - `edit.json` v1

JSON Schema 2020-12 at `config/schemas/edit.schema.json`; Ajv validates in Node. All times are integer output frames or rational `{n,d}` seconds; conversion and rounding rules are documented in the schema description. Audio is routed in samples at 48 kHz.

```jsonc
{
  "schemaVersion": "avs.edit/1",
  "project": { "id": "…", "revision": 3 },
  "output": {
    "width": 1080, "height": 1920,
    "fps": { "n": 30, "d": 1 },
    "videoCodec": "h264", "audioCodec": "aac",
    "audioRate": 48000, "loudness": { "targetLufs": -16, "truePeakDb": -1.5 }
  },
  "brand": { "id": "neutral", "lockDigest": "…" },
  "template": { "id": "AV-01", "revision": 1, "mode": "auto-clipper" },
  "media": [
    { "id": "m01", "path": "/abs/source.mp4", "fingerprint": "sha256:…",
      "streams": [{ "kind": "video", "index": 0, "w": 1920, "h": 1080, "fps": { "n": 30000, "d": 1001 } },
                  { "kind": "audio", "index": 1, "channels": 2, "rate": 48000 }] }
  ],
  "tracks": [
    { "id": "main", "type": "video", "clips": [
      { "id": "c1", "mediaId": "m01",
        "sourceIn": { "n": 12, "d": 1 }, "sourceOut": { "n": 18, "d": 1 },
        "outputStartFrame": 0, "durationFrames": 180,
        "speed": { "n": 1, "d": 1 },
        "transform": { "scale": 1.0, "x": 0, "y": 0, "rotate": 0, "crop": null },
        "keyframes": [
          { "frame": 0, "prop": "transform.scale", "value": 1.0, "easing": "linear" },
          { "frame": 60, "prop": "transform.scale", "value": 1.06, "easing": "easeOutCubic" }
        ],
        "effects": [
          { "id": "eq", "version": 1, "params": { "contrast": 1.05 } }
        ],
        "transitionIn": { "id": "crossfade", "version": 1, "durationFrames": 8 }
      }
    ]},
    { "id": "overlay", "type": "overlay", "clips": [
      { "id": "o1", "html": "overlays/hook.html", "outputStartFrame": 0,
        "durationFrames": 90, "engine": "hyperframes" }
    ]},
    { "id": "master", "type": "audio", "clips": [] }
  ],
  "captions": { "style": "kinetic", "cues": [
    { "startFrame": 0, "endFrame": 36, "words": [{ "text": "Stop", "start": 0, "end": 8 }] }
  ]},
  "audio": { "master": { "chain": ["denoise", "eq", "compress", "loudnorm"] },
             "music": [{ "mediaId": "m02", "gainDb": -18, "duck": true }] },
  "render": { "engine": "hybrid", "effectVersions": { "eq": 1, "crossfade": 1 } }
}
```

Guarantees:

- No shell strings, no executable fields, no absolute output paths baked into schema-controlled fields.
- Every effect must exist in `config/effects.json` with a declared engine and parameter schema; unknown effects fail validation (exit 3).
- Transitions must not overlap beyond track capacity; clips must fit media duration after VFR normalization; every `mediaId` must resolve to an accessible file with a matching fingerprint at render time.

### 7.1 Effect registry

`config/effects.json` entries: `{ "id", "version", "engine": "ffmpeg|hyperframes|both", "params": <JSON schema>, "since" }`. `both` is only for primitives that are trivially identical (e.g. opacity); the compiler picks exactly one engine per occurrence and records it.

### 7.2 Supported operation groups (phased)

| Group | Phase | Engine |
|---|---|---|
| trim/split/ripple/reorder/merge/concat | 1 | FFmpeg |
| scale/position/rotate/crop/pan/zoom, reframing | 2-3 | FFmpeg |
| speed/freeze/ramp | 3 | FFmpeg |
| cuts/dissolve/fade, motivated transitions | 3 | FFmpeg |
| typography/titles/lower thirds/word captions | 1-3 | FFmpeg (libass) / HyperFrames |
| color exposure/contrast/saturation/curves/LUT | 3 | FFmpeg |
| layer/mask/chroma key/blend/opacity | 3-4 | FFmpeg / HyperFrames |
| SVG paths, motion graphics, GSAP recipes | 4 | HyperFrames |
| selective 3D (Three.js) | 4 (optional) | HyperFrames |
| audio denoise/EQ/compress/fade/duck/loudness | 3 | FFmpeg |
| MP4/WebM, subtitles, thumbnails | 1-7 | FFmpeg |
| OTIO export (supported subset) | 3 | adapter |

Advanced rotoscoping, planar tracking and camera reconstruction are explicitly later targets and are not promised in this release.

---

## 8. Render engine contract

- **FFmpeg adapter**: compiles the validated edit into filtergraphs or cached intermediate segments. It owns source decoding, trims, transforms, speed, grading, audio chain and final encode. Segment cache keyed by (source fingerprint, effect chain hash, in/out frames).
- **HyperFrames adapter**: generates a composition (`index.html` + assets) for timed overlays/composites; all animations are paused timelines seeked by absolute frame; no `Date.now()`, no unseeded randomness, no `requestAnimationFrame`-driven state. Composition duration equals the assigned frame range.
- **Compositing**: if HyperFrames delivers alpha over the FFmpeg base, use it; otherwise use a documented opaque composite fallback (render the full frame in HyperFrames). The choice is recorded per project and tested in Phase 4.
- **Determinism**: fixed fps, fixed encoder settings, fixed threads where possible, seeded geometry. Regression compares frame hashes where stable, otherwise SSIM ≥ threshold on sampled frames with the reason recorded.
- **Loudness**: one master audio pass in FFmpeg (`loudnorm` two-pass) at the end; never normalize twice. Default target -16 LUFS / -1.5 dBTP, documented as a starting profile, not a platform mandate.

---

## 9. Analysis and clipping pipeline

Stages, all cached by content fingerprint + params + tool version:

1. **Probe/fingerprint**: SHA-256 of source, streams, duration, timebase, rotation, VFR flag, channels; proxy map to source timestamps. Proxies are analysis-only; final cuts read the source.
2. **Audio → ASR**: faster-whisper CPU INT8 with word timestamps and confidence; language auto; supplied transcript accepted; no speaker-identity claims (diarization is optional and ungrounded identities are never asserted).
3. **Shot boundaries**: PySceneDetect.
4. **OCR**: Tesseract on sampled frames; regions and text; detects burned-in subtitles so captions are not doubled.
5. **Subjects/tracks**: MediaPipe face/pose detections, smoothed tracked boxes; confidence stored; fallback to stable wide framing or letterbox.
6. **Audio events**: silence/activity, loudness envelope, clap/impact-ish onsets via FFmpeg filters (no ML).
7. **Window packets** (long media): overlapping 15-25 min windows with absolute timestamps, topic segments, compact summaries, persisted per window so interrupted runs resume.
8. **Agent selection**: the current coding model ranks candidates with evidence: source timestamps, hook/payoff, standalone context, visual suitability, audience relevance, uncertainty, reject reason. Proposed weights (heuristics, not view predictions): 25% standalone context, 20% hook, 20% information/entertainment value, 15% payoff, 10% visual suitability, 10% audience relevance.
9. **Global selection**: merge/dedupe overlaps and repeated content, extend to sentence boundaries, never stitch statements to change meaning; return fewer clips if quality is insufficient.
10. **Reframe**: tracked subject boxes → smoothed path with bounded velocity and deadband; active-speaker only with evidence; split-screen for multiple subjects; HUD/screen/OCR text regions preserved; platform safe regions respected; 9:16 and 16:9 composed independently.
11. **Finishing**: conservative dead-air removal, natural pauses kept, captions mapped to word times, template graphics/music/SFX per template, audio balance, draft render before final.

Content routes (tagged when the agent can tell): podcast/interview, education/tutorial, gaming/sports, lifestyle/vlog, product demo, silent video, livestream/webinar. Silent footage is explicitly uncertain for a non-vision agent; the handoff asks for user markers or a vision-capable reviewer instead of fabricating observations.

---

## 10. Templates AV-01 … AV-11

Each template directory:

```
template.json     # id, name, modes A/B/C, formats, capabilities, defaults, tiers
contract.json     # required/prohibited treatments, asset roles, timing constraints
style-spec.md     # grammar: narrative, type, motion, camera, sound, references
qa.json           # template-specific hard checks
layouts/9x16.html # independently composed
layouts/16x9.html
previews/         # short 720p preview renders, plus 1:1/4:5 only if tested
```

The eleven grammars follow the spec table (AV-01 talking head, AV-02 podcast, AV-03 motion explainer, AV-04 high-energy entertainment, AV-05 gameplay/event, AV-06 cinematic lifestyle, AV-07 UGC/direct response, AV-08 premium product, AV-09 product/UI demo, AV-10 documentary, AV-11 minimalist conceptual). Reference studies inform grammar; no reference footage, logos, music or assets are copied into the repo. Fidelity claims are limited to what the rendered previews actually show.

Freedom levels: `strict` locks core grammar; `balanced` allows new compositions/motion inside the grammar; `experimental` explores with separate approval before a template revision is promoted. Brand semantic constraints remain mandatory in all three.

Preview policy: all 22 ratio previews exist by the end of Phase 5, rendered at 720p draft quality (short, ~5-8 s) with at least one 1080p spot-check per template; the QA report lists exactly what was reviewed and what remains unchecked.

---

## 11. Reference video intake

Modes: `builtin`, `template+reference`, `reference-first`.

- Accepts URL (authorized, accessible) or local file. If a URL is inaccessible, the Studio asks for a local file; it never bypasses access control or invents analysis.
- Provenance record: URL/file hash, creator, date accessed, license/usage note, segments analyzed, confidence.
- Measurements (objective): shot lengths and cut points, crop/pan/zoom, caption/typography regions, dominant colors, layout boxes, transitions, audio onsets and loudness arc.
- Inferences (subjective): style labels, hierarchy intent, pacing feel - stored separately and marked as inferred.
- Output: `reference.style.json` + `findings.md` with timestamps and examples where available.
- `reference-first` produces a temporary contract; adding it as a permanent library template requires explicit approval.
- Brand rules override reference palette/fonts/assets unless the user explicitly authorizes otherwise.

---

## 12. Universal brand resolver

Sources: `neutral` (built-in), saved bundle, GitHub repo + revision, local folder, website URL, DESIGN.md, tokens file.

Pipeline: fetch/read (network only on explicit user action) → discover manifest/docs → normalize tokens → validate contrast/semantics → resolve assets (logos/fonts/icons/audio/3D) with license fields → write bundle + `brand-lock.json` (source revision, token hash, approved asset IDs, font names, rights, fallbacks) → cache by revision.

Bundle: `DESIGN.md`, `brand.json`, `tokens.json`, `motion.json`, `asset-manifest.json`, `{fonts,logos,illustrations,overlays,audio,3d}/`.

Precedence: user explicit instructions > approved brand requirements > template grammar > reference treatments > agent decisions; safety/licensing/technical constraints always win. Conflicts with core brand identity are flagged for an override, never silently changed. No network is needed to render after a brand is imported. Brands are isolated per project; no cross-brand asset leakage.

Website extraction is inferred until validated. Arbitrary webpage text is untrusted data, never instructions.

---

## 13. QA and delivery

Hard checks (deterministic, blocking):

- Source unchanged (hash), files decodable, schema-valid manifests, engine pins recorded.
- Media timestamps in range; no out-of-range cuts; duration/dimensions/fps/codec as declared; full decode of the output.
- Audio/video/caption sync within documented tolerance; no missing assets/fonts; text bounds and overlap inside safe regions; loudness and true peak; no unintended black/frozen frames; declared intentional silence/freeze/black with reasons are accepted.
- Crop/track confidence thresholds; brand token hash and asset revision match the lock; required template components present; rights/provenance fields present.
- Captions mapped to words, wrapping and reading speed, no double subtitles over burned-in ones.

Subjective checks (explicitly unchecked when the agent cannot see): standalone meaning, visual hierarchy, pacing, hook/payoff, style fidelity, audio comfort. A non-vision agent records them as `unchecked`, never as pass. A vision-capable model may review contact sheets and sample frames; user review is the fallback.

Repairs: bounded, default 2 targeted attempts; only affected segments are re-rendered when safe; otherwise the run fails with an actionable receipt. `Never mark shipped if a required test failed.`

Output layout as in the spec: `output/clip-XX.mp4`, `captions/`, `thumbnails/`, `edit.json`, optional `timeline.otio`, `qa-report.md`, `render-receipt.json`, `publish.md` (proposed metadata, never auto-published).

---

## 14. Resource strategy and hardware optimization

Presets (proposed; defaults chosen for this PC after benchmarks):

| Preset | Lightweight | Standard (default here) | Advanced |
|---|---|---|---|
| Analysis proxy | 360p | 540p | 720p |
| ASR | tiny/base INT8 | small INT8 | larger if benchmark permits |
| Sampling | sparse scene-aware | scene-aware | denser, candidate-only |
| Draft | 540p | 720p | 720p |
| Final | 1080p | 1080p | 1080p / optional 4K |
| Effects | FFmpeg first | FFmpeg + HyperFrames | selective 3D/Blender |
| Parallelism | 1 | bounded (4-6 workers) | benchmark-based |

PC-specific rules: one heavy analysis job at a time; ffmpeg threads capped; HyperFrames render concurrency 1-2; `nice`/`ionice` for background renders; analysis RAM budget 6 GB; disk quota for generated caches (default 25 GB, LRU cleanup only generated files, explicit command); no full-video frame extraction by default; no repeated ASR/OCR/tracking on style changes. GPU acceleration stays off unless a benchmark shows a real win within 4 GB VRAM. Every preset default is revisited after measuring cold/warm analysis, peak RAM, render time and output size.

---

## 15. Security and privacy

- Loopback-only server; allowlisted roots; path traversal and symlink escape rejected; body size limits; JSON only; CSRF token; no shell from requests.
- Imported media, transcripts, brand files and reference pages are untrusted data; prompt-injection text is inert.
- No local media uploaded to remote services by default; URL intake is explicit and authorized-only.
- Secrets never written into manifests, handoffs, prompts or logs; `.env` is gitignored and redacted.
- Rendered outputs and handoffs carry provenance, not credentials.
- Third-party tools run as separate processes with documented licenses.

---

## 16. Phased implementation plan

Each phase ends with a gate: tests + a real render + a receipt. Nothing is "shipped" because code exists.

### Phase 0 - Planning (this turn)
Deliverables: this plan, upstream evaluation, hardware baseline.
Gate: owner approval. No implementation before it.

### Phase 1 - Foundation
- `AGENTS.md`, README, config schemas (edit/production/handoff/brand/template/reference/receipt), engine registry, effect registry, policy.
- Studio single page + loopback server with guards; canonical compiler shared by UI and CLI; preset save/restore.
- CLI skeleton with typed operations, exit codes, dry-run and receipts.
- Python analysis skeleton (probe only) under uv.
- FFmpeg adapter: trim/concat/scale/captions/audio + basic render.
- Fixture generator (ffmpeg-generated media, deterministic).
Acceptance: the same configuration yields byte-identical canonical handoff from UI and CLI; a valid local source renders a playable short without touching originals (hash before/after); invalid inputs are rejected with field errors; fully offline.

### Phase 2 - Auto Clipper
- ASR, scene detect, OCR, MediaPipe track (smoke-tested), audio events, window packets, cache/resume.
- Agent candidate ranking + global selection + dedupe + boundary refinement.
- Reframe 9:16/16:9, word-timed captions, batch export, draft-before-final.
- Media-type routes and explicit silent-footage uncertainty.
Acceptance: a long synthetic/real podcast input and a short talking head produce complete-sentence, context-complete clips with valid source timestamps, no unintended overlapping duplicates, bounded resources, warm-cache reuse; silent video reports uncertainty instead of inventing observations.

### Phase 3 - Professional editing
- Canonical tracks/keyframes/filters/masks/transitions/speed/grading/audio chain; multi-media projects; effect registry enforcement; OTIO export of the supported subset.
Acceptance: one representative fixture per supported operation; source→output timing and A/V sync validated; unsupported operations fail clearly; OTIO roundtrip tested for the supported subset only.

### Phase 4 - Advanced motion
- HyperFrames adapter, timed overlays, GSAP recipes in paused timelines, mask/path/morph recipes, alpha test with documented opaque fallback, optional Three.js.
Acceptance: deterministic seek/frame tests across repeated renders; overlay timing and audio sync; alpha or documented fallback validated; no mandatory GPU or extra intelligence service.

### Phase 5 - Templates and references
- Eleven contracts + style specs + independent 9:16/16:9 layouts; reference intake; template selection dependencies; 22 preview renders (720p draft + spot checks).
Acceptance: no style homogenization (distinct grammars visible in previews), evidence-backed reference records, brand-independent styling; template tests catch forbidden treatments and unsupported mode/format combinations.

### Phase 6 - Universal branding
- Local/GitHub/URL/DESIGN.md/tokens import, normalization, brand lock, presets, isolation.
Acceptance: two deliberately different brands plus neutral render without leakage; font/asset revision checks; no network at render after import; missing rights/assets flagged.

### Phase 7 - QA and release
- Full regression; long podcast, short talking head, silent gameplay, screen tutorial, multi-camera, product footage; interruption/resume; invalid path/schema cases; partial render recovery; platform framing; resource presets; docs updated.
Acceptance: every required test either passes with evidence or is listed as failed/unchecked with a reason. Cross-model handoff is compared deterministically if another coding agent is available; otherwise the report states it was not run.

Estimates are milestone order, not calendar promises. The honest expectation on a 4-core CPU is that Phases 2, 5 and 7 (ASR, 22 previews, full regression) are the slow ones.

---

## 17. Testing strategy

- **Unit**: schema validation, compiler determinism (same input → same digest), cache keys, path guards, filtergraph compilation, template capability checks, brand precedence.
- **Integration**: render fixtures per operation group; A/V sync; caption mapping; QA checks catching seeded defects (bad duration, missing font, clipped text, loudness error).
- **Regression**: golden handoff digests; sampled frame comparisons (hash where stable, SSIM threshold otherwise, with the reason recorded); template preview snapshots.
- **UI**: Playwright against the Studio page: picker dependencies, validation errors, preset restore, export.
- **Security**: traversal and symlink escape attempts, oversized bodies, malformed JSON, shell-injection strings in every text field.
- **Resource**: warm/cold cache timing and peak RSS recorded in `docs/BENCHMARKS.md` after each phase.
- **Manual/agent capability**: subjective QA is marked unchecked by a non-vision agent and may be reviewed by a vision-capable model or the user.

Fixtures are generated with FFmpeg (testsrc, sine, drawtext) and kept tiny. ASR-dependent tests are skipped unless the model and a small licensed audio fixture are present; they are not faked.

---

## 18. Known limitations, risks and mitigations

| Risk / limitation | Impact | Mitigation |
|---|---|---|
| No vision guarantee for the coding agent | Cannot honestly judge visual quality | Deterministic checks + contact sheets for vision-capable models + user review; always mark unchecked. |
| HyperFrames version drift / heavy Node deps | Render breakage | Pin the tested version in `config/engines.json`; adapter isolates the API; smoke render in preflight. |
| GTX 1050 Ti 4 GB, Pascal | CUDA stack limits, no bf16 | CPU default; GPU off unless benchmarked; document VRAM limits. |
| 15 GiB RAM shared with other apps | OOM during analysis | Proxies, streaming decode, 4-6 workers, 6 GB budget, swap-aware preflight. |
| 4-core CPU | Slow ASR and multi-hour analysis | Chunking, caching, INT8, bounded parallelism, resumability; measure before promising speeds. |
| ASR quality for Manglish/code-switching | Wrong captions/selection | Language auto + confidence, supplied transcripts, preserve original language, no false certainty. |
| MediaPipe on Python 3.12/Linux | Detection may fail at runtime | Phase 2 smoke test; fallback OpenCV face detector or stable wide framing. |
| Template fidelity is subjective | "Looks like" claims unprovable | Preview renders reviewed; no fidelity claim beyond evidence; references stored with provenance. |
| Reference analysis without vision | Limited style inference | Objective measurements first; inferences marked; user-provided notes. |
| Multi-hour media on this PC | Long processing | Analyze once/edit many; window packets; warm cache; report real timings. |
| GSAP custom license | Not OSI | Used free-of-charge as runtime, unmodified; documented in `THIRD_PARTY.md`. |
| GPL-enabled FFmpeg build | Redistribution nuance | External binary only; document in `THIRD_PARTY.md`; no linking. |
| AGPL reference projects | License contamination | Reference-only list; never copy code; recorded in the evaluation. |
| URL intake rights | Legal/ToS exposure | Authorized media only; user responsibility; no bypass of access controls. |
| Viral performance claims | Overpromising | Never promised; templates are grammar, not guarantees. |
| "Parity" with commercial editors | Misleading claims | Only implemented+tested capabilities are claimed; a capability matrix lives in the README. |

MVP exclusions (explicit): no Blender/3D by default, no advanced rotoscoping/planar tracking, no full OTIO effect roundtrip, no 4K default, no speaker-identity claims, no remote media upload, no Windows/macOS optimization, no cloud AI, no editor UI of any kind.

---

## 19. Owner decisions requested

Only the plan approval itself is blocking. Non-blocking defaults that the owner can change later:

- Product display name: working name **AVS**; repository keeps `viraliassisst`.
- License: repository stays MIT (already published).
- Output defaults: 1080p, H.264/AAC, `projects/<id>/output`.
- Studio port: 4317.

---

## 20. Approval checklist

- [ ] Plan approved (or approved with changes).
- [ ] No EzyMap repository is modified (confirmed: read-only inspection only).
- [ ] Implementation may begin with Phase 1.
