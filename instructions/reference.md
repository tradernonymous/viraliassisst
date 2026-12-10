# Reference rules

A reference video is style evidence, never an asset to reuse.

## Intake

- Accept an authorized URL (yt-dlp) or a local file. If a URL is inaccessible, ask for a local file - never bypass access controls.
- Record provenance: URL/file hash, creator if known, date accessed, license/usage note, segments analyzed, confidence.
- Analyze only the segments you actually processed.

## Measure (objective)

- Duration, aspect, resolution, fps.
- Shot lengths and cut timestamps (scene detection).
- Crop/pan/zoom (frame-difference and box analysis).
- Dominant colors (frame averages, quantized).
- Text regions and typography (OCR boxes; font inference only as an estimate).
- Transitions (cut vs dissolve vs wipe) from frame differences.
- Audio cues: loudness arc, speech/music ratio, onset density.

## Infer (subjective, marked as such)

- Style labels, hierarchy intent, pacing feel, narrative arc.
- Only with evidence from measurements OR from a vision-capable reviewer. Never claim to have "watched" a video.
- `inferred` fields are null until someone with the capability fills them.

## Outputs

- `reference.style.json` (schema: `config/schemas/reference.schema.json`).
- `findings.md`: measurements with timestamps, inferences separated, provenance and permitted use.
- Reference-first mode creates a temporary contract only. Making it a permanent library template requires explicit approval.

## Precedence

Reference typography/style is protected: in reference treatment, the measured
reference fingerprint (font match, size, position, animation, color, spacing,
stroke, grouping, timing) wins and is never replaced by brand fonts or brand
memory. Brand memory applies only in its authorized fields — saved grade on
footage, approved assets where compatible/requested, and the persistent
approved outro. Safety, licensing and technical constraints always win.
Explicit current-chat instruction may change a font; nothing else does.

Operator precedence: explicit current chat > approved project choices >
mode-specific policy (template: signature grammar + relevant approved brand
assets; reference: measured reference style) > saved brand memory
(authorized fields only) > template/reference recipe defaults > agent
decisions.

## Storage

Store analysis records, not redistributed footage. No reference logo, music or clip is copied into the repo.
