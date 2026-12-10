# References

Reference videos are **style evidence**, never assets to copy.

- Schema: `config/schemas/reference.schema.json`
- Rules: `instructions/reference.md`, skill `skills/avs-reference/SKILL.md`
- Generated records live in `projects/<id>/references/` (gitignored) - `reference.style.json` and `findings.md`.
- The analyzer (`avs reference analyze <url|path> --project <id>`) records provenance, objective measurements (shots, cuts, colors, text regions) and leaves subjective inferences null until a vision-capable reviewer fills them.
- No reference footage, logo, music or asset is stored in this repository.

## Template style corpus

Each template's `contract.json` carries a `references.styleEvidence` array. It is empty by default: adding an entry requires a recorded study (link, date, observations) and the owner's approval. Fidelity claims are limited to what rendered previews show.
