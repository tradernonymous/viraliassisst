import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../../scripts/paths.mjs";
import { compileEdit, validateEdit, validateTiming, loadEffectRegistry, speedCurveSegments } from "../../engines/ffmpeg/compile.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";
import { applyMotion, loadMotionRecipes } from "../../engines/hyperframes/motion.mjs";
import { renderComposition, inlineLocalAssets } from "../../engines/hyperframes/adapter.mjs";

const media = ensureFixture("upgrade10.mp4", { w: 320, h: 180, dur: 4 });
const effects = loadEffectRegistry(ROOT);
const OUT = (n) => `/tmp/opencode/avs-fixtures/u10-${n}.mp4`;
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

function clipEdit(mutate) {
  const edit = baseEdit(media);
  mutate(edit.tracks[0].clips[0], edit);
  return edit;
}

/* ---------- #2 transitions ---------- */

test("transition vocabulary: every enum value is a real FFmpeg xfade transition and compiles", () => {
  const enumValues = read("config/schemas/edit.schema.json").$defs.transition.properties.params.properties.transition.enum;
  const help = spawnSync("ffmpeg", ["-hide_banner", "-h", "filter=xfade"], { encoding: "utf8" }).stdout;
  const supported = new Set([...help.matchAll(/^ {5}(\w+) +\d+/gm)].map(m => m[1]));
  assert.ok(enumValues.length >= 16, `expected expanded vocabulary, got ${enumValues.length}`);
  for (const name of enumValues) assert.ok(supported.has(name), `schema transition "${name}" is not an FFmpeg xfade transition`);
  for (const name of ["wiperight", "wipeup", "circleclose", "pixelize", "squeezeh", "hblur"]) assert.ok(enumValues.includes(name));
  const edit = baseEdit(media);
  edit.tracks[0].clips.push({
    id: "c2", mediaId: "m1", sourceIn: { n: 2, d: 1 }, sourceOut: { n: 4, d: 1 },
    outputStartFrame: 45, durationFrames: 60,
    transitionIn: { id: "xfade", version: 1, durationFrames: 15, params: { transition: "pixelize" } }
  });
  assert.deepEqual(validateAgainstSchema("edit.schema.json", edit), []);
  const { filter } = compileEdit(edit, { workDir: "/tmp/opencode/u10" });
  assert.match(filter, /xfade=transition=pixelize/);
});

/* ---------- #1 / #2 motion recipes + card tilt ---------- */

const stageHtml = (id = "av15") => `<!doctype html><html><body>
<div id="stage" data-composition-id="${id}"><div class="card">x</div><svg><path id="line"/></svg></div>
<script>var tl=gsap.timeline({paused:true});window.__timelines=window.__timelines||{};window.__timelines["${id}"]=tl;</script>
</body></html>`;

test("motion recipes: registry has six supported recipes and they inject into the paused timeline", () => {
  const reg = loadMotionRecipes().recipes;
  for (const id of ["reveal", "slide-in", "draw-path", "count-up", "mask-wipe", "card-tilt"]) {
    assert.ok(reg[id], `recipe ${id} missing`);
    assert.ok(reg[id].code.includes("tl."), `recipe ${id} drives the timeline`);
  }
  const effect = read("config/effects.json").effects.find(e => e.id === "gsap-timeline");
  assert.equal(effect.capability, "supported", "gsap-timeline is no longer 'planned'");

  const html = applyMotion(stageHtml(), [{ recipe: "reveal", target: ".card", atFrame: 9, durationFrames: 15 }], { fps: 30 });
  assert.ok(html.includes("window.__timelines"), "original registration survives");
  assert.ok(html.indexOf("__timelines") < html.lastIndexOf("var root=document.querySelector(\".card\")"), "recipes run after registration");
  assert.match(html, /at=0\.3000,df=15,fps=30/);
  assert.match(html, /"from":"up"/, "recipe defaults merged");
  assert.ok(html.trim().endsWith("</html>"));
});

test("card-tilt is the AV-15 finale move: rotateX/rotateY on the scene, frame-exact", () => {
  const html = applyMotion(stageHtml(), [{ recipe: "card-tilt", target: "#scene", atFrame: 840, durationFrames: 36, params: { tiltX: 14, tiltY: -16 } }], { fps: 30 });
  assert.match(html, /at=28\.0000/);
  assert.match(html, /rotationX:p\.tiltX==null\?14:p\.tiltX/);
  assert.match(html, /"tiltY":-16/, "params reach the tween");
  assert.match(html, /df=36/);
});

