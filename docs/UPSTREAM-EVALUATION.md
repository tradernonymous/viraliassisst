# Upstream evaluation

Checked 2026-12-10 against GitHub (stars/activity/license as returned by the GitHub API at that time), PyPI, npm and the projects' own pages. Star counts are context, not an endorsement. Licenses were read from the repository metadata; every license is re-verified at lock time.

Verdicts:

- **adopt** - a real dependency of this project.
- **adopt (external)** - installed on the machine and invoked as a separate process; never vendored.
- **reference** - read for architecture and patterns; no code copied.
- **optional** - only installed when a template or user asks for it.
- **reject** - not used.

## Rendering and motion

| Project | License | Activity | Verdict | Notes |
|---|---|---|---|---|
| [HyperFrames](https://github.com/heygen-com/hyperframes) | Apache-2.0 | 98.0k stars, pushed 2026-12-09 | **adopt** | HTML/CSS/JS/GSAP/media → deterministic MP4 via headless Chrome + FFmpeg. npm `hyperframes@0.10.29` is latest; engines `node >=22.19.0` (this PC: Node 22.24.0). Requires FFmpeg and a Chrome binary (both present here). Pin the tested version in `config/engines.json`. |
| [FFmpeg](https://ffmpeg.org/) | LGPL-2.1+ (this Ubuntu build is GPL-enabled) | system 6.1.1 | **adopt (external)** | Footage, audio, filters, encoding, libass subtitles. Invoked as a binary only; we do not redistribute it. Document the GPL-build caveat. |
| [GSAP](https://github.com/greensock/GSAP) | Custom "free for everyone" license (not OSI) | 32.1k stars | **adopt (external runtime)** | Free for all users as of 2026 (verified on gsap.com/pricing). Used inside HyperFrames paused timelines; never modified or re-licensed. |
| [Three.js](https://github.com/mrdoob/three.js) | MIT | 120.8k stars, active | **optional** | Selective 3D inside HyperFrames compositions. |
| [Blender](https://www.blender.org/) | GPL-3.0 | - | **optional (external)** | Offline pre-renders only; must never become a required path. |
| [Manim](https://github.com/ManimCommunity/manim) | MIT | 43.8k stars | **optional (external)** | Diagram/explainer clips, pre-rendered and imported. |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | MIT | 20.9k stars | **optional (external)** | Alternative diagram engine. |
| [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | Apache-2.0 | 26.1k stars, active | **reference** | Shot-card and motion-recipe vocabulary. It is Remotion-based; we render with HyperFrames, so no code reuse. |
| [OpenMotion](https://github.com/nexu-io/openmotion) | Apache-2.0 | 19.4k stars, active | **optional later** | Reference-video → motion-graph reconstruction. Out of MVP scope. |
| [reelbench-skills](https://github.com/eternityspring/reelbench-skills) | Apache-2.0 | active, pushed 2026-11-09 | **adopt (vendored skills)** | Three zero-dependency video skills (node + ffmpeg). Vendored unmodified with their LICENSE in `skills/vendor/reelbench-skills/`: `video-shots` (shot breakdown + 15 deterministic gates), `video-sync` (shot-data panel composited beside footage; portrait sources go side by side), `video-scrub` (metadata strip with byte-level verification). Registered for AV-02; their selftests (449 / 122 / 117 assertions) run offline. |

## Transcription, detection and media analysis

| Project | License | Activity | Verdict | Notes |
|---|---|---|---|---|
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | MIT | 27.4k stars, pushed 2026-11-25 | **adopt** | Primary ASR. Resolves on Python 3.12 to `faster-whisper 1.2.1` + `ctranslate2 4.9.2` (verified with `uv pip compile`). CPU INT8 default; GPU optional and unbenchmarked on this PC. |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | MIT | 56.1k stars, active | **reference / benchmark alternative** | Kept as the fallback backend if faster-whisper underperforms on this CPU. |
| [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | BSD-3-Clause | 5.8k stars, active | **adopt** | Shot-boundary detection. Resolves to `scenedetect 0.7.4` on Python 3.12. |
| [OpenCV](https://github.com/opencv/opencv) | Apache-2.0 | 91.9k stars, active | **adopt** | Frame sampling, boxes, contact sheets. `opencv-python-headless 5.1.0.95` resolves on Python 3.12. |
| [MediaPipe](https://github.com/google-ai-edge/mediapipe) | Apache-2.0 | 38.1k stars, active | **adopt (candidate)** | Face/pose/hand detection for reframing. `mediapipe 1.3.0` resolves on Python 3.12 (`onnxruntime 1.32.0`); runtime must be smoke-tested in Phase 2 before it is trusted. |
| [Tesseract](https://github.com/tesseract-ocr/tesseract) | Apache-2.0 | 77.8k stars, active | **adopt (external)** | OCR for screen text, burned-in subtitles and game HUDs. Installed on this PC; called as a CLI (no wrapper dependency). OCR is not visual understanding. |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Unlicense | 214k stars, active | **adopt (external)** | Authorized reference/media URL intake only. Installed here (2026.08.19). The user is responsible for the right to download. |
| [libass](https://github.com/libass/libass) | ISC | 1.2k stars, active | **adopt (via FFmpeg)** | ASS/SRT subtitle rendering; enabled in this FFmpeg build. |
| [auto-editor](https://github.com/WyattBlue/auto-editor) | Unlicense | 6.4k stars, active | **reference** | Silence/activity cutting semantics. Its core is simple enough to reimplement on FFmpeg; no Nim dependency. |
| [ClipsAI](https://github.com/ClipsAI/clipsai) | MIT | 816 stars, last push 2024-01-17 | **reference** | Segmentation/cropping architecture only; stale, and its model assumptions are not ours. |
| [autoclip](https://github.com/artbyjazi/autoclip) | MIT | 650 stars, pushed 2026-08-01 | **reference** | Local-first clipper shape (Whisper + speaker-tracked 9:16). |
| [ShortsFlow](https://github.com/ghost1412/shortsflow) | MIT | 27 stars, active | **reference** | Local ASR + speaker crop + transcript editing. |
| [ClippyMe](https://github.com/fralapo/clippyme) | MIT | 83 stars | **reference** | Silence removal, caption styling, framing. Inspect for external-intelligence dependencies; none are adopted. |
| [OpenClipper](https://github.com/GrepCut/OpenClipper) | MIT | 78 stars, TypeScript, active | **reference** | Local-first desktop clipping UX and transcript indexing. |
| [FluxClip](https://github.com/shahid2866/fluxclip) | MIT | 3 stars | **reference** | Small, young; no dependency. |
| [Clipyyy](https://github.com/T3-Venture-Labs-Limited/clipyyy) | MIT | 5 stars | **reference** | Small, young; no dependency. |

## Editing, interchange and agent operations

| Project | License | Activity | Verdict | Notes |
|---|---|---|---|---|
| [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) | Apache-2.0 | 2.2k stars, active | **adopt** | Optional OTIO export for the supported edit subset. Never the renderer. |
| [MLT](https://github.com/mltframework/mlt) | LGPL-2.1 | 1.9k stars, active | **reference** | Timeline/service model semantics only. |
| [Kdenlive](https://invent.kde.org/multimedia/kdenlive) | GPL-3.0 (documented) | - | **reference** | Study project/timeline semantics; no UI is shipped here. |
| [Kinocut](https://github.com/KyaniteLabs/kinocut) | Apache-2.0 | 305 stars, active | **reference** | Guarded CLI/MCP operations, receipts and dry-run patterns. |
| [Cutscene](https://github.com/BryceOB13/cutscene) | MIT | 5 stars | **reference** | Structured agent edit-decision format. |
| [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | **AGPL-3.0** | 86.6k stars, active | **reference only** | Copyleft: no code may be copied into this MIT project. Idea-level study only. |

## Studio, handoff, branding, QA

| Project | License | Activity | Verdict | Notes |
|---|---|---|---|---|
| [Ajv](https://github.com/ajv-validator/ajv) | MIT | 14.9k stars | **adopt** | JSON Schema 2020-12 validation in Node and the Studio server. |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0 | 102.2k stars, active | **adopt (dev)** | Studio UI tests only; browsers already cached on this PC. |
| [DESIGN.md](https://github.com/google-labs-code/design.md) | Apache-2.0 | 29.8k stars, active | **adopt (format support)** | One accepted brand input format; we still normalize into our own token model. |
| [DTCG design tokens](https://github.com/design-tokens/community-group) | NOASSERTION (spec repo) | 2.2k stars | **reference** | Implement the format ourselves; do not redistribute the spec repo. |
| [Style Dictionary](https://github.com/style-dictionary/style-dictionary) | Apache-2.0 | 4.9k stars | **optional** | Token conversion helper, if the built-in normalizer needs it. |
| [GitHub Spec Kit](https://github.com/github/spec-kit) | MIT | 154.8k stars | **reference** | Spec-driven workflow shape. |
| [Microsoft PromptKit](https://github.com/microsoft/PromptKit) | MIT | 119 stars | **reference** | Modular prompt composition ideas. |
| [Promptfoo](https://github.com/promptfoo/promptfoo) | MIT | 28.2k stars | **optional** | Deterministic assertions on saved handoffs; no extra model calls required. |

## Not verifiable from this environment

- Reddit community threads (r/podcasting, r/VideoEditing, r/editors): Reddit returned HTTP 403 to this environment, and the `opencli` reader is not installed here. No claims are made from unverified threads; this research is deferred to implementation-time on a machine with Reddit access, and any thread used must be recorded with link, date and observation.
- TikTok Creative Center and TikTok Creative Codes: not fetched during planning. The reference corpus must record real examples and observed craft separately from performance claims.
- Commercial products (OpusClip, CapCut, Premiere, After Effects): product/workflow benchmarks only, never dependencies. No parity claim is made.

## AVS upgrade verification (P0, checked from this environment)

Links below were fetched during the upgrade work; license and status are recorded as observed on that date.

| Project | URL | Observed license | Observed status | Verdict |
|---|---|---|---|---|
| Concat | https://github.com/jub0t/Concat | AGPL-3.0-or-later | active | **probe-only**: availability check in `engines/adapters/concat.mjs`; never vendored, never linked, no client shipped. Rendering always falls back to FFmpeg. |
| Video Shotcraft | https://github.com/Vincentwei1021/video-shotcraft | Apache-2.0 (recipe docs); Remotion runtime has its own license terms | active | **probe-only**: recipe discovery in `engines/adapters/shotcraft.mjs`. Port only compatible recipes with attribution; review Remotion licensing before any rendering. |
| CapCut resource hub | https://www.capcut.com/resource/ | proprietary product docs | reference only | Product/workflow reference. No dependency, no parity claim. |
| Premiere Pro user guide | https://helpx.adobe.com/premiere-pro/user-guide.html | proprietary product docs | reference only | Terminology reference for J/L cuts, track targeting. No dependency. |
| HyperFrames | https://github.com/heygen-com/hyperframes | see repo | in use | Adopted as the overlay/motion engine (`engines/hyperframes/`). |

Capability reporting: `handoff/capabilities.json` is generated by `probeCapabilities()` in `studio/compiler.mjs` and marks every route `supported` / `optional` / `planned` with a reason. Probes never spawn a shell (PATH scanned with `fs.accessSync`) and never make a network call.

## V3 adoption decisions (2026-12-11, per master handoff §18)

Re-evaluated against this Linux PC (Node 22.24, FFmpeg on PATH, 15.5 GiB RAM,
GTX 1050 Ti). Nothing below was installed globally in V3; install ≠ supported,
supported ≠ tested.

| Candidate | Decision | Local status |
|---|---|---|
| FFmpeg native (canonical executor) | keep as the required free baseline | proven: all V3 renders/QA ran on it |
| kajisho5 ffmpeg-skill / video-editing-skill patterns | adopt contracts (typed ops, deletion ledger, validation) | patterns adopted in runbook/skills; no extra runtime installed |
| Concat MCP (`concat --mcp`, AGPL-3.0) | optional external executor, probe-gated | **probe-only still**: availability check exists; no binary verified on this PC in V3, no vendoring |
| Video Shotcraft (Apache-2.0 recipes, Remotion runtime separate) | optional product-shot route | **probe-only still**: discovery in adapter; Remotion license/runtime unverified locally |
| rea-video methodology | adopt VIDEO.md discipline (measured/looked-at/inferred) | adopted in avs-reference-forensics |
| RapidOCR / Chromaprint / librosa / YuNet-MediaPipe | benchmark candidates for OCR/fingerprint/beat/tracking | not installed in V3; existing Tesseract/faster-whisper/spectral-flux/YuNet-mediapipe-1.3.0 pins unchanged; no paid lookup |
| HyperFrames reverse/style skills | methodology only; no hosted/paid routes | local alpha overlay adapter proven (sam-remember + V3 previews) |
| video-talkcraft | reference only (commercial permission required upstream) | grammar reimplemented natively for AV-12/13; not installed |

Free route stays mandatory: every shipped operation works without paid
accounts, cloud analysis or a second editor UI.
