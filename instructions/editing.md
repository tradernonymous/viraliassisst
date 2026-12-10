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

## Supported now

Trim/split/concat, scale/crop/pad, eq/hue/lut3d, fade, speed, xfade, zoom keyframes, chroma key, rectangle/ellipse mask, volume/afade/atempo/EQ/compressor/loudnorm/silence removal, word captions (ASS burn), audio ducking, H.264/AAC MP4, OTIO export of clips and gaps.

Not yet: arbitrary 3D transforms, rotoscoping, planar tracking, full OTIO effect roundtrip. Say so instead of faking it.

## Captions

- Word-timed, max 2 lines, safe area, ≤ brand `maxCps`.
- Never burn captions over burned-in subtitles (OCR detects them).
- Speaker labels only when grounded.

## Audio

- One master chain: denoise → EQ → compressor → loudnorm. Never normalize twice.
- Default target -16 LUFS / -1.5 dBTP is a starting profile, not a platform mandate.
- Keep natural pauses; remove only dead air.

## Quality

- Validate before render. Render a draft before the final. Compare source and output at hook, proof, transitions and close when you can see them.
- If an operation fails, fail clearly with the field and the reason - never drop it silently.
