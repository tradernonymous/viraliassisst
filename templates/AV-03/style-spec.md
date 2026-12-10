# AV-03 - Premium Motion Explainer

Editing grammar for narration-driven explains with kinetic type, UI animation and data proof.

## When it fits

Narration or script plus screen/UI/data material; no on-camera requirement. Modes A, B, C. Best in 16:9, deliberately recomposed in 9:16.

## Narrative grammar

- One focal message per beat: setup -> tension -> reveal -> proof -> next.
- Every visual is the sentence it illustrates; nothing decorative.
- Proof (chart, UI, diagram) gets the frame when narration names it; type yields to it.

## Type system

- Display type for the thesis, body type for detail; max 2 type sizes per beat.
- Kinetic type enters with meaning: word masked reveal for definitions, number count-up for quantities, strike-through for corrections.
- Never animate a whole paragraph; animate the phrase being said.

## Motion

- Shared-element transitions: the same object persists across scenes.
- Beats >= 2.5 s; text holds >= 1.2 s; transitions <= 0.6 s.
- Deterministic timelines only: paused GSAP timelines seeked by frame.

## Color and layout

- Brand semantic roles: background, foreground, primary, accent. Charts use accent + muted, never rainbow defaults.
- 16:9: split safe zones, left thesis / right proof.
- 9:16: vertical stack, proof in the middle band, captions bottom.

## Sound

- Narration-led; subtle whooshes only on real transitions, ticks on counters, no musical sting on every cut.

## Anti-patterns

Motion with no meaning, unsourced chart numbers, competing focal points, tiny unreadable UI.

## QA focus

Narration/text sync, chart values traced to data, readability at 720p, no more than one focal message per beat.
