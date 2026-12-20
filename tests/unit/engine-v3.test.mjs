import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { compileEdit, speedCurveSegments } from "../../engines/ffmpeg/compile.mjs";
import { renderEdit } from "../../engines/ffmpeg/render.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

const media = ensureFixture("engine-v3.mp4", { w: 320, h: 180, dur: 4 });
const OUT = (n) => `/tmp/opencode/avs-fixtures/engine-v3-${n}.mp4`;

function frameMean(file, n) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file,
    "-vf", `select=eq(n\\,${n})`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 24 });
  assert.equal(r.status, 0, r.stderr?.toString());
  const buf = r.stdout;
  assert.ok(buf.length >= 320 * 180, `frame ${n} bytes ${buf.length}`);
  let sum = 0;
  for (const b of buf) sum += b;
  return sum / buf.length;
}

function frameDiff(a, b, n) {
  const grab = (f) => spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", f,
    "-vf", `select=eq(n\\,${n})`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 24 }).stdout;
  const A = grab(a), B = grab(b);
  let sum = 0;
  const len = Math.min(A.length, B.length);
  for (let i = 0; i < len; i++) sum += Math.abs(A[i] - B[i]);
  return sum / len;
}

function clipEdit(mutate) {
  const edit = baseEdit(media);
  mutate(edit.tracks[0].clips[0]);
  return edit;
}

test("speedCurveSegments: cumulative source map is monotonic and frame-exact on output", () => {
  const clip = { id: "c1", durationFrames: 60, sourceIn: { n: 0, d: 1 }, sourceOut: { n: 4, d: 1 }, effects: [],
                 speedCurve: { points: [{ frame: 0, speed: 2 }, { frame: 30, speed: 2 }, { frame: 59, speed: 1 }] } };
  const segs = speedCurveSegments(clip, 30, 4);
  assert.equal(segs.reduce((s, x) => s + x.outFrames, 0), 60);
  assert.equal(segs[0].srcEndFrame - segs[0].srcStartFrame, 60); // 30 out-frames at 2x
  for (let i = 1; i < segs.length; i++) assert.equal(segs[i].srcStartFrame, segs[i - 1].srcEndFrame);
});

test("speedCurveSegments: overflow and freeze conflicts are validation errors", () => {
  const greedy = { id: "c1", durationFrames: 60, effects: [], speedCurve: { points: [{ frame: 0, speed: 4 }, { frame: 59, speed: 4 }] } };
  assert.throws(() => speedCurveSegments(greedy, 30, 4), /needs \d+ source frames/);
  const frozen = { ...greedy, effects: [{ id: "freeze", version: 1 }], speedCurve: { points: [{ frame: 0, speed: 1 }, { frame: 59, speed: 1 }] } };
  assert.throws(() => speedCurveSegments(frozen, 30, 4), /cannot combine with freeze/);
});

test("edit schema accepts speedCurve and rejects non-positive speeds", () => {
  const ok = clipEdit(c => { c.speedCurve = { points: [{ frame: 0, speed: 0.8 }, { frame: 59, speed: 1.4 }] }; });
  assert.deepEqual(validateAgainstSchema("edit.schema.json", ok), []);
  const bad = clipEdit(c => { c.speedCurve = { points: [{ frame: 0, speed: 0 }, { frame: 59, speed: 1 }] }; });
  assert.ok(validateAgainstSchema("edit.schema.json", bad).length > 0);
});

test("rotate keyframes compile to a per-frame expression and change pixels", () => {
  const straight = clipEdit(() => {});
  const spun = clipEdit(c => {
    c.keyframes = [
      { frame: 0, prop: "transform.rotate", value: 0, easing: "linear" },
      { frame: 59, prop: "transform.rotate", value: 30, easing: "linear" }
    ];
  });
  assert.match(compileEdit(spun, { workDir: "/tmp/opencode/avs-compile" }).filter, /rotate='/);
  renderEdit(straight, { outFile: OUT("straight"), workDir: "/tmp/opencode/avs-work", draft: true });
  renderEdit(spun, { outFile: OUT("spun"), workDir: "/tmp/opencode/avs-work", draft: true });
  assert.ok(frameDiff(OUT("straight"), OUT("spun"), 55) > 5, "rotated frame differs");
});

test("opacity keyframes fade pixels to black (actual render)", () => {
  const edit = clipEdit(c => {
    c.keyframes = [
      { frame: 0, prop: "opacity", value: 1, easing: "linear" },
      { frame: 59, prop: "opacity", value: 0, easing: "linear" }
    ];
  });
  // Linear ramps compile to the cheap `fade` filter (V3 upgrade #5); the render
  // assertion below is what proves the pixels still darken.
  assert.match(compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" }).filter, /fade=t=out/);
  const receipt = renderEdit(edit, { outFile: OUT("fade"), workDir: "/tmp/opencode/avs-work", draft: true });
  assert.equal(receipt.durationFrames, 60);
  const start = frameMean(OUT("fade"), 2);
  const end = frameMean(OUT("fade"), 57);
  assert.ok(end < start * 0.35, `opacity fade darkens output (start ${start.toFixed(1)} -> end ${end.toFixed(1)})`);
});

test("speedCurve renders exact frames and a different source position than constant speed", () => {
  const constant = clipEdit(c => { c.sourceOut = { n: 2, d: 1 }; });
  const curved = clipEdit(c => {
    c.sourceOut = { n: 4, d: 1 };
    c.speedCurve = { points: [{ frame: 0, speed: 2 }, { frame: 30, speed: 2 }, { frame: 59, speed: 1 }] };
  });
  const r1 = renderEdit(constant, { outFile: OUT("const"), workDir: "/tmp/opencode/avs-work", draft: true });
  const r2 = renderEdit(curved, { outFile: OUT("curved"), workDir: "/tmp/opencode/avs-work", draft: true });
  assert.equal(r1.durationFrames, 60);
  assert.equal(r2.durationFrames, 60);
  // At output frame 45 the curved clip is ~2.5s into the source; constant ~1.5s.
  assert.ok(frameDiff(OUT("const"), OUT("curved"), 45) > 3, "curved render samples later source frames");
});
