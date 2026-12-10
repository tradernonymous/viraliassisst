# AVS V3 Upgrade Tracker

Traceability for `ViralAssist-V3-FULL-MASTER-AGENT-HANDOFF.md` (2026-12-11).
Master handoff supersedes earlier plans. Status key: **shipped** = implemented
+ tested/rendered this session; **partial** = implemented with named gaps;
**pending-user** = needs user approval/input; **not-claimed** = explicitly
unverified. No row is marked shipped from documentation alone.

## Requirement traceability (§16)

| Requirement | Status | Evidence |
|---|---|---|
| Generic editor in `viraliassisst` only, no EzyMap writes | shipped | all changes in this repo; brand isolation tests (demo-alpha/beta + brand-memory unit tests) |
| CapCut/Premiere-like editing, Concat or equivalent | shipped (Concat path smoke-proven) | native trims/speed curves (incl. piecewise `speedCurve`), keyframed scale/x/y/**rotate/opacity**, transitions, J/L dedicated-input audio — render-proven in `tests/unit/engine-v3.test.mjs`. **Concat 0.2.13 verified on this PC 2026-12-11**: `concat --smoke` pass, MCP headless `initialize` + `tools/list` (50 tools), and a full loop project_create → media_import → clip_add → project_save → export_start → export_wait → done (320x180, 8.0s, ffprobe-verified, isolated project at `/home/jack/concat-smoke/`). AVS keeps `edit.json` canonical; Concat is an external executor option (AGPL, never vendored) |
| Shotcraft product route AV-08/09, hybrid AV-03/10/11 | partial | director specs + `avs-product-motion` skill define the route into canonical `edit.json`; Shotcraft checkout verified present (`~/.claude/skills/video-shotcraft`, Apache-2.0 LICENSE, `references/` recipes; AVS probe reports available) and **Remotion render proven 2026-12-11**: `npx remotion still` in its `template/` rendered real Ink Press content (frames 0 and 120 inspected). AVS does not vendor it; recipes map into canonical `edit.json` per project. A full AV-08 production through Shotcraft remains untested |
| Maximize relevant design-system elements | shipped (policy+specs) | per-template director blocks require shot-motivated assets; anti-slop skill rejects blanket overlays |
| Reference follows text/visual style exactly | shipped (mechanism) | precedence fix (DR-8); `text-style` schema; AV-12/13 measured text geometry in recipes; reference typography invariance is a tested policy (brand-memory `referenceTextPolicy` const) |
| Same brand remembers LUT/assets/outro across sessions | shipped | `studio/brand-memory.mjs` + schema + CLI (`avs brand memory show/save/propose`); tests: persistence, isolation, project-only override, LUT mismatch→fallback, source-changed. **Approved 2026-12-11 by user** for sambanggold (local store `projects/sam-remember/brands/sambanggold/memory/`, revision 2, status locked; grade fallback eq 1.08/0.90, outro enabled 36f @30fps, assetId still null — outro asset creation pending user assets/approval) |
| Branded outro by default; no intro unless requested | shipped (policy+memory) | runbook/AGENTS/bookends skill; memory `bookends.outro` locked per project |
| Smart audio: independent audio/caption policies, ask on ambiguity | shipped (policy+schema) | `audioPolicy` keep/mute, music-cue-sheet schema with per-clip decisions incl. `ask`; caption-off ≠ mute preserved in compiler paths |
| Focus right shot, proper zoom, smooth transitions | shipped | ROI/tracking keyframes (zoompan), rotate/opacity keyframes, transition handles; render tests prove pixel changes |
| AV-12 Ezekiel FX + AV-13 Munah Rashid only, six recipes | shipped (specs+previews) | `templates/AV-12/recipes.json` (26/18/4 candidate shots), `templates/AV-13/recipes.json` (12/16/55); 12 draft recipe renders inspected; 1 final render QA-passed (see Shipped renders) |
| BGM/TikTok sound/beat/speed | partial | onset/tempo candidates imported per recipe; Waka Waka = composition match only (exact sound ID/remix/offset unverified); `music-cue-sheet` schema shipped; **no track identities invented**. Speed: constant + piecewise curves implemented/tested. **pending-user/licensing**: licensed BGM selection per production |
| All templates + AGENTS/runbook/skills control production | shipped | 13 director specs (AV-01–11 proposed-default, AV-12/13 sample-studied); `docs/PRODUCTION-RUNBOOK.md`; `avs-master-editor` + 20 stage skills; AGENTS.md §10 |
| No AI slop, footage-first, compelling clips | shipped (policy+previews) | `avs-anti-slop`; previews use only user footage; preview-source guard is policy + recipe rules (ingest hash rejection of preview media is **partial**: previews live in gitignored `projects/`, production media must come from project sources) |
| Free tools/MCP on modest Linux PC | shipped (baseline) | preflight all-pass; thread caps; no new installs in V3; Concat/Shotcraft honest probe-only |
| Consistent workflow across agents | partial | canonical runbook/AGENTS/skills; cross-agent check: OpenCode (this session) + Antigravity `agy` (read §10/master-editor, ran `template check AV-12/13` → pass, correct recipes). Claude/Codex/Cursor CLIs exist but were not separately driven in V3 |

## Shipped renders (actual files, gitignored projects)

Recipe previews (user's own sam footage, draft renders, visually inspected
via extracted frames; music-free — no licensed BGM on this machine):

- `projects/v3-previews/renders/previews/{rapid-contrast,lyric-perseverance,before-after-proof,setup-reaction-proof,lifestyle-montage,event-mini-documentary}-9x16.mp4`
- same six in `-16x9.mp4` (1280x720 draft; independent recompositions)
- `projects/v3-previews/renders/previews/before-after-proof-9x16-FINAL.mp4` — final render 1080x1920, 7.5s; QA 10 PASS / 0 FAIL / 9 UNCHECKED (`projects/v3-previews/output/qa-report.md` after `avs qa v3-previews`)
- contact sheets: `projects/v3-previews/review/sheet-*.jpg`
- template preview mp4s refreshed on disk (gitignored `*.mp4` artifacts, regenerated by `scripts/render-previews.mjs`): `templates/AV-12/previews/` (rapid-contrast), `templates/AV-13/previews/` (lifestyle-montage), both aspects

Template-format smokes (render-path proof, synthetic source, not editorial
fidelity): `projects/v3-smoke/renders/smokes/AV-01..13-{9x16,16x9}.mp4` —
26/26 rendered, exact 2.000s durations, correct aspects.

Reviews performed by the agent on extracted frames (setup/pivot/montage,
proof strip changes, serif center text, payoff lower text, speech-shot
framing repair). **Audio human-reviewed 2026-12-11 by the user**: listened
to `before-after-proof-9x16-FINAL.mp4` (music-free ambience track — clip 1
native audio at −18 dB, clip 2 muted, loudnorm) and confirmed clean;
independently measured −16.48 LUFS / −1.43 dBTP (borderline true peak
noted). The automated QA report keeps subjective rows `unchecked` by
design; this human review is recorded here alongside it. No BGM exists in
the previews to review.

## Tool benchmarks (2026-12-11, this PC)

- **RapidOCR 1.4.4 vs Tesseract** (burned-caption frame from AV12-01):
  RapidOCR found `: i'm tired.` conf 0.94 with correct box (normalized
  center y≈0.24, cross-validating the AV-12A text anchor); Tesseract found
  0 words. Detection 0.38s (+model load). **RapidOCR adopted** as preferred
  OCR engine in `analysis/avs_analysis/ocr.py` (Tesseract fallback);
  worker CLI proven end-to-end (3/3 sampled frames with text).
- **librosa 1.0.1 vs spectral flux** (AV12-02 audio, 29.3s): librosa
  164 onsets, 132/137 research onsets within 100ms (96%), tempo 123.0 BPM
  (research candidate 125.3); flux 102 onsets, 116/137 (85%), 117.6 BPM.
  librosa 2.1s vs flux 0.33s (cached once per source). **librosa adopted**
  as preferred beats engine (`avs-beats/0.2`, flux fallback preserved);
  analysis `TOOL_VERSION` bumped 0.1.0 → 0.2.0 to invalidate old caches.
- **Shotcraft/Remotion**: `npx remotion still` in the installed template
  rendered frames 0/120 with real content (inspected). AGPL note: Concat
  stays an external process; Shotcraft recipes are Apache-2.0, Remotion
  runtime under its own license (check before commercial rendering).
- **Chromaprint**: blocked on interactive sudo (`sudo apt install
  chromaprint`); not installed by the agent.

Pins added: `config/engines.json` (rapidocr-onnxruntime 1.4.4, librosa
1.0.1), `analysis/pyproject.toml` + `uv.lock` via `uv add`.

## Tests (actual counts)

- `npm test`: **72/72 pass** (53 baseline + 19 new: brand-memory 8,
  v3-templates 5, engine-v3 6)
- `npm run test:ui`: **3/3 pass**
- Analysis: no python test suite ships in `analysis/`; all worker modules
  import OK under `uv run python` (smoke). Pre-existing gap, not a V3 regression.
- `node scripts/avs.mjs template check` pass for AV-12/AV-13 (also via agy)

## Commits (feature branch `feat/v3-master-handoff`)

1. `92d30c4` templates — AV-12/13 measured recipes + all-13 director specs
2. `cc16967` director — precedence fix, runbook, master-editor skill routing
3. `0248be0` brand — persistent brand memory + V3 schemas
4. `1b87d90` engine — piecewise speed curves + rotate/opacity keyframes
5. `96ed125` studio — operation/treatment/recipe intake
6. this docs commit — tracker, benchmarks, decisions, upstream, preview mp4s

## Remaining limitations (not-claimed / partial)

- AV-12/13 `implementation=not_tested`, `styleApproval=pending`: rendered
  draft previews + 1 final were inspected by the agent, but creator-style
  fidelity approval is the user's. Exact fonts, LUTs, native-fps cut points
  (candidates are ~83ms sampled estimates) and source retiming unverified.
- Music identities: only the Waka Waka composition match (unverified remix/
  sound ID/offset). Other five tracks unknown. No BGM shipped in previews.
- Shotcraft: checkout present at `~/.claude/skills/video-shotcraft`
  (Apache-2.0 verified, recipes present) but no recipe render smoke yet and
  no Remotion bin found — grammar available, render route unverified;
  native FFmpeg/HyperFrames paths are the proven baseline. (Concat MCP is
  smoke-proven — see traceability row above.)
- **Chromaprint: installed 2026-12-11 by user** (`libchromaprint-tools`
  1.5.1-5; the binary is in that package, not `chromaprint`). New
  `fingerprint` analysis stage (`avs_analysis/fingerprint.py`) decodes to
  11025 Hz mono and runs `fpcalc -json` locally; verified bit-identical
  fingerprints vs manual `fpcalc` on AV12-02 and IMG_8993. Nothing is
  uploaded; candidate matching stays an explicit authorized step.
- Long-source (5 min/multi-hour) benchmarks not run; analysis cache design
  unchanged (ASR once per content hash).
- Semantic/silent-footage selection limits unchanged: silent footage needs
  a vision-capable reviewer or user markers; agent did not claim otherwise.
- Preview-ingest hash rejection of preview media: policy-level only.

## Necessary user-side actions

1. ~~Approve a first brand-memory profile~~ **Done 2026-12-11** for sambanggold
   (rev 2 locked, eq fallback grade). Still pending: approving an actual LUT
   `.cube` (replaces fallback when provided) and creating/approving the
   branded outro asset (`assetId` is null; outro renders only once an
   approved outro composition exists).
2. Review the six recipe previews; approve `style_approval` per recipe or
   request targeted repairs.
3. Choose licensed BGM per production (or accept music-free/platform-sound
   masters); provide exact TikTok sound pages if you want identity verification.
4. ~~Install Concat / verify Shotcraft~~ **Done 2026-12-11**: Concat 0.2.13 MCP
   edit+export loop proven; Shotcraft Remotion still-render proven. Remaining:
   run one full AV-08 production through Shotcraft recipes when needed;
   ~~`sudo apt install chromaprint`~~ **Done 2026-12-11** (`libchromaprint-tools`).
