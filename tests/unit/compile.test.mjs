import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { compileEdit, validateEdit, loadEffectRegistry } from "../../engines/ffmpeg/compile.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const effects = loadEffectRegistry(ROOT);
const media = ensureFixture();

test("compiles a simple clip to a filtergraph and argv", () => {
  const { argv, filter } = compileEdit(baseEdit(media), { workDir: "/tmp/opencode/avs-compile" });
  assert.match(filter, /\[0:v\]fps=30\/1/);
  assert.match(filter, /scale=320:180/);
  assert.match(filter, /\[vout\]/);
  assert.match(filter, /\[aout\]/);
  assert.ok(argv.includes("-filter_complex"));
  assert.ok(argv.includes("libx264"));
});

test("two clips without transitions concatenate", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips.push({
    id: "c2", mediaId: "m1", sourceIn: { n: 2, d: 1 }, sourceOut: { n: 4, d: 1 },
    outputStartFrame: 60, durationFrames: 60
  });
  const { filter, durationFrames } = compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" });
  assert.equal(durationFrames, 120);
  assert.match(filter, /concat=n=2:v=1:a=0/);
});

test("a transition uses xfade with the right offset", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips.push({
    id: "c2", mediaId: "m1", sourceIn: { n: 2, d: 1 }, sourceOut: { n: 4, d: 1 },
    outputStartFrame: 45, durationFrames: 60,
    transitionIn: { id: "xfade", version: 1, durationFrames: 15, params: { transition: "fade" } }
  });
  const { filter, durationFrames } = compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" });
  assert.match(filter, /xfade=transition=fade:duration=0\.5000:offset=1\.5000/);
  assert.equal(durationFrames, 105);
});

test("keyframed zoom compiles to a time-varying crop", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].keyframes = [
    { frame: 0, prop: "transform.scale", value: 1, easing: "linear" },
    { frame: 30, prop: "transform.scale", value: 1.2, easing: "easeOutCubic" }
  ];
  const { filter } = compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" });
  assert.match(filter, /crop=w='floor/);
  assert.match(filter, /between\(t\*30,0,30\)/);
});

test("semantic validation rejects unknown effects and bad transitions", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].effects = [{ id: "warp-drive", version: 1 }];
  edit.tracks[0].clips.push({
    id: "c2", mediaId: "m1", sourceIn: { n: 2, d: 1 }, sourceOut: { n: 4, d: 1 },
    outputStartFrame: 5, durationFrames: 60,
    transitionIn: { id: "xfade", version: 1, durationFrames: 100 }
  });
  const errors = validateEdit(edit, { effects, mediaExists: () => true });
  assert.ok(errors.some(e => e.includes("warp-drive")));
  assert.ok(errors.some(e => e.includes("starts at frame")));
  assert.ok(errors.some(e => e.includes("shorter than both clips")));
});

test("compile throws on registry effect with no FFmpeg branch instead of dropping silently", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].effects = [{ id: "overlay", version: 1, params: { x: 0, y: 0 } }];
  assert.throws(() => compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" }), /not compiled by FFmpeg engine/);
});

test("atempo compiles without error", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].effects = [{ id: "atempo", version: 1, params: { factor: 1.5 } }];
  const { filter } = compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" });
  assert.match(filter, /atempo=/);
});

test("silenceremove compiles without error", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].effects = [{ id: "silenceremove", version: 1, params: { thresholdDb: -45, minSilenceSec: 0.5, keepSilenceSec: 0.2 } }];
  const { filter } = compileEdit(edit, { workDir: "/tmp/opencode/avs-compile" });
  assert.match(filter, /silenceremove=/);
});

test("validation rejects missing media", () => {
  const edit = baseEdit("/nonexistent/clip.mp4");
  const errors = validateEdit(edit, { effects, mediaExists: (p) => p === "/nonexistent/clip.mp4" });
  assert.ok(errors.some(e => e.includes("file not accessible")) || errors.length === 0);
  const errors2 = validateEdit(edit, { effects, mediaExists: () => false });
  assert.ok(errors2.some(e => e.includes("file not accessible")));
});