test("motion recipes fail loudly: unknown recipe and missing target both throw", () => {
  assert.throws(() => applyMotion(stageHtml(), [{ recipe: "explode" }], { fps: 30 }), /unknown motion recipe "explode"/);
  const html = applyMotion(stageHtml(), [{ recipe: "reveal", target: "#nope" }], { fps: 30 });
  assert.match(html, /throw new Error\('motion target not found: #nope'\)/);
});

test("overlay clips accept motion recipes in the schema and reject unknown ones", () => {
  const withOverlay = (motion) => {
    const e = baseEdit(media);
    e.tracks.push({ id: "ov", type: "overlay", clips: [{ id: "o1", html: "overlays/a.html", outputStartFrame: 0, durationFrames: 30, engine: "hyperframes", motion }] });
    return e;
  };
  assert.deepEqual(validateAgainstSchema("edit.schema.json", withOverlay([{ recipe: "mask-wipe", target: "#card", atFrame: 450 }])), []);
  assert.ok(validateAgainstSchema("edit.schema.json", withOverlay([{ recipe: "explode" }])).length > 0);
  assert.ok(validateAgainstSchema("edit.schema.json", withOverlay([{ recipe: "reveal", bogus: 1 }])).length > 0);
});

test("HyperFrames renders the AV-15 overlay end to end and drives the timeline", { timeout: 900000 }, async (t) => {
  const fs = await import("node:fs");
  const p = path.join(ROOT, "templates", "AV-15", "layouts", "9x16.html");
  const out = "/tmp/opencode/avs-fixtures/av15-hf-overlay.mp4";
  try {
    renderComposition({
      html: inlineLocalAssets(fs.readFileSync(p, "utf8"), path.dirname(p)),
      htmlDir: path.dirname(p),
      outFile: out,
      workDir: "/tmp/opencode/avs-fixtures/hf-av15",
      format: "mp4"
    });
    assert.ok(fs.existsSync(out), "overlay rendered by HyperFrames");
    // A frame inside the notes-card beat must not be a blank grid: the timeline
    // was actually driven (the render would otherwise be static DOM).
    const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-ss", "16", "-i", out,
      "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 26 });
    assert.equal(r.status, 0, r.stderr?.toString());
    const buf = r.stdout;
    let dark = 0;
    for (const b of buf) if (b < 100) dark++;
    assert.ok(dark > buf.length * 0.02, `notes card darkens the frame (${(dark / buf.length * 100).toFixed(1)}% dark pixels)`);
  } finally {
    fs.rmSync("/tmp/opencode/avs-fixtures/hf-av15", { recursive: true, force: true });
  }
});

test("inlineLocalAssets escapes </script> and inlines relative script and stylesheet refs", () => {
  const dir = "/tmp/opencode/avs-fixtures/inline";
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "shared.js"), "window.x=1;// </script>\n");
  fs.writeFileSync(path.join(dir, "s.css"), ".a{color:red}\n");
  const out = inlineLocalAssets('<html><head><link rel="stylesheet" href="s.css"></head><body><script src="shared.js"></script></body></html>', dir);
  assert.ok(out.includes("window.x=1"), "script inlined");
  assert.ok(out.includes("<\\/script>"), "closing tag escaped so the inline script is not truncated");
  assert.ok(out.includes(".a{color:red}"), "stylesheet inlined");
});

/* ---------- #3 timing validator ---------- */

test("timing validator: contract cut grid drift fails, on-grid passes, no contract = no check", () => {
  // cutSec lists every boundary, timeline origin and end included; interior
  // entries are the cuts compared against clip starts.
  const contract = { timingConstraints: { cutSec: [0, 1, 2, 3], toleranceFrames: 1 } };
  const mk = (cuts, durs) => ({ output: { fps: { n: 30, d: 1 } }, tracks: [{ type: "video", clips: cuts.map((f, i) => ({ id: `c${i + 1}`, outputStartFrame: f, durationFrames: durs[i] })) }] });
  const onGrid = mk([0, 30, 60], [30, 30, 30]);
  assert.deepEqual(validateTiming(onGrid, { contract }), []);
  const drifted = mk([0, 35, 50], [35, 15, 40]);
  const errs = validateTiming(drifted, { contract });
  assert.equal(errs.length, 2);
  assert.match(errs[0], /drifts 0\.17s/);
  assert.match(errs[1], /drifts 0\.33s/);
  assert.deepEqual(validateTiming(drifted, { contract: null }), []);
  assert.deepEqual(validateTiming(drifted, { contract: { timingConstraints: { minShotSec: 0.5, maxShotSec: 3 } } }), []);
  const tooShort = baseEdit(media);
  tooShort.tracks[0].clips[0].durationFrames = 6;
  assert.match(validateTiming(tooShort, { contract: { timingConstraints: { minShotSec: 1 } } })[0], /below the contract minimum/);
});

