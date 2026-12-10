# QA rules

## Hard checks (blocking)

- Sources unchanged and decodable; manifests schema-valid; engine pins recorded.
- Cuts inside media bounds; transitions non-overlapping.
- Output dimensions, fps, codec, duration as declared; full decode.
- Audio and video stream durations agree (structural sync); caption timings mapped.
- Missing assets or fonts; text bounds, overlap, safe region, reading speed.
- Loudness and true peak within profile.
- Unintended black or frozen frames (declared intentional ones need a reason in `projects/<id>/qa-exceptions.json`).
- Crop/track confidence recorded; low confidence falls back to wide framing.
- Brand token hash and asset revision match the lock.
- Required template components present; rights/provenance fields present.
- No double captions over burned-in subtitles.

## Subjective checks (never faked)

Standalone meaning, visual hierarchy, pacing, hook/payoff, style fidelity, audio comfort.

- A non-vision agent marks them **unchecked**.
- A vision-capable reviewer may inspect sampled frames and contact sheets and must say what it actually looked at.
- The user is the final reviewer for taste.

## Repairs

Bounded: at most two targeted attempts. Repair the cause (boundary, caption length, track fallback, audio chain), re-render only the affected segment when safe, and rerun QA. If it still fails, stop with an actionable receipt - never ship.

## Report

`qa-report.md` (checks with pass/fail/unchecked/intentional and details), `qa-receipt.json`, `render-receipt.json`. Report paths, source ranges, template/brand revisions, engine versions, measured times, and every limitation.
