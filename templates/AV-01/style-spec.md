# AV-01 - High-Retention Talking Head

Editing grammar for speech-led education and commentary. Reference direction: high-retention talking-head shorts (Hormozi-inspired), executed with the selected brand, never copied.

## When it fits

One speaker on camera, dense spoken value, optional proof inserts. Mode A (clip a long talk), B (polish raw footage) or C (add motion graphics).

## Narrative grammar

1. **Hook (0-2 s):** the strongest spoken claim or question, no intro, no "hey guys".
2. **Context (2-8 s):** one sentence that makes the hook standalone.
3. **Proof beats:** one claim per beat, supported by a punch-in, a proof image, a screen capture or B-roll. Never leave a claim on screen longer than its evidence.
4. **Payoff:** the concrete result, number or lesson.
5. **Close:** a single line, CTA only if approved.

## Type and captions

- Bold word-synced captions, 2-5 words per phrase, high contrast plate or outline.
- Highlight only the semantic keyword of each phrase (accent token), never every word.
- Max 20 characters per second, max 2 lines, captions never cover the eyes or mouth.
- Titles are rare; lower thirds only when a name or source is grounded.

## Motion

- Meaningful punch-ins on claim changes (scale 1.04-1.12), not perpetual zoom.
- Caption pop-in 80-140 ms, easeOut; no bounce spam.
- One accent motion per beat maximum.

## Camera and framing

- 9:16: subject fills the frame, eye line in the upper third, captions in the lower safe band. Reframe with tracked subject, stable wide fallback.
- 16:9: subject on one third, proof/board on the other; captions bottom-centered.
- Cut on sentence boundaries; remove dead air without clipping consonants.

## Sound

- Voice is the mix. Music only if licensed and ducked under speech (`-18 dB` bed), SFX only on real transitions or emphasis.
- Loudness target -16 LUFS integrated, true peak -1.5 dBTP.

## Anti-patterns

Perpetual zooms, an effect on every word, captions over the face, fabricated B-roll, stock "shocked face" thumbnails, fake urgency.

## QA focus

Caption-to-word mapping, no double captions over burned-in subtitles, face not occluded, hook present in the first 2 s, dead-air cuts do not damage words.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Strongest complete spoken sentence as hook (0-2s genuine hook, no generic greeting/intro)
- 2-8s context, then claim/proof beats and payoff; retain natural breaths
- Trim retakes/repeated fillers with a reviewed deletion ledger
- Punch-ins 1.04-1.12 only on meaningful claim change; real cutaway/screen capture to substantiate

### Type
- Anchor 9:16 x=.50 y=.72-.79 (adjustable); 16:9 bottom-centered y~.86
- Cap height ~.033-.047 frame width, 2-5 words/phrase, max 2 lines, <=20 chars/sec
- Bold condensed/semibold, semantic keyword accent only, 80-140ms ease-out pop where appropriate
- Burned-in captions present -> keep/crop/rebuild decision, never double burn

### Sound
- Voice master, speech at 1.0x, optional ducked bed
- J/L cuts + room-tone continuity; align cuts to words/thought boundaries

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-semantic-selection, avs-hook-editor, avs-footage-editor, avs-caption-editor, avs-reframing, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-brand, avs-brand-memory, avs-bookends, avs-color-grading

### Acceptance
- Test: retake removal, caption alignment, face crop, no-caption speech preservation
