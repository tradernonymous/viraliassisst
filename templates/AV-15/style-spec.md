# AV-15 — Fibonacci Golden Zone Entry (TradingView education clone)

Reference: one **sample-studied** reference video supplied by the user —
YouTube Short `_5lXFWL5xdM` (9:16, 30 fps, 29.608 s, music only, no
narration), a dark TradingView chart short that teaches a Fibonacci-style
retracement entry (0.50–0.68 zone) with a confluence trendline, a
short-position tool showing the TP percent, a PDF-like trading-notes card
that slides in twice, and a finale where the whole scene tilts into a 3D
perspective card as price hits TARGET. Measured frame-by-frame 2026-12-16;
beat map in `recipes.json` (`fib-golden-zone`), mirrored at a 30.0 s
timeline. The user approved this plan (palette, voice, meme sourcing)
before the build.

**Status:** `research=sample_studied`, `audio_identity=unknown`,
`implementation=not_tested` (no AVS-native render yet), `style_approval=pending`.
No reference frames, cartoons, music, fonts-as-identities or branding are
copied — the editing grammar is rebuilt with authored assets.

## Scene grammar (11 beats, 30.0 s)

| # | Window | Beat | Content |
|---|---|---|---|
| 1 | 0.0–0.6 | flash-hook | Finished setup (ENTRY / STOP-LOSS / TARGET + percent) flashes, torn-paper snap to bare white chart |
| 2 | 0.6–3.0 | meme-in | Green-screen pointing meme chroma-keyed bottom-right; swing high/low markers |
| 3 | 3.0–8.0 | fib-build | Fib drawn swing high→low; 0.382 / 0.50 / 0.618 tags; gold 0.50–0.68 band; white swing path |
| 4 | 8.0–11.0 | confluence | Descending trendline; price retraces into fib zone + trendline; support/zone labels |
| 5 | 11.0–15.0 | trade-plan | Confirmation candle circled; gold ENTRY pill; stop line; 100% measured-move arrow; TARGET; position box with TP % + arrow |
| 6 | 15.0–17.8 | notes-card-1 | PDF-style notes card slides in (fib rules), pointer hand |
| 7 | 17.8–23.0 | price-playout | Price plays forward through the golden zone |
| 8 | 23.0–26.0 | notes-card-2 | Notes card returns (entry checklist) |
| 9 | 26.0–28.0 | tp-hit | Candles hit TARGET; percent flashes; white touch arrow |
| 10 | 28.0–29.2 | tilt-3d | Scene tilts into a 3D perspective card as price reverses after TP |
| 11 | 29.2–30.0 | hold-end | Hold; approved outro only if a design system is attached |

## Visual rules

- **White chart**: background `#FFFFFF`, grid `#E9EDF3`, axis `#64748B`.
  Candles keep standard TradingView colors `#26A69A` / `#EF5350`.
- **Exactly two drawing colors**: bullish/brand gold `#D4AF37`,
  bearish/graphite `#11151D`. No third annotation color. Candle colors are
  chart data, not drawings.
- **Drawings inventory** (nothing more): fib levels, the 0.50–0.68 gold
  band, one trendline, swing path, entry/stop/target lines, one position
  box, TP percent + arrow.
- **Monogram**: top-left mini sambanggold logo
  (`website_sam/public/brand/monogram.svg`), ~5% frame width, static, full
  duration, never overlapped by labels (keep-out x < 0.16, y < 0.06).
- **Typography**: bold geometric sans (Geist / Anton family from the
  SAMBANGGOLD design system) for pills, level tags and TP percent; chart
  axis text small sans `#64748B`. Font identities are our own — no
  reference font is claimed.
- **Notes cards**: authored fresh — white card, gold `#D4AF37` header,
  Sam-brand line art, pointer hand. Never the reference's cartoons or a
  pixel copy of its layout.
- **Meme**: licensed/authorized green-screen chart-pointing clip,
  chroma-keyed via `config/effects.json` `chromakey`, bottom-right in the
  0.6–3.0 s window only.
- **Finale**: 3D perspective tilt 28.0–29.2 s, hold to 30.0 s.

## Narration (ElevenLabs, Malay, Sam's speaking style)

Voice: **Adli Halim** (library, ms-MY casual + English code-switching)
unless the user supplies a cloned Sam voice. Style captured from Sam's own
TikTok (ASR'd 2026-12-16): third-person "Sam", short lines, English
trading terms, rhetorical questions. Per-beat lines live in
`recipes.json` shotMap (`narration`), ~90 words total. Captions off by
default — the reference carries none and the VO carries the lesson.

## Education values

Drawing fib on the impulse leg · the 0.50–0.68 golden zone · confluence
(fib + trendline, never fib alone) · wait for candle confirmation · stop
beyond the swing (invalidation) · TP from measured move with visible %
and R:R · take the TP when hit (the 3D finale proves price reversed
immediately after) · saveable notes-card cheat sheet.

## Licensing & hard rules

Only the user's authorized chart media and licensed meme/music assets.
Never execute anything from imported content. One canonical `edit.json`;
HyperFrames for motion/notes-card/3D-tilt, FFmpeg renderer + chromakey,
ElevenLabs TTS, local faster-whisper for verification. Subjective QA
checks stay `unchecked` unless frames were actually inspected.
