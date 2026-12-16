import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { normalizeProduction, resolveProduction, validateProduction, groupProduction } from "../../studio/compiler.mjs";

const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

test("all 15 templates validate and carry V3 director routing", () => {
  for (let i = 1; i <= 15; i++) {
    const id = `AV-${String(i).padStart(2, "0")}`;
    const tpl = read(`templates/${id}/template.json`);
    assert.deepEqual(validateAgainstSchema("template.schema.json", tpl), [], `${id} schema`);
    assert.ok(Array.isArray(tpl.requiredSkills) && tpl.requiredSkills.includes("avs-master-editor"), `${id} requiredSkills`);
    assert.ok(tpl.director?.provenance, `${id} director provenance`);
    const spec = fs.readFileSync(path.join(ROOT, `templates/${id}/style-spec.md`), "utf8");
    assert.ok(spec.length > 400, `${id} style-spec present`);
    assert.ok(!/billsricci/i.test(spec), `${id} style-spec has no stale provisional-direction names`);
  }
});

test("AV-12 is Ezekiel FX with three measured recipes; AV-13 is Munah, not POV", () => {
  const av12 = read("templates/AV-12/recipes.json");
  assert.equal(av12.creator, "@ezekiel_fx");
  assert.deepEqual(av12.recipes.map(r => r.id), ["rapid-contrast", "lyric-perseverance", "before-after-proof"]);
  for (const r of av12.recipes) {
    assert.equal(r.status.research, "sample_studied");
    assert.ok(r.shotMap.length >= 4, `${r.id} shot map`);
    assert.ok(r.audioMap.onsetsSec.length > 0);
    let prev = -1;
    for (const s of r.shotMap) {
      assert.ok(s.startSec > prev, `${r.id} shot starts monotonic`);
      assert.ok(s.endSec > s.startSec);
      prev = s.startSec;
    }
  }
  const lyric = av12.recipes[1];
  assert.match(lyric.music.identification, /Waka Waka/);
  assert.equal(lyric.music.exactSoundIdRemixOffset, "unverified");
  const rapid = av12.recipes[0];
  assert.equal(rapid.text.anchor.x, 0.5);

  const av13 = read("templates/AV-13/recipes.json");
  assert.equal(av13.creator, "@munahrashid");
  assert.deepEqual(av13.recipes.map(r => r.id), ["setup-reaction-proof", "lifestyle-montage", "event-mini-documentary"]);
  assert.ok(av13.recipes[2].shotMap.length >= 50, "documentary candidate map imported");
  const tpl13 = read("templates/AV-13/template.json");
  assert.match(tpl13.name, /Munah Rashid/);
  assert.ok(!/POV/i.test(tpl13.name));
});

test("no Billsricci production references remain", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? (d.name === "node_modules" || d.name === "projects" ? [] : walk(path.join(dir, d.name))) : [path.join(dir, d.name)]);
  const offenders = [];
  for (const f of walk(ROOT)) {
    if (!/\.(md|json|mjs|js|html)$/.test(f)) continue;
    if (f.includes("UPGRADE-V3-TRACKER") || f.endsWith("v3-templates.test.mjs")) continue;
    const txt = fs.readFileSync(f, "utf8");
    if (/billsricci/i.test(txt) && !f.includes("DECISION-RECORD")) offenders.push(f);
  }
  assert.deepEqual(offenders.map(f => path.relative(ROOT, f)), []);
});

test("AV-14 is PlanFomo payoff-counter with measured eyeline recipe, three-input call", () => {
  const tpl = read("templates/AV-14/template.json");
  assert.match(tpl.name, /Payoff Counter/);
  assert.equal(tpl.creator, "@planfomo");
  assert.deepEqual(tpl.recipes, ["payoff-counter"]);
  assert.ok(tpl.requiredSkills.includes("avs-payoff-counter"), "AV-14 routes to its skill");
  const recipes = read("templates/AV-14/recipes.json");
  assert.equal(recipes.creator, "@planfomo");
  assert.equal(recipes.recipes.length, 1);
  const r = recipes.recipes[0];
  assert.equal(r.id, "payoff-counter");
  assert.equal(r.shotMap.length, 8, "reference shot count copied exactly");
  let prev = -1;
  for (const s of r.shotMap) {
    assert.ok(s.startSec > prev, "shot starts monotonic");
    assert.ok(s.endSec > s.startSec);
    assert.match(s.caption, /^\$[0-9,\.]+$/, "counter caption per shot");
    prev = s.startSec;
  }
  assert.ok(Math.abs(r.text.anchor.x - 0.499) < 0.01, "eyeline center x locked");
  assert.equal(r.text.measuredInk1080x1920.centerXPx, 539);
  assert.equal(r.footageRules.noFaces.includes("zero"), true);
  const spec = fs.readFileSync(path.join(ROOT, "templates/AV-14/style-spec.md"), "utf8");
  for (const need of ["reference video", "audio", "assets path", "eyeline", "final-no-audio"]) {
    assert.ok(spec.toLowerCase().includes(need), `style-spec documents ${need}`);
  }
});

