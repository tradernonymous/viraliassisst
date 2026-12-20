# Third-party software

AVS itself is MIT. It uses the following external software; their licenses apply to them, not to AVS.

## Runtime (external binaries, invoked as processes)

| Software | License | Use |
|---|---|---|
| FFmpeg / FFprobe | LGPL-2.1-or-later; the Ubuntu build on this machine is GPL-enabled | Media decode, filters, captions, encoding. Invoked as a binary; not linked or redistributed. |
| Tesseract OCR | Apache-2.0 | Text and region extraction. OCR is not visual understanding. |
| Chromaprint (fpcalc) | LGPL-2.1 | Local audio fingerprinting for music-identity evidence (system binary, libchromaprint-tools). |
| yt-dlp | Unlicense | Authorized reference/media URL intake only. |
| HyperFrames CLI | Apache-2.0 | Timed HTML/GSAP overlay rendering. Pinned via `config/engines.json`. |
| Google Chrome / Chromium | Proprietary/BSD-style components | Headless rendering used by HyperFrames. |
| Git | GPL-2.0 | Brand repository import. |

## JavaScript packages

| Package | License | Use |
|---|---|---|
| Ajv | MIT | JSON Schema validation |
| GSAP (loaded inside HyperFrames compositions) | GSAP standard license - free for all users, maintained by Webflow | Animation runtime; never modified or re-licensed |

## Python packages (analysis/.venv, uv-managed)

| Package | License | Use |
|---|---|---|
| faster-whisper | MIT | Word-timed ASR |
| CTranslate2 | MIT | Whisper inference backend |
| PySceneDetect | BSD-3-Clause | Shot detection |
| OpenCV | Apache-2.0 | Frame sampling, boxes, OCR pre-processing |
| NumPy | BSD-3-Clause | Numerics |
| RapidOCR (rapidocr-onnxruntime) | Apache-2.0 | Preferred sampled OCR (ONNX, CPU); Tesseract remains fallback. Benchmarked 2026-12-11. |
| librosa | ISC | Preferred onset/tempo analysis for the beats worker; spectral-flux fallback retained. Benchmarked 2026-12-11. |
| PyAV (transitive) | BSD-3-Clause | Media bindings (only used by faster-whisper; AVS decodes via FFmpeg) |

Optional: MediaPipe (Apache-2.0) for tracking experiments, Playwright (Apache-2.0) for Studio tests.

## Vendored skills

| Project | License | Use |
|---|---|---|
| reelbench-skills (video-shots, video-sync, video-scrub) | Apache-2.0 | Vendored unmodified in `skills/vendor/reelbench-skills/` with the upstream LICENSE. Zero npm dependencies; run with `node` + `ffmpeg`/`ffprobe` (video-sync also needs a headless Chrome).

## Projects studied, not distributed

See `docs/UPSTREAM-EVALUATION.md`. Notably OpenMontage is AGPL-3.0: it is an architectural reference only and no code from it was copied into this MIT repository. EzyMap Video System was read as inspiration only; it is not modified and its branding is not used.
