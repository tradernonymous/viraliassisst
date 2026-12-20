import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";
import { ROUTES, probeCapabilities } from "../../studio/compiler.mjs";
import { loadOptions } from "../../studio/options.mjs";
import { probeConcat, renderWithConcat, concatTimelineSupport } from "../../engines/adapters/concat.mjs";
import { probeShotcraft, listShotRecipes } from "../../engines/adapters/shotcraft.mjs";
import { loadEffectRegistry, SUPPORTED_EFFECTS } from "../../engines/ffmpeg/compile.mjs";

const media = ensureFixture();

test("edit schema accepts audioSource, intent and per-clip audio fields", () => {
  const edit = baseEdit(media, {
    audioSource: "silent",
    intent: {
      objective: "viral-montage",
      timing: "music",
      captionMode: "burned",
      audioMode: "music",
      route: "ffmpeg"
    }
  });
  const clip = edit.tracks[0].clips[0];
  clip.audioPolicy = "mute";
  clip.audioOffsetFrames = -15;
  assert.deepEqual(validateAgainstSchema("edit.schema.json", edit), []);
});

test("edit schema rejects invalid intent and audio field values", () => {
  const bad = baseEdit(media, { intent: { objective: "make-it-viral" } });
  assert.ok(validateAgainstSchema("edit.schema.json", bad).length > 0);

  const badPolicy = baseEdit(media);
  badPolicy.tracks[0].clips[0].audioPolicy = "duck";
  assert.ok(validateAgainstSchema("edit.schema.json", badPolicy).length > 0);
});

test("baseline edits without the new fields still validate (backward compatible)", () => {
  assert.deepEqual(validateAgainstSchema("edit.schema.json", baseEdit(media)), []);
});

test("production schema carries objective and timing", () => {
  const production = {
    schemaVersion: 1,
    media: { sources: [{ path: media, role: "primary" }] },
    production: { mode: "auto-editor", platform: "tiktok", aspect: "9x16", duration: "auto", objective: "speech-led" },
    template: { template: "AV-12", templateSource: "builtin" },
    creative: { freedom: "balanced", intensity: "auto", captions: "auto", reframing: "auto", grading: "auto", enhancements: "auto", timing: "speech" },
    brand: { brandSource: "neutral" },
    audio: { audioSource: "preserve", language: "auto", music: "auto", sfx: "auto" },
    delivery: { cta: "none", instructions: "", resources: "standard" }
  };
  assert.deepEqual(validateAgainstSchema("production.schema.json", production), []);
});

test("every objective picker option has a route, and routes declare timing", () => {
  const options = loadOptions();
  const objective = options.groups
    .find(g => g.id === "production").pickers.find(p => p.id === "objective");
  const timing = options.groups
    .find(g => g.id === "creative").pickers.find(p => p.id === "timing");
  assert.ok(objective, "objective picker registered");
  assert.ok(timing, "timing picker registered");
  for (const opt of objective.options) {
    if (opt.id === "auto") continue;
    assert.ok(ROUTES[opt.id], `route for ${opt.id}`);
    assert.ok(timing.options.some(t => t.id === ROUTES[opt.id].timing), `timing ${ROUTES[opt.id].timing} declared`);
    assert.ok(ROUTES[opt.id].primary && ROUTES[opt.id].fallback, "route has primary and fallback");
  }
});

test("template picker lists AV-12 through AV-15", () => {
  const options = loadOptions();
  const tpl = options.groups.find(g => g.id === "template").pickers.find(p => p.id === "template");
  const ids = tpl.options.map(o => o.id);
  for (const id of ["AV-12", "AV-13", "AV-14", "AV-15"]) {
    assert.ok(ids.includes(id), `${id} in picker`);
  }
});

test("capability report is structured, honest and shell-free", () => {
  const caps = probeCapabilities();
  assert.equal(caps.schemaVersion, 1);
  for (const [name, eng] of Object.entries(caps.engines)) {
    assert.ok(["supported", "optional", "planned"].includes(eng.capability), `${name} capability`);
    assert.equal(typeof eng.available, "boolean");
  }
  assert.ok(["supported", "optional", "planned"].includes(caps.external.concat.capability));
  assert.ok(caps.external.concat.license.includes("AGPL"), "concat license recorded");
  assert.equal(caps.external.concat.fallback, "ffmpeg");
  assert.ok(caps.notes.some(n => n.includes("No default path makes a paid or cloud call")));
});

test("concat adapter is probe-only and always falls back to ffmpeg", () => {
  const probe = probeConcat({ bin: "definitely-not-installed-concat-binary" });
  assert.equal(probe.available, false);
  assert.equal(probe.capability, "planned");
  assert.ok(probe.license.includes("AGPL"));
  const result = renderWithConcat({ bin: "definitely-not-installed-concat-binary" });
  assert.equal(result.status, "unavailable");
  assert.equal(result.fallback, "ffmpeg");
  const support = concatTimelineSupport({ tracks: [{ type: "video", clips: [{ transitionIn: { id: "xfade" } }] }] });
  assert.equal(support.trims, "supported");
  assert.ok(support.transitions.startsWith("supported-by-concat"));
});

test("shotcraft adapter returns a structured probe with a clean fallback", () => {
  const probe = probeShotcraft("/nonexistent/video-shotcraft");
  assert.equal(probe.name, "video-shotcraft");
  assert.equal(typeof probe.available, "boolean");
  assert.ok(["supported", "optional", "planned"].includes(probe.capability));
  assert.ok(probe.license.includes("Apache-2.0"));
  assert.equal(probe.fallback, "hyperframes/ffmpeg product shots");
  assert.ok(probe.reason.length > 0);

  const recipes = listShotRecipes("/nonexistent/video-shotcraft");
  assert.ok(["ok", "unavailable"].includes(recipes.status));
  assert.ok(Array.isArray(recipes.recipes));
  if (recipes.status === "unavailable") {
    assert.equal(recipes.fallback, "hyperframes/ffmpeg product shots");
    assert.deepEqual(recipes.recipes, []);
  } else {
    // Installed checkout: every recipe card carries its category and file.
    for (const r of recipes.recipes) {
      assert.ok(r.category && r.id && fs.existsSync(r.file), `recipe card ${r.file}`);
    }
  }
});

test("effect registry carries honest capability flags", () => {
  const registry = loadEffectRegistry(".");
  assert.ok(registry.has("freeze"), "freeze registered");
  assert.ok(SUPPORTED_EFFECTS.has("freeze"), "freeze compiled by ffmpeg");
  for (const [id, entry] of registry) {
    assert.ok(["supported", "optional", "planned"].includes(entry.capability), `${id} capability`);
    // HyperFrames effects are applied at overlay pre-render time by the adapter
    // (motion recipes); anything HyperFrames-side that is NOT wired there must
    // still say so.
    if (entry.engine === "hyperframes") {
      assert.equal(entry.capability, "supported", `${id} is applied by engines/hyperframes/adapter.mjs`);
    }
  }
  assert.equal(registry.get("gsap-timeline").capability, "supported");
});
