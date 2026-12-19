/**
 * One-shot generator for each template's template.json, contract.json and qa.json.
 * The emitted JSON is the source of truth; this script only creates missing files
 * so it can never clobber a hand-edited contract.
 * Usage: node scripts/gen-templates.mjs
 *
 * AV-01 through AV-11 were removed. AV-12/13/14/15 are sample-studied and
 * managed manually (they carry measured recipes.json, not generated contracts).
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.mjs";

const T = [];

const FORMATS = [
  { id: "9x16", tested: true },
  { id: "16x9", tested: true },
  { id: "1x1", tested: false },
  { id: "4x5", tested: false }
];

for (const t of T) {
  const dir = path.join(ROOT, "templates", t.id);
  fs.mkdirSync(path.join(dir, "layouts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "previews"), { recursive: true });

  const templateFile = path.join(dir, "template.json");
  if (!fs.existsSync(templateFile)) {
    fs.writeFileSync(templateFile, JSON.stringify({
      schemaVersion: 1,
      id: t.id,
      name: t.name,
      revision: 1,
      modes: t.modes,
      formats: FORMATS,
      capabilities: t.caps,
      defaults: t.defaults,
      primaryFormat: t.defaults.format,
      tags: t.tags
    }, null, 2) + "\n");
  }

  const contractFile = path.join(dir, "contract.json");
  if (!fs.existsSync(contractFile)) {
    fs.writeFileSync(contractFile, JSON.stringify({
      schemaVersion: 1,
      templateId: t.id,
      modes: t.modes,
      requiredTreatments: t.required,
      prohibitedTreatments: t.prohibited,
      assetRoles: t.roles,
      timingConstraints: t.timing,
      brandConstraints: [
        "semantic brand roles are mandatory; do not hardcode a brand palette",
        "unapproved brand assets must not render"
      ],
      references: { styleEvidence: [], note: "Reference studies require recorded provenance; no reference assets are stored in this repository." }
    }, null, 2) + "\n");
  }

  const qaFile = path.join(dir, "qa.json");
  if (!fs.existsSync(qaFile)) {
    fs.writeFileSync(qaFile, JSON.stringify({
      schemaVersion: 1,
      templateId: t.id,
      hardChecks: t.qa,
      forbiddenTreatments: t.prohibited,
      subjectiveChecks: ["pacing", "visual hierarchy", "hook and payoff", "style fidelity"],
      previews: { required: ["9x16", "16x9"], optional: ["1x1", "4x5"] }
    }, null, 2) + "\n");
  }
  console.log("ok", t.id);
}
