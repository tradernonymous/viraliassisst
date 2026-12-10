---
name: avs-qa
description: Run the AVS deterministic QA gate on a render, interpret pass/fail/unchecked honestly, apply bounded targeted repairs and produce the delivery package.
---

# avs-qa

**Input:** rendered file + edit.json + project.

**Output:** `output/qa-report.md`, `qa-receipt.json`, package (clip, captions, thumbnails, OTIO, publish.md), final report.

## Steps

1. `avs qa <slug>` (or `--file path`).
2. For each **fail**:
   - output-dimensions/duration/codec → fix the edit or render settings;
   - loudness → fix the audio chain once (never normalize twice);
   - black/freeze → find the cause; declare intentional only with a reason in `qa-exceptions.json`;
   - caption speed → shorten or split cues;
   - brand/template → re-import or re-select.
3. Re-render only what changed; rerun QA. At most two repair rounds.
4. For each **unchecked**: state what a reviewer would need. Do not claim it.
5. `avs package <slug>`.
6. Final report: paths, source ranges, template/brand revisions, engine versions, QA summary, timings, limitations.

## Rules

- Never ship with a required failure.
- Never fake a pass.
- A passing QA does not prove it looks good; it proves the declared properties hold.
