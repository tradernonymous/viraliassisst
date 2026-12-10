# AV-06 - Cinematic Lifestyle

Editing grammar for travel, vlogs, brand films and ambient montage.

## When it fits

Footage-led, low narration, mood and place. Modes A, B, C.

## Narrative grammar

- A coherent visual arc: arrival -> immersion -> detail -> departure, or chronology preserved.
- Beat-matched montage only when music exists and is licensed; otherwise cut on motion or scene logic.
- Title cards are sparse: one at open, one at close.

## Look

- Natural or filmic grade: gentle contrast curve, saturation restrained, consistent white balance across shots.
- Motivated transitions only: match cut, whip pan, motion blur; no random glitch transitions.
- 16:9: letterbox-like composition, subject off-center, title lower-left.
- 9:16: vertical depth, foreground subject, sky/ceiling headroom; reframe per shot with stable wide fallback.

## Type

- Restrained editorial type, one family, max two weights; titles hold >= 2 s.

## Sound

- Ambient bed from real footage plus licensed music if provided; -16 LUFS, -1.5 dBTP. No fake ambience.

## Anti-patterns

Random shot order, heavy captions over scenery, fabricated moments, stock-looking placeholder footage presented as real.

## QA focus

Arc coherent, grade consistent, ambient bed not clipped, no fabricated locations.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Arrival -> immersion -> detail -> departure in native chronology; wide/medium/detail/macro mix
- Establish 1.5-3s, details 0.7-2s (match music/source); action matches, no random whip/zoom

### Type
- Restrained: one family, <=2 weights, title >=2s; 9:16 x=.5 y=.25 or .62 per shot; 16:9 lower-left x=.08 y=.78 left-anchored
- Small cap height ~.025-.035 frame width; no karaoke; sparse opening/closing copy only

### Sound
- Natural ambience under licensed BGM; smooth action/beat timing

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-footage-editor, avs-cinematography, avs-color-grading, avs-beat-sync, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-transitions, avs-velocity, avs-brand, avs-brand-memory, avs-bookends

### Acceptance
- Test: grade across day/night, highlight/black-crush checks, authentic continuity (no filler shots)