test("timing validator reads the shipped template contracts", () => {
  const av15 = read("templates/AV-15/contract.json");
  assert.deepEqual(av15.timingConstraints.cutSec.slice(0, 3), [0, 0.6, 3.0]);
  const onGrid = baseEdit(media);
  const cuts = av15.timingConstraints.cutSec.slice(1, -1);
  let cursor = 0;
  cuts.forEach((sec, i) => {
    const f = Math.round(sec * 30);
    onGrid.tracks[0].clips.push({ id: `c${i + 2}`, mediaId: "m1", sourceIn: { n: 1, d: 1 }, sourceOut: { n: 2, d: 1 }, outputStartFrame: f, durationFrames: Math.max(2, Math.round((cuts[i + 1] ?? 30) * 30) - f) });
  });
  assert.deepEqual(validateTiming(onGrid, { contract: av15 }), []);
  const av12 = read("templates/AV-12/contract.json");
  assert.ok(av12.timingConstraints.minShotSec > 0);
});

/* ---------- #5 cheap linear opacity ---------- */

test("linear opacity ramps compile to fade; curves keep geq", () => {
  const ramp = clipEdit(c => { c.keyframes = [{ frame: 0, prop: "opacity", value: 0 }, { frame: 30, prop: "opacity", value: 1, easing: "linear" }]; });
  const a = compileEdit(ramp, { workDir: "/tmp/opencode/u10" });
  assert.match(a.filter, /fade=t=in:st=0\.0000:d=1\.0000/);
  assert.doesNotMatch(a.filter, /geq=r=/);
  const out = clipEdit(c => { c.keyframes = [{ frame: 30, prop: "opacity", value: 1 }, { frame: 60, prop: "opacity", value: 0 }]; });
  assert.match(compileEdit(out, { workDir: "/tmp/opencode/u10" }).filter, /fade=t=out:st=1\.0000:d=1\.0000/);
  const curve = clipEdit(c => { c.keyframes = [{ frame: 0, prop: "opacity", value: 0, easing: "easeOutCubic" }, { frame: 59, prop: "opacity", value: 1 }]; });
  const c = compileEdit(curve, { workDir: "/tmp/opencode/u10" });
  assert.match(c.filter, /geq=r=/);
  assert.doesNotMatch(c.filter, /fade=t=/);
});

/* ---------- #7 speed easing ---------- */

test("speedCurve points accept easing and the map stays frame-exact", () => {
  const schema = validateAgainstSchema("edit.schema.json", clipEdit(c => {
    c.speedCurve = { points: [{ frame: 0, speed: 1, easing: "easeOut" }, { frame: 59, speed: 2 }] };
  }));
  assert.deepEqual(schema, []);
  const bad = validateAgainstSchema("edit.schema.json", clipEdit(c => {
    c.speedCurve = { points: [{ frame: 0, speed: 1, easing: "wobble" }, { frame: 59, speed: 2 }] };
  }));
  assert.ok(bad.length > 0, "unknown easing rejected");
  const pts = { id: "c1", durationFrames: 60, effects: [], speedCurve: { points: [{ frame: 0, speed: 1, easing: "easeIn" }, { frame: 59, speed: 2 }] } };
  const eased = speedCurveSegments(pts, 30, 4);
  const linear = speedCurveSegments({ ...pts, speedCurve: { points: [{ frame: 0, speed: 1 }, { frame: 59, speed: 2 }] } }, 30, 4);
  assert.equal(eased.reduce((s, x) => s + x.outFrames, 0), 60);
  assert.notEqual(eased[0].speed, linear[0].speed, "easing changes the first segment's average speed");
});
