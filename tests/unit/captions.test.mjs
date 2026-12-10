import test from "node:test";
import assert from "node:assert/strict";
import { buildAss, escapeFilterPath } from "../../engines/ffmpeg/captions.mjs";

const brand = { tokens: { colors: { foreground: "#F5F5F7", accent: "#7DD3FC" }, captions: { fontFamily: "Inter", maxCps: 20 } } };

test("karaoke captions emit per-word \\kf timings", () => {
  const ass = buildAss({
    style: "karaoke",
    cues: [{ startFrame: 0, endFrame: 60, words: [{ text: "hello", start: 0, end: 30 }, { text: "world", start: 30, end: 60 }] }]
  }, { width: 1080, height: 1920, fps: 30, brand });
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /PlayResY: 1920/);
  assert.match(ass, /\{\\kf100\}hello/);
  assert.match(ass, /\{\\kf100\}world/);
});

test("kinetic captions use a fade-in per word", () => {
  const ass = buildAss({
    style: "kinetic",
    cues: [{ startFrame: 0, endFrame: 30, words: [{ text: "pop", start: 0, end: 30 }] }]
  }, { width: 1080, height: 1920, fps: 30, brand });
  assert.match(ass, /\\fad\(70,0\)/);
});

test("style none produces no ASS", () => {
  const ass = buildAss({ style: "none", cues: [{ startFrame: 0, endFrame: 30, text: "x" }] }, { width: 1080, height: 1920, fps: 30, brand });
  assert.equal(ass, null);
});

test("empty cues produce no ASS", () => {
  assert.equal(buildAss({ style: "minimal", cues: [] }, { width: 1080, height: 1920, fps: 30, brand }), null);
});

test("filter paths are escaped for the filtergraph", () => {
  assert.equal(escapeFilterPath("/tmp/a:b/c.ass"), "/tmp/a\\:b/c.ass");
});
