# Editing rules

The canonical contract is `edit.json` (`config/schemas/edit.schema.json`). Author it; do not hand-edit rendered output.

## Timebase

- Output timeline: integer frames at `output.fps` (rational, e.g. 30000/1001).
- Source in/out: rational seconds `{n,d}` in the source timebase after VFR normalization.
- Audio: 48 kHz (or the declared rate), routed in samples by the engine.
- Rounding: frame = round(seconds × fps). Never mix integer frames and decimal seconds in one field.

## Track structure

- `main` video track: sequential clips. `outputStartFrame` must equal the previous clip's end, minus any transition overlap.
- Extra `video` tracks are full-frame overlays over the main track.
- `overlay` tracks carry HTML compositions (HyperFrames) or media (FFmpeg).
- `audio` tracks carry music/voiceover; the engine ducks music under voice with a sidechain compressor when `duck: true`.

## Clip authoring

- Every clip names a `mediaId` in `media[]`, a source range and an output range.
- Duration must equal what the source range provides at the chosen speed (±1 frame).
- Effects come from `config/effects.json` with the registered version. Unregistered effects fail validation.
- Keyframes: `transform.scale`, `transform.x`, `transform.y` compile to a time-varying crop window. Other properties are not implemented yet - do not pretend they are.
- Transitions: `xfade` on the next clip's `transitionIn`; the duration must be shorter than both clips.

## Route selection (editing director)

Renderer choice is per shot, driven by content objective - not by brand. The handoff records the objective in `production.json` and the chosen route in `resolved-production.json`.

| Objective | Primary route | Fallback | Cut timing |
|---|---|---|---|
| `viral-montage` | FFmpeg (extended effects) | external Concat only if the user installed it and asked for it | music |
| `speech-led` | FFmpeg | FFmpeg | speech |
| `product-cinematic` | HyperFrames | FFmpeg product shots | action |
| `product-ui` | HyperFrames | FFmpeg + overlay captures | action |
| `education` | hybrid | FFmpeg + HyperFrames inserts | hybrid |
| `silent-music` | FFmpeg | FFmpeg | music |
| `repurposing` | FFmpeg | FFmpeg with cached ASR/scenes | speech |

`handoff/capabilities.json` reports which routes are available on this machine (`supported` / `optional` / `planned`). Never claim an unavailable route rendered; fall back and record why.

## Supported now

Trim/split/concat, scale/crop/pad, eq/hue/lut3d, fade, speed, xfade, zoom keyframes, freeze/hold frames, chroma key, rectangle/ellipse mask, volume/afade/atempo/EQ/compressor/loudnorm/silence removal, per-clip audio policy (`audioPolicy: keep|mute`), J/L audio offsets (`audioOffsetFrames`, positive delays audio, negative leads it), word captions (ASS burn), audio ducking, H.264/AAC MP4, OTIO export of clips and gaps.

Beat anchors: `avs analyze --beats` proposes onset candidates and a BPM estimate from licensed BGM or music-led sources (local spectral flux, no network). Candidates are proposals - confirm which accents are meaningful and do not force every cut onto the grid.

Not yet: arbitrary 3D transforms, rotoscoping, planar tracking, full OTIO effect roundtrip, HyperFrames clip-level effects (the two HyperFrames registry entries are flagged `planned`). Say so instead of faking it.

## Captions

- Word-timed, max 2 lines, safe area, ≤ brand `maxCps`.
- Never burn captions over burned-in subtitles (OCR detects them).
- Speaker labels only when grounded.

## Audio

- One master chain: denoise → EQ → compressor → loudnorm. Never normalize twice.
- Default target -16 LUFS / -1.5 dBTP is a starting profile, not a platform mandate.
- `loudnorm` is skipped when the whole output is silence (all clips muted / no music): loudnorm on digital silence emits NaN and the AAC encoder rejects the stream. The receipt records `audioSilent: true`; QA reports loudness `unchecked` in that case.
- Keep natural pauses; remove only dead air.

## Quality

- Validate before render. Render a draft before the final. Compare source and output at hook, proof, transitions and close when you can see them.
- If an operation fails, fail clearly with the field and the reason - never drop it silently.
