# AV-08 - Premium Product Cinematic

Editing grammar for launch films and product hero pieces. Modes B and C; limited A.

## Narrative grammar

Hero shot -> macro detail -> human use -> hero again -> name/logo. Controlled pacing, every shot earns its place.

## Look

- Product appearance preserved: no AI relighting that changes color or shape; no invented features.
- Macro details on texture, material, mechanism; background complements brand neutrals.
- Elegant type, generous negative space, title holds >= 1.5 s, logo clear space respected.
- 16:9 primary; 9:16 recomposed with product centered and type stacked.
- 3D only when justified (impossible camera move, exploded view) and rendered offline; otherwise real footage.

## Sound

- Precise design: soft whooshes, material clicks, one music bed. No stock "epic" trailer hits unless brand-approved.

## Anti-patterns

Busy overlays, distorted product, invented specs, generic tech-blue gradients that ignore the brand.

## QA focus

Product appearance unaltered, claims factual, logo clear space, consistent grade.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Hero -> macro -> actual use -> hero -> product name/approved logo
- Shotcraft shot cards (real page/device/product, controlled camera, beat sync, sound design) mapped into canonical edit.json
- Slow push/reveal, focus, macro detail, shared-element match; no random spin

### Type
- Elegant display, one short statement; 9:16 x=.5 y=.22-.28; 16:9 title in negative space; title hold >=1.5s; subtle fade/mask
- Cap height ~.03-.05 width; protect product colors from creative LUT

### Sound
- Music chosen before action slots when music-led; one authorized bed; material SFX only

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-cinematography, avs-product-motion, avs-beat-sync, avs-color-grading, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-brand, avs-brand-memory, avs-bookends

### Acceptance
- Test: every advertised recipe path renders locally (Shotcraft/Remotion only if license+runtime verified; HyperFrames/native fallback), product color preserved
