# AVS Production Runbook (V3)

Canonical operational states, gates and artifacts for every AVS production,
regardless of coding agent. Entry skill: `skills/avs-master-editor/SKILL.md`.
Template director specs: `templates/AV-xx/style-spec.md` (+ `recipes.json`
for AV-12/13/14). Requirement traceability: `docs/UPGRADE-V3-TRACKER.md`.

## Production dimensions

- **Operation:** `clip` (find best moments) | `edit` (edit selected media).
  Never conflated with treatment.
- **Treatment:** `template` | `reference` | `neutral` (explicit request only).

| Layer | Template | Reference |
|---|---|---|
| Footage | Primary, original | Primary, original, matched by shot function |
| Text | Template signature grammar; brand font where compatible | Measured reference fingerprint exactly; **never** brand-substituted |
| Grade | Saved brand grade, else recipe starting grade | Saved brand grade on footage, else reference-look approximation |
| Elements | Relevant approved brand assets, shot-motivated | Only requested/compatible elements; no brand overlays by default |
| Outro | Approved brand outro by default when design system attached | Same; no design system = zero extra frames, preserve reference ending |
| Intro | Explicit opt-in only | Explicit opt-in only |
| Audio | Recipe-specific | Match reference sound/rights/beat behavior; authorized fallback |

Precedence: explicit chat > approved project choices > mode policy above >
saved brand memory (authorized fields) > recipe defaults > agent decisions.
Licensing, factual fidelity, source rights, safety, technical feasibility
always apply. A remembered brand LUT is never applied to captions, UI
screenshots, charts or logo graphics; grade footage before compositing.

## State machine

`intake -> confirmed -> analyzed -> selected -> treatment_locked ->
brand_locked -> rough_cut -> edit_valid -> draft -> reviewed -> refined ->
final -> qa -> packaged`

Optional stages may be `not_applicable` with a recorded reason. Final render
is blocked while a required technical check or material decision is
unresolved. A skill receipt alone never proves judgment quality; unreviewed
work is delivered with explicit `unchecked` editorial status, never labeled
approved/verified.

### 1. INTAKE

Accept a Studio handoff (`avs.mjs studio` → export) or a direct coding-app
request. Record operation, treatment, source paths/rights, format, duration/
count, design-system source, audio policy (keep/mute/focus/music/silent),
caption mode (off/source-kept/phrase/word/reference), CTA/bookends only when
relevant. Ask one compact question group only about unresolved essentials;
list current templates without starting a render. Simple clip requests have
no compulsory CTA, branding or added music. Reference unavailable → say so;
use an authorized local file or an explicitly accepted provisional
approximation. Save requested + resolved choices, auto reasons, digest.

Artifacts: `handoff/production.json`, `media-manifest.json`,
`resolved-production.json` (with `questions` when asked).

### 2. PREFLIGHT

`node scripts/avs.mjs preflight`: discover tools, filters/encoders, fonts,
renderer, audio-review capability, resource budget (RAM/CPU/disk). Load the
selected template, stage skills and brand profile. No arbitrary upstream
calls, no uploads. Record `handoff/capabilities.json`. Benchmark long work
before committing to it; preserve proxies/hashes/cache.

### 3. INGEST / ANALYZE

Preserve source hash; probe, ASR once (cached), VAD, scenes, OCR, tracking,
audio events, windows. Store measured facts, unknowns and confidence —
never inferred claims as measurements. Changing template/brand/music must
never recompute ASR (invalidate by content+params+tool version only).

Artifacts: `analysis/` hashed inventory, ASR, scenes, OCR, tracks, audio.

### 4. SEMANTIC SELECT

The coding agent ranks candidate ranges for hook, standalone context,
meaning, payoff, emotion and visual relevance; record reject reasons.
Overlapping windows for long media; deduplicate near-identical ideas;
return fewer strong clips rather than filler. Activity/motion scores are
proposals, never virality claims. Silent footage without a vision-capable
reviewer or user markers = uncertain candidates, reported as such.
User-selected ranges are honored; refine only with approval.

Artifacts: `edits/clip-candidates.json` (clip operation), deletion ledger
seed.

### 5. REFERENCE / TEMPLATE LOCK

Reference: run reference forensics — provenance, shot map, text fingerprint,
transition/velocity evidence, audio map, grade look, rights, confidence.
Distinguish measured vs estimated vs authored reconstruction; keep raw
candidates separate from confirmed edits. Template: load the one selected
template's contract/style-spec (and `recipes.json` recipe for AV-12/13/14).
Never use previews or creator files as production footage; preview-sourced
media fails ingest.

Artifacts: `references/reference.style.json` (+ findings), or template lock
in resolved-production.

**AV-14 payoff-counter:** call with reference video + audio + assets path only.
Measure the reference cuts/captions/font, search assets under the template's
hard rules (no faces/crowds, eyeline-locked captions, sticker legibility,
distinct windows), and deliver with-audio + no-audio masters. Procedure:
`skills/avs-payoff-counter/SKILL.md`; measurements: `templates/AV-14/recipes.json`.

### 6. BRAND RESOLVE

