# AV-04 - High-Energy Entertainment

Editing grammar for challenge, reaction and event-driven entertainment.

## When it fits

A challenge, stunt, game show, or loud reaction with a clear event. Modes A, B, C.

## Narrative grammar

1. **Stakes in one line** (real, from footage).
2. **Escalation:** attempts get harder; each attempt is a beat with a consequence.
3. **Payoff:** the outcome, held for at least 1 s so it reads.
4. **Button:** reaction or one-line close.

Never invent stakes, results or reactions.

## Type and motion

- Big condensed display type for counters ("ATTEMPT 3", "0:42"), slam-in 120 ms with overshoot only on real impacts.
- Progress bars or tally chips that reflect the true count.
- Impact SFX synced to actual collisions or reveals, minimum 0.8 s apart.

## Framing

- 9:16: action centered, HUD/scoreboard preserved, reaction cuts to face.
- 16:9: event on one side, reaction inset on the other.
- Cuts may be fast (<= 3.5 s) but the decisive action must be readable at normal speed; slow-mo only after the action.

## Sound

- Punchy but mixed: voice forward, impacts short, music ducked. -16 LUFS, -1.5 dBTP.

## Anti-patterns

Arbitrary stimulus, fake stakes, speed-ramping that hides the result, meme overload.

## QA focus

Stakes match footage, action readable through the effect, SFX motivated.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Real-stakes hook -> escalation -> decisive event -> >=1s readable payoff + reaction
- Accelerate setup/traversal; decisive action at normal speed; hold outcome
- Inserts 0.3-1.5s only if footage supports; hard/action-match cuts first

### Type
- Event labels/counters 9:16 x=.50 y=.16-.23 or negative space; speech captions separate at y=.75-.82
- Condensed display type; 120ms impact entry only on the actual event; no fake counters

### Sound
- Music-led if selected: choose accents, duck under speech; impacts only from actual event/licensed accents

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-semantic-selection, avs-beat-sync, avs-velocity, avs-transitions, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-brand, avs-brand-memory, avs-bookends, avs-color-grading, avs-caption-editor

### Acceptance
- Test: actual decisive event preserved at natural speed, beat timing measured on export, no invented stakes
