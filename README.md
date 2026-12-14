# viraliassisst · AVS

**AVS (Agentic Video Studio)** - a local-first, agent-operated video editing system. You add media, pick options in a single-page Studio, export a handoff, and your coding agent does the editing: automatic shorts extraction, footage editing, motion graphics, QA. No timeline editor, no cloud AI, no mandatory paid service.

The repo is `tradernonymous/viraliassisst`; AVS is a working product name that the owner can change.

```
add media → pick options → export handoff → coding agent → edit + render → QA → finished files
```

## Quick start

Requirements: Linux, Node ≥ 22.19, FFmpeg ≥ 6.1 (with ffprobe), Python 3.12+ with [uv](https://docs.astral.sh/uv/), and a Chrome binary for HyperFrames.

```bash
npm install                      # Ajv
cd analysis && uv sync && cd ..   # ASR / scenes / OCR / tracking workers
node scripts/avs.mjs preflight
node scripts/avs.mjs studio       # open the single-page configurator
```

CLI-first example:

```bash
node scripts/avs.mjs init my-project
node scripts/avs.mjs ingest my-project ~/Videos/talk.mp4
node scripts/avs.mjs analyze my-project
node scripts/avs.mjs handoff my-project     # after saving a preset in Studio
node scripts/avs.mjs validate my-project     # after the agent writes edit.json
node scripts/avs.mjs render my-project --draft
node scripts/avs.mjs render my-project
node scripts/avs.mjs qa my-project
node scripts/avs.mjs package my-project
```

`avs --help` lists everything. Every operation has a typed schema, exit codes (0 ok · 1 failure · 2 usage · 3 validation · 4 missing dependency · 5 render · 6 QA), and structured receipts under `projects/<id>/logs/`.

## What works today

| Area | Status |
|---|---|
| Single-page Studio: grouped pickers, conditional fields, validation, preset save/restore, prompt copy, handoff export | shipped |
| Canonical handoff compiler shared by Studio and CLI (requested/resolved/auto/reasons/digest) | shipped |
| `edit.json` v1 canonical edit spec + JSON Schema + Ajv validation + effect registry | shipped |
| FFmpeg renderer: multi-clip tracks, transitions, transforms, keyframed zoom/pan, color, captions (ASS), audio chain, ducking, speed | shipped |
| HyperFrames overlay adapter (HTML/GSAP → clip → composite) | shipped, preview-tested |
| Analysis: faster-whisper ASR, PySceneDetect shots, Tesseract OCR, OpenCV face boxes, audio events, overlapping window packets, content-addressed cache | shipped |
| 14 template contracts (AV-01…AV-14; AV-12 @ezekiel_fx and AV-13 @munahrashid sample-studied with 3 measured recipes each; AV-14 @planfomo payoff-counter sample-studied, three-input call: reference video + audio + assets path), style specs, independent 9:16 + 16:9 layouts, preview renders | shipped |
| Universal brand resolver: neutral, saved, local, DESIGN.md, tokens, GitHub, website | shipped |
| Reference video analyzer with provenance and measured-vs-inferred separation | shipped |
| QA gate + delivery package: captions SRT/ASS, thumbnails, OTIO subset, publish.md, receipt | shipped |

### Not yet

- The CLI does not pick clips by itself: semantic selection is the coding agent's job by design. Analysis, scoring evidence and rendering are provided.
- Keyframes are implemented for zoom/pan (`transform.scale/x/y`); arbitrary rotate/opacity keyframes are schema-only.
- No advanced rotoscoping, planar tracking, camera reconstruction or mandatory 3D.
- Tracking uses OpenCV Haar boxes (anonymous, low precision); MediaPipe is optional and unproven here. No speaker diarization.
- OTIO export covers clips and gaps only (no effects).
- No Windows/macOS tuning. No cross-model handoff test recorded yet.
- Subjective QA (pacing, style fidelity, hook) is always `unchecked` from a non-vision agent and needs a human or vision-capable reviewer.
- No claim of parity with CapCut, Premiere or After Effects - only what is in the table above is claimed.
- External routes (Concat, Video Shotcraft) are probe-only adapters with structured fallbacks; no external client ships, and AGPL code is never vendored.

## Templates

| ID | Style | Modes |
|---|---|---|
| AV-01 | High-Retention Talking Head | A/B/C |
| AV-02 | Premium Podcast | A/B/C |
| AV-03 | Premium Motion Explainer | A/B/C |
| AV-04 | High-Energy Entertainment | A/B/C |
| AV-05 | Gameplay & Event Highlights | A/B/C |
| AV-06 | Cinematic Lifestyle | A/B/C |
| AV-07 | Viral UGC & Direct Response | A/B/C |
| AV-08 | Premium Product Cinematic | B/C |
| AV-09 | Product & UI Demonstration | A/B/C |
| AV-10 | Documentary Storytelling | A/B/C |
| AV-11 | Minimalist Conceptual | B/C |
| AV-12 | Cinematic Discipline / Perseverance — Ezekiel FX (sample-studied; recipes: rapid-contrast, lyric-perseverance, before-after-proof) | A/B/C |
| AV-13 | Cinematic Lifestyle / Reaction / Event Documentary — Munah Rashid (sample-studied; recipes: setup-reaction-proof, lifestyle-montage, event-mini-documentary) | A/B/C |

Every template has `template.json`, `contract.json`, `style-spec.md`, `layouts/9x16.html`, `layouts/16x9.html`, `qa.json` and rendered previews. They are editing grammars, not copied creators' work.

## Repo layout

`studio/` single page + server + compiler · `config/` schemas and registries · `instructions/` production rules · `skills/` agent operations · `analysis/` Python workers · `engines/` FFmpeg, HyperFrames and adapters (brand, OTIO, Concat/Shotcraft probes) · `templates/` AV-01…13 · `brands/` brand bundles · `references/` reference docs · `scripts/` CLI · `tests/` · `projects/` (gitignored working data).

## Docs

- [Development plan](docs/DEVELOPMENT-PLAN.md) · [Upstream evaluation](docs/UPSTREAM-EVALUATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Benchmarks](docs/BENCHMARKS.md) · [Decision record](docs/DECISION-RECORD.md)
- Agent entrypoint: [AGENTS.md](AGENTS.md)

## License

MIT (see [LICENSE](LICENSE)). Third-party tools and their licenses: [THIRD_PARTY.md](THIRD_PARTY.md).
