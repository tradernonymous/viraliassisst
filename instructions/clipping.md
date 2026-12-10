# Clipping rules

Goal: find complete, standalone, meaningful moments - not the loudest ones.

## Evidence first

1. Probe and fingerprint. Keep a proxy only for analysis; cut from the source.
2. Transcribe with word timings (ASR) or use the supplied transcript. Preserve the original language; never translate unless asked.
3. Detect shots, OCR text, subject boxes, audio events. Record confidence for each.
4. For long media, work in overlapping windows (20 min, 2 min overlap) with absolute timestamps. Persist each window; resume after interruption.
5. Tag the content type when the evidence supports it (podcast, tutorial, gaming, vlog, product, silent). If unknown, say unknown.

## Candidate generation

Heuristics rank *activity* (speech density, scene changes, audio events, OCR changes, motion), not quality. Generate candidate ranges from:
- complete sentences / question-answer pairs,
- topic segments (pause structure),
- event clusters (scene + audio + detection),
- user markers (highest authority).

## Semantic selection (the agent's job)

Score each candidate 0-100 with the proposed weights - heuristics, not view predictions:
25% standalone context · 20% hook · 20% information/entertainment value · 15% payoff · 10% visual suitability · 10% audience relevance.

For every candidate record: source timestamps, evidence, one-sentence reason, uncertainty, and a reject reason when rejected. Reject generic intros, mid-sentence starts, contextless answers, repeated content, and anything whose meaning depends on missing context.

## Boundaries

- Snap to sentence boundaries; keep the breath before and after.
- Never stitch two statements into a new meaning.
- Prefer fewer, stronger clips over the requested count. Say why you returned fewer.
- Maintain exact source → output frame mapping.

## Dedupe

Overlapping candidates merge; repeated content keeps one representative. Tolerate no overlaps unless the user asked for variants.

## Reframing

Tracked subject boxes, smoothed with bounded velocity and a deadband. Active speaker only with evidence. Split screen for multiple subjects. Preserve HUD, scoreboards, OCR text and primary evidence regions. Fall back to stable wide framing or letterbox when tracking confidence is low. Compose 9:16 and 16:9 independently.

## Content routes

- Podcast/interview: transcript + turns; keep question with answer.
- Education/tutorial: topic + payoff + screen OCR.
- Gaming/sports: events from audio/markers/scoreboard OCR; protect HUD.
- Lifestyle/vlog: chronology or coherent arc; speech optional.
- Product demo: visible action and outcome.
- Silent video: scenes, motion, OCR, markers; explicitly report that semantic judgment is limited without vision.
- Livestream/webinar: hierarchical windows (chapter → topic → moment).

## Never

Fabricate context, speakers, events or quotes. Claim visual understanding you do not have. Clip unauthorized content.
