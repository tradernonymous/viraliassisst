import test from "node:test";
import assert from "node:assert/strict";
import { canonicalJson, normalizeProduction, validateProduction, compileHandoff, loadTemplate } from "../../studio/compiler.mjs";
import { defaultValues } from "../../studio/options.mjs";

const project = { id: "unit", name: "Unit", sources: [] };

test("canonical JSON sorts keys and ends with a newline", () => {
  const a = canonicalJson({ b: 1, a: { d: 2, c: [3, { z: 1, y: 2 }] } });
  const b = canonicalJson({ a: { c: [3, { y: 2, z: 1 }], d: 2 }, b: 1 });
  assert.equal(a, b);
  assert.ok(a.endsWith("\n"));
  assert.ok(a.indexOf('"a"') < a.indexOf('"b"'));
});

test("the same configuration compiles to the same handoff digest", () => {
  const values = normalizeProduction({ platform: "shorts", template: "AV-01" });
  const one = compileHandoff(project, values);
  const two = compileHandoff(project, values);
  assert.equal(one.digest, two.digest);
  assert.equal(one.files["production.json"].includes(one.digest), true);
});

test("different configurations produce different digests", () => {
  const a = compileHandoff(project, normalizeProduction({ template: "AV-01" }));
  const b = compileHandoff(project, normalizeProduction({ template: "AV-02" }));
  assert.notEqual(a.digest, b.digest);
});

test("explicit choices are never substituted", () => {
  const { production } = compileHandoff(project, normalizeProduction({ template: "AV-01", duration: "45", captions: "none" }));
  assert.equal(production.resolved.duration, "45");
  assert.equal(production.resolved.captions, "none");
});

test("auto choices are resolved with reasons", () => {
  const { production } = compileHandoff(project, normalizeProduction({ platform: "youtube" }));
  assert.equal(production.resolved.aspect, "16x9");
  assert.ok(production.auto.includes("aspect"));
  assert.ok(production.reasons.aspect.includes("16x9"));
});

test("incompatible template and mode are rejected", () => {
  const values = normalizeProduction({ template: "AV-08", mode: "auto-clipper" });
  assert.throws(() => compileHandoff(project, values), /does not support mode/);
});

test("reference modes require a reference", () => {
  const values = normalizeProduction({ templateSource: "reference-first" });
  const errors = validateProduction(values);
  assert.ok(errors.some(e => e.field === "reference"));
});

test("defaults cover every picker", () => {
  const values = defaultValues();
  const [tpl] = Object.keys(values);
  assert.ok(tpl);
  assert.equal(validateProduction(values).length, 0);
});

test("all templates load with contracts and tested formats", () => {
  for (let i = 1; i <= 11; i++) {
    const id = `AV-${String(i).padStart(2, "0")}`;
    const t = loadTemplate(id);
    assert.equal(t.id, id);
    assert.ok(t.formats.filter(f => f.tested).length >= 2);
    assert.ok(t.contract.requiredTreatments.length > 0);
  }
});
