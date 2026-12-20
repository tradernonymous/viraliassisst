import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { tokensToTheme, validateThemeUsage } from "../../templates/AV-02/_shared/tokens.mjs";
import { PARAM_SCHEMAS, validateElementParams } from "../../templates/AV-02/elements/params.mjs";
import { generateElement } from "../../templates/AV-02/elements/generate.mjs";
import { styleComposition, loadStylePresets } from "../../templates/AV-02/styles/compose.mjs";

const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

const neutralTheme = () => {
  const brand = "brands/neutral";
  return tokensToTheme({
    brand: "neutral",
    tokens: read(`${brand}/tokens.json`),
    motion: read(`${brand}/motion.json`)
  });
};

test("AV-02 descriptor is schema-valid, V3-routed and registered in the Studio picker", () => {
  const tpl = read("templates/AV-02/template.json");
  assert.deepEqual(validateAgainstSchema("template.schema.json", tpl), []);
  assert.ok(tpl.requiredSkills.includes("avs-master-editor"));
  assert.ok(tpl.director?.provenance);
  assert.equal(tpl.researchStatus.implementation, "not_tested");
  assert.equal(tpl.researchStatus.styleApproval, "pending");
  const spec = fs.readFileSync(path.join(ROOT, "templates/AV-02/style-spec.md"), "utf8");
  assert.ok(spec.length > 400);
  const picker = read("config/studio-options.json").groups
    .find(g => g.id === "template").pickers.find(p => p.id === "template");
  assert.ok(picker.options.some(o => o.id === "AV-02"), "AV-02 in the template picker");
  for (const fmt of ["9x16", "16x9"]) assert.ok(fs.existsSync(path.join(ROOT, `templates/AV-02/layouts/${fmt}.html`)), `${fmt} layout`);
});

test("AV-02 every element generates from tokens only", () => {
  const theme = neutralTheme();
  const manifest = read("templates/AV-02/elements/manifest.json");
  for (const el of manifest.elements) {
    const sample = {};
    for (const [field, rule] of Object.entries(PARAM_SCHEMAS[el.id] || {})) {
      if (!rule.required) continue;
      sample[field] = rule.type === "array" ? [1, 2, 3] : rule.type === "number" || rule.type === "integer" ? 1 : "Sample";
    }
    const v = validateElementParams(el.id, sample, manifest);
    assert.ok(v.ok, `${el.id} params: ${JSON.stringify(v.errors)}`);
    const html = generateElement(el.id, theme, v.params, { format: "9x16" });
    assert.match(html, /window\.__timelines/, `${el.id} is seekable`);
    // The inlined seek helper is real code that mentions `undefined`; only the
    // element's own markup and timeline must have no unresolved value.
    const own = html.replace(/<script>\n\/\*\*[\s\S]*?<\/script>/, "");
    assert.ok(!/undefined|\[object Object\]/.test(own), `${el.id} has no unresolved value`);
    const off = validateThemeUsage(theme, html.replace(/:root\{[\s\S]*?\}/, ""), { label: el.id });
    assert.deepEqual(off, [], `${el.id} uses only tokens`);
  }
});

test("AV-02 style presets are data: every preset composes and names real token roles", () => {
  const theme = neutralTheme();
  const presets = loadStylePresets();
  assert.equal(presets.presets.length, 8);
  for (const p of presets.presets) {
    for (const role of [p.captionStyle?.activeWord, p.captionStyle?.text, p.captionStyle?.backing]) {
      if (!role || role === "none") continue;
      assert.ok(theme.color[role] != null, `${p.id}: caption role "${role}" exists in the theme`);
    }
    const html = styleComposition(p.id, theme, { format: "9x16", durationSec: 5 });
    assert.match(html, new RegExp(`data-composition-id="av02-style-${p.id}"`));
    assert.match(html, /window\.__timelines/);
    const off = validateThemeUsage(theme, html.replace(/:root \{[\s\S]*?\n\}/, ""), { label: p.id });
    assert.deepEqual(off, [], `${p.id} uses only tokens`);
  }
});
