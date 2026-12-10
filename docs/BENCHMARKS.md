# Benchmarks

Measured on this PC, 2026-12-10. Numbers are single runs, not statistically repeated; treat them as order-of-magnitude evidence.

## Machine

| | |
|---|---|
| CPU | Intel i3-10100F, 4 cores / 8 threads, 3.6 GHz |
| RAM | 15.5 GiB (shared with other applications; ~4-6 GiB available during work) |
| GPU | NVIDIA GTX 1050 Ti, 4 GB VRAM, driver 580 - **not used** (CPU path only) |
| Disk | HDD `/mnt/hdd` (555 GiB free), SSD root |
| OS | Linux Mint 22.3, kernel 7.0.0-44 |
| Tools | FFmpeg 6.1.1 · Node 22.24.0 · Python 3.13.16 (uv venv) · HyperFrames 0.10.29 |

## FFmpeg renders

Fixture: 6 s 640x360 testsrc2 + sine audio, two trimmed clips, captions, EQ + fade, audio compress + loudnorm.

| Render | Output | Frames | Time |
|---|---|---|---|
| Draft | 406x720 H.264/AAC | 120 | **1.3 s** |
| Final | 1080x1920 H.264/AAC | 120 | **3.4 s** |

Extrapolation is not a measurement: long-form renders will be dominated by decode and scale. Measure before promising.

## HyperFrames template previews

Compositions: `templates/AV-XX/layouts/{9x16,16x9}.html` scaled 0.5 (540x960 / 960x540), 3 s, 30 fps, headless Chrome + FFmpeg.

| Case | Time |
|---|---|
| First render ever (npx download + Chrome cold start) | 69.7 s |
| Subsequent 3 s previews (warm) | 7.7-9.2 s each |

All 22 previews rendered. Output files are ~150 KB each.

## ASR (faster-whisper tiny, CPU INT8, 6 threads)

| Input | Time | Peak RSS |
|---|---|---|
| 5.8 s speech (flite-generated) | 13.4 s wall including model load | ~300 MB |

Model load dominates for short inputs. A multi-hour benchmark is **not yet measured**.

## Analysis stages (6 s 640x360 fixture)

Scene detection, audio events and Haar tracking each complete in well under a second on this fixture; they are included in the integration flow. Long-media analysis remains unmeasured.

## Not measured

- Multi-hour podcast ASR and windowing.
- 4K rendering.
- GPU-accelerated paths (deliberately off).
- Memory ceilings under concurrent renders.
- HyperFrames alpha compositing on this platform.

## AVS upgrade renders (measured 2026-12-10)

Same machine as above. Single runs from the upgrade test suite; timings include validation, draft render, final render and QA where noted.

| Case | Output | Frames | Wall time |
|---|---|---|---|
| AV-12/AV-13 acceptance (4 combos: 9:16 + 16:9, draft + final + QA each) | 180x320 / 320x180 | 4 × 60 | **4.1 s total** (~1.0 s per combo) |
| AV-12 9:16 representative multi-clip output (5 hard cuts, draft + final + QA) | 180x320 | 600 (20 s) | **4.8 s total** |
| Full `npm test` (52 unit + integration tests, includes the renders above) | - | - | **~6 s** |
| Beat worker (4 s click track, spectral flux) | - | - | **< 1 s** |

Previews for AV-12/AV-13 (`node scripts/render-previews.mjs --templates AV-12,AV-13 --force`) render 4 s at 540x960 / 960x540 in a few seconds each via headless Chrome.

Not measured: peak RSS per render, concurrent renders, 20 s+ outputs at 1080p with heavy effect stacks.

## V3 master-handoff renders (measured 2026-12-11)

Same machine (8 threads, 15.5 GiB RAM, GTX 1050 Ti unused by CPU path). Draft
renders are downscaled (406x720 / 1280x720); finals are delivery size.

| Case | Output | Frames | Wall time |
|---|---|---|---|
| AV-12 before-after-proof FINAL 9:16 (2 clips from 4K HEVC, 4 HyperFrames alpha overlays, loudnorm) | 1080x1920 | 225 (7.5 s) | **56.8 s** (0.13x realtime), parent RSS 1.93 GiB |
| AV-12 rapid-contrast draft 9:16 (26 clips, 20x 0.33s montage cuts, 2 overlays) | draft | 354 (11.8 s) | ~60-90 s incl. overlay renders |
| Six recipe previews x 2 aspects (12 draft renders, user 4K footage) | draft | 81.5 s content per aspect set | completed sequentially, no OOM with thread caps |
| 26 template-format smokes (AV-01..13 x 9:16/16:9, 2x1s clips, draft) | draft | 26 x 60 | all rendered; ~5-10 s each |
| `npm test` after V3 (72 tests incl. render-level engine proofs) | - | - | ~15 s |
| Analysis import smoke (`uv run python` all workers) | - | - | OK |

Notes: wall time is dominated by 4K HEVC decode + headless-Chrome overlay
renders, not the filtergraph. The V3 thread caps (2/input, 1 filter) keep
peak memory bounded on this 15.5 GiB box; a 14-clip 4K edit OOM-killed it
before the caps. Long-source (5 min/multi-hour) analysis benchmarks were
not run in V3; cache reuse is by content hash so ASR is computed once.
