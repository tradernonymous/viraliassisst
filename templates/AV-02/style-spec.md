# AV-02 - Premium Podcast

Editing grammar for multi-camera interviews and conversations.

## When it fits

Two or more speakers, long-form source, multi-camera or separate audio. Modes A, B and C.

## Narrative grammar

1. Open on the most complete interesting exchange, not on the intro.
2. Preserve the question before its answer; a clip must stand alone without missing context.
3. Cut on turns, not mid-thought. Keep the reaction when it carries meaning.
4. End on a resolved thought or a clean question.

## Type and captions

- Clean karaoke captions, speaker-colored only when colors are brand-safe.
- Speaker names only when grounded (transcript, user statement, on-screen identification). Never invented.
- Lower thirds: name + role when provided; otherwise none.

## Motion and framing

- Speaker-aware cuts: active speaker when evidence supports it, wide shot for crosstalk, split screen for two-subject reactions.
- 9:16: stacked split (speaker A top, B bottom) or single speaker with the other in a small inset; captions in the lower safe band.
- 16:9: side-by-side or picture-in-picture; keep camera geometry stable, avoid jump cuts within a turn.
- Reaction cuts max 24 per minute; no cut shorter than 1.2 s unless it is a deliberate beat.

## Sound

- One clean master. Noise reduction gentle (highpass + denoise), consistent gain across speakers, no pumping.
- Music only for intro/outro or transitions, ducked. Loudness -16 LUFS, -1.5 dBTP.

## Anti-patterns

Arbitrary speaker cuts, cutting a question from its answer, invented identities, double captions over burned-in subtitles, over-denoised robotic voice.

## QA focus

Speaker labels grounded or absent, turn completeness, A/V sync across cameras, caption accuracy.

## V3 Director Specification (proposed starting preset)

Provenance: current AVS editorial grammar updated per ViralAssist V3 handoff §17. These are proposed defaults for template mode, not measured creator studies. Reference mode overrides text style/positions with the measured reference fingerprint.

### Shot plan
- Self-contained exchange: question/answer and meaningful reactions preserved; reaction cuts <=24/min, none <1.2s except deliberate beats
- Multi-camera/external-mic sync offsets aligned; wide/crosstalk fallback on low speaker confidence
- 9:16 stacked or split only when both subjects contribute

### Type
- Anchor 9:16 x=.50 y=.76-.83 (dedicated lane for stacked); 16:9 x=.50 y=.86
- Clean karaoke/phrase captions; speaker colors only when requested and grounded; subtle active-word fill

### Sound
- Dialogue intelligibility first, per-mic levels matched; no unnecessary BGM; no music-driven cuts in speech

### Skills
- required: avs-handoff, avs-master-editor, avs-media-analysis, avs-semantic-selection, avs-caption-editor, avs-reframing, avs-audio-editor, avs-editor, avs-anti-slop, avs-qa
- conditional: avs-motion, avs-brand, avs-brand-memory, avs-bookends, avs-color-grading

### Acceptance
- Test: overlap handling, wrong-speaker avoidance, no fake reactions or invented identities
