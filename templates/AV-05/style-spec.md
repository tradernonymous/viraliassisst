# AV-05 - Gameplay & Event Highlights

Editing grammar for gaming, sports and live events.

## When it fits

Gameplay footage, sports, live events with an identifiable moment. Modes A, B, C.

## Narrative grammar

- Event first: 2 s of context before, the decisive moment, 2 s after.
- Replay with labels when it clarifies (never to pad).
- Reaction sync: the player's face right after the event.
- Keep HUD, scoreboard, minimap and kill feed inside frame - they are the evidence.

## Framing

- 9:16: HUD-aware crop; center action, protect HUD corners, never crop the scoreboard. Reframe by tracked action region, stable wide fallback.
- 16:9: preserve the full HUD; inset reaction camera.
- Speed effects only on traversal, never on the decisive moment; slow-mo max 1.5 s.

## Type and motion

- Minimal captions; event labels ("CLUTCH", "GOAL") in brand accent.
- Kill-feed or score chips reproduce real data only.

## Sound

- Commentary and game audio balanced; impact SFX from the actual event; no fake crowd noise.

## Anti-patterns

Unsupported event assumptions, HUD cropped, speed-ramping the decisive action, invented kills or scores.

## QA focus

HUD/scoreboard inside frame, event boundaries verified (markers, OCR, audio), no invented events.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- ~2s context baseline -> decisive moment -> reaction; optional labeled replay (normally <=1.5s slow-mo only if source supports)
- Never crop scoreboard/minimap/HUD to fill portrait; tracked reaction inset or full-width letterbox when required

### Type
- Sparse true event label near free upper region x=.5 y=.12-.20 only if factual; captions in lower lane adjusted for HUD

### Sound
- Preserve original action/event audio; music optional; no fake crowd/scores

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-semantic-selection, avs-reframing, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-beat-sync, avs-caption-editor, avs-brand-memory

### Acceptance
- Test: VFR gameplay timing, HUD geometry preserved, silent-source flagged uncertain