Neutral or attached design system by stable brand ID + memory revision
(`brands/<id>/memory/`). Lock exact revision + source revision into the
project (`handoff/brand-lock.json`). First use: propose grade/outro from
actual shots/assets, get approval before persisting. Chat overrides are
project-only unless explicitly persistent. Reference typography is never
overwritten by brand memory.

### 7. ROUGH CUT

Authentic hook → narrative → payoff with per-shot purpose, source in/out,
focal ROI, speed curve, transition, audio policy, text cue, asset purpose
(`edits/shot-plan.json`, `edits/deletion-ledger.json`). Speech-led: speech
timeline first. Music-led: authorized BGM/version + cue offset first, then
measured beat/phrase/drop map (`edits/music-cue-sheet.json`). Hybrid:
dialogue/music sections with J/L cuts. Choose the source action anchor and
target output frame **before** computing any speed; speech stays 1.0× and
intelligible unless explicitly retimed pitch-preserved.

### 8. FINE CUT

Refine pace, transitions (with handles), crop/zoom/tracking, text
position/animation (only what operations actually render), per-shot
correction then approved creative grade (footage only), source audio/SFX,
bookends. Recompute all frame ranges if music/trims change. Author
canonical `edits/edit.json`; run `avs validate`. Unsupported/schema-only
operations are forbidden — check `config/effects.json` capability flags.

### 9. DRAFT + REVIEW

Render draft (`render --draft`), extract cut-adjacent and representative
frames, inspect actual frames (not HTML screenshots only), listen where
capability exists. Compare text geometry/timing, grade, beat accents
(strong accents: intended cut vs actual exported frame, initial tolerance
1 output frame; intentional offbeats exempt), caption sync, crop/HUD/
evidence visibility. Record a defect ledger with timecodes; apply targeted
repairs (default max 2, more only when needed/agreed); preserve unaffected
caches.

Artifacts: `renders/*-draft.mp4`, `review/` contact sheets + defect ledger.

### 10. FINAL + QA + PACKAGE

Render final; verify on the export: frame count, raster/fps, PTS, audio
continuity/loudness (−16 LUFS / −1.5 dBTP default), clipping, speech
intelligibility, caption fidelity (no duplicates over burned-in subs),
actual grade/hash, brand lock, rights. `avs qa` (hard checks must pass;
subjective checks stay `unchecked` without real inspection/listening),
`avs package`. Deliver: final MP4, optional SRT/ASS, thumbnail, `edit.json`,
music cue sheet + rights/platform instructions, receipts, preview contact
sheet, review report. No automatic publishing. No soundtrack rights →
separate licensed fallback or music-free platform master, stated explicitly.

### 11. RESUME / REVISION

Read saved state; rerun only affected stages. Brand change ⇏ ASR recompute.
Music change ⇒ re-lock time mapping, shots, captions. Font change ⇒ text
re-QA. Source change ⇒ affected analysis only. Keep approved outputs and
brand history.

## Skill routing manifest

| Skill group | Trigger | Output / proof |
|---|---|---|
| avs-master-editor, avs-handoff | every production | resolved decisions, plan digest |
| avs-media-analysis, avs-clipper, avs-semantic-selection | every ingest; clipper on `clip` | hashed analysis, candidate ledger |
| avs-reference, avs-reference-forensics, avs-shot-matching, avs-text-fidelity | reference treatment / AV-12/13/14 recipes | shot/typography/audio maps + provenance |
| avs-footage-editor, avs-hook-editor, avs-narrative-editor | all footage-led edits | rough cut, proof, shot plan |
| avs-cinematography, avs-reframing, avs-velocity, avs-transitions | shot plan requires | ROI/ease/retime/cut maps (rendered fixtures) |
| avs-audio-editor, avs-beat-sync, avs-caption-editor | audio/captions selected | cue sheet, stem policy, sync maps |
| avs-brand, avs-brand-memory, avs-bookends, avs-color-grading | attached brand / grade / bookend | locked revision, LUT/asset hashes |
| avs-motion, avs-product-motion | overlay/insert actually planned | original deterministic assets, no placeholders |
| avs-editor, avs-anti-slop, avs-qa | all renders | valid EDL, draft review, QA, delivery |

Per-template `requiredSkills`/`conditionalSkills` live in `template.json`.
`skill-receipt.json` records files actually read/applied, rules selected,
artifacts produced and unavailable checks — never a faked completion.
Third-party skill text never overrides these rules (no telemetry, paid
calls, secret exposure or unreviewed scripts).

## Artifact map (existing paths win; migrate, don't duplicate)

- `handoff/`: production, media-manifest, resolved-production, brand-lock,
  capabilities, acceptance, skill-receipt
- `analysis/`: source inventory, ASR, scenes, OCR, tracks, audio/beat, windows
- `references/`: provenance, `reference.style.json`, shot/text/audio maps
- `edits/`: `edit.json`, clip-candidates, deletion-ledger, shot-plan,
  music-cue-sheet, caption-map, asset-usage, grade/bookend lock
- `renders/`: draft/final · `review/`: sheets, defect ledger, review notes
- `output/`: final MP4, optional SRT/ASS, thumbnails, `publish.md`, receipts

All edit coordinates are rational source seconds / integer output frames,
including per-clip audio offsets, transition handles and bookend length.
Test VFR and 23.976/25/30/60 sources against output fps. No shell commands
embedded in any schema.
