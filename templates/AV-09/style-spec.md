# AV-09 - Product & UI Demonstration

Editing grammar for SaaS/product/UI walkthroughs.

## When it fits

Screen recordings, cursor-led demos, tutorial footage. Modes A, B, C.

## Narrative grammar

- State the task, show the actual UI, perform it, show the result. Before -> action -> after.
- Zoom to what matters, keep the UI readable: never below 1.2x effective text scale after reframing.
- Cursor cues: lead the cursor by 0.4 s, highlight the clicked element, annotation holds >= 1.5 s.
- Never fabricate functionality; blur or skip sensitive data.

## Layout

- 16:9: full UI with callout lanes on the side; zoom windows inset.
- 9:16: crop to the functional region, stack callouts below, captions bottom. Preserve modal/dialog context.

## Motion

- Annotations track the target (manual keyframes or tracked boxes); no drifting labels.
- Transitions: quick cross-dissolve or direction-matched wipe, <= 0.4 s.

## Sound

- Voiceover-led, keyboard/UI sounds only when real, music ducked.

## Anti-patterns

Unreadable UI after zoom, invented features, annotation drift, exposing credentials or personal data.

## QA focus

UI text legible, annotations track, no invented features, no secrets on screen.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Task -> real authorized UI -> interaction -> visible result; capture at source resolution with cursor
- Zoom to functional region without hiding labels; redact sensitive data; annotation hold >=1.5s, cursor lead ~0.4s

### Type
- Annotation anchored near target ROI, never overlapping it; caption lane y=.76-.83 if needed; 16:9 side callout

### Sound
- Real voice + interaction sounds; optional ducked music; grade footage separately (never grade UI to false colors)

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-product-motion, avs-reframing, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-caption-editor, avs-brand, avs-brand-memory

### Acceptance
- Test: click->result match, annotation tracking, sensitive-data masking, proof legibility at delivery size