test("AV-15 is Fibonacci Golden Zone with a measured 11-beat map and two-color rule", () => {
  const tpl = read("templates/AV-15/template.json");
  assert.match(tpl.name, /Fibonacci Golden Zone/);
  assert.equal(tpl.researchStatus.research, "sample_studied");
  assert.deepEqual(tpl.recipes, ["fib-golden-zone"]);
  assert.ok(tpl.requiredSkills.includes("avs-master-editor"), "AV-15 routes to master editor");
  assert.ok(tpl.requiredSkills.includes("avs-brand"), "AV-15 carries brand");
  assert.equal(tpl.director.provenance.includes("sample-studied"), true);
  const recipes = read("templates/AV-15/recipes.json");
  assert.equal(recipes.recipes.length, 1);
  const r = recipes.recipes[0];
  assert.equal(r.id, "fib-golden-zone");
  assert.equal(r.shotMap.length, 11, "11 measured beats");
  let prev = -1;
  for (const s of r.shotMap) {
    assert.ok(s.startSec > prev, "beat starts monotonic");
    assert.ok(s.endSec > s.startSec);
    assert.ok(s.narration && s.narration.length > 0, "narration per beat");
    prev = s.startSec;
  }
  assert.ok(Math.abs(r.shotMap.at(-1).endSec - 30.0) < 0.001, "30.0s timeline");
  assert.equal(r.palette.drawingBullish, "#D4AF37");
  assert.equal(r.palette.drawingBearish, "#11151D");
  assert.equal(r.palette.chartBackground, "#FFFFFF");
  const spec = fs.readFileSync(path.join(ROOT, "templates/AV-15/style-spec.md"), "utf8");
  for (const need of ["golden zone", "chroma", "adli halim", "white chart", "monogram", "3d"]) {
    assert.ok(spec.toLowerCase().includes(need), `style-spec documents ${need}`);
  }
  const opts = read("config/studio-options.json");
  const flat = JSON.stringify(opts);
  assert.ok(flat.includes("fib-golden-zone") && flat.includes("AV-15"), "studio options expose AV-15");
});

test("Studio intake resolves operation/treatment/recipe with reasons", () => {
  const clip = resolveProduction(normalizeProduction({ template: "AV-06", mode: "auto-clipper" }));
  assert.equal(clip.resolved.operation, "clip");
  assert.equal(clip.resolved.treatment, "template");
  assert.equal(clip.resolved.recipe, "none");
  assert.ok(clip.auto.includes("operation") && clip.auto.includes("treatment"));

  const av12 = resolveProduction(normalizeProduction({ template: "AV-12", mode: "auto-editor" }));
  assert.equal(av12.resolved.operation, "edit");
  assert.equal(av12.resolved.recipe, "rapid-contrast");

  const explicit = resolveProduction(normalizeProduction({ template: "AV-13", mode: "auto-editor", recipe: "lifestyle-montage", operation: "edit", treatment: "template" }));
  assert.equal(explicit.resolved.recipe, "lifestyle-montage");
  assert.ok(!explicit.auto.includes("recipe"));

  assert.throws(() => resolveProduction(normalizeProduction({ template: "AV-12", mode: "auto-editor", recipe: "lifestyle-montage" })), /does not belong/);
  assert.ok(validateProduction(normalizeProduction({ template: "AV-12", mode: "auto-editor", recipe: "lifestyle-montage" })).some(e => e.field === "recipe"));
  assert.ok(validateProduction(normalizeProduction({ template: "AV-06", treatment: "reference" })).some(e => e.field === "reference"));

  const grouped = groupProduction(normalizeProduction({ template: "AV-12", mode: "auto-clipper" }), [{ path: "/tmp/x.mp4", role: "primary", kind: "video" }]);
  assert.equal(grouped.production.operation, "auto");
  assert.deepEqual(validateAgainstSchema("production.schema.json", grouped), []);
});

test("V3 schemas validate well-formed records and reject bad ones", () => {
  const cue = {
    schemaVersion: 1,
    sound: { identification: "unknown", licenseStatus: "unverified" },
    markers: [{ timeSec: 0.5, type: "onset", confidence: "measured" }]
  };
  assert.deepEqual(validateAgainstSchema("music-cue-sheet.schema.json", cue), []);
  const badCue = { schemaVersion: 1, sound: { identification: "invented", licenseStatus: "licensed" }, markers: [] };
  assert.ok(validateAgainstSchema("music-cue-sheet.schema.json", badCue).length > 0);

  const text = { schemaVersion: 1, anchor: { x: 0.5, y: 0.24 }, brandOverride: false };
  assert.deepEqual(validateAgainstSchema("text-style.schema.json", text), []);
  assert.ok(validateAgainstSchema("text-style.schema.json", { schemaVersion: 1, anchor: { x: 2, y: 0.5 } }).length > 0);

  const ref = {
    schemaVersion: 1,
    source: { kind: "file" },
    provenance: { accessedAt: "2026-12-11", usage: "style study" },
    measured: {}, inferred: {},
    shotMap: [{ startSec: 0, endSec: 1, classification: "measured-candidate" }],
    unknowns: ["exact font"]
  };
  assert.deepEqual(validateAgainstSchema("reference.schema.json", ref), []);
});
