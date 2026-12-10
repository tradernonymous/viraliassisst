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
