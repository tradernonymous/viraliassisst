import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { checkBeatMotion, beatsFromShotMap } from "../../engines/ffmpeg/motion-qa.mjs";

/**
 * Motion QA must be able to FAIL. A still image dressed as an "animated" beat
 * has to come back as a fail, and a genuinely moving window as a pass.
 */
const DIR = "/tmp/opencode/avs-motion-qa";
const STILL = `${DIR}/still.mp4`;
const MOVING = `${DIR}/moving.mp4`;

function makeVideos() {
  spawnSync("mkdir", ["-p", DIR]);
  if (!spawnSync("test", ["-f", STILL]).status) return;
  spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
    "-i", "color=c=white:s=320x180:d=6:r=30", "-c:v", "libx264", "-pix_fmt", "yuv420p", STILL]);
  spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
    "-i", "testsrc2=s=320x180:d=6:r=30", "-c:v", "libx264", "-pix_fmt", "yuv420p", MOVING]);
}

test("motion QA: a static frame declared animated fails; a moving window passes", { timeout: 60000 }, () => {
  makeVideos();
  const beats = [{ beat: "build", startSec: 0.5, endSec: 3.0, expect: "animated" }];
  const still = checkBeatMotion(STILL, beats);
  assert.equal(still[0].status, "fail");
  assert.match(still[0].detail, /declared animated but is static/);
  const moving = checkBeatMotion(MOVING, beats);
  assert.equal(moving[0].status, "pass");
});

test("motion QA: a declared hold may move, but never silently counts as an animation check", { timeout: 60000 }, () => {
  makeVideos();
  const hold = checkBeatMotion(MOVING, [{ beat: "hold-end", startSec: 1, endSec: 4, expect: "static" }]);
  assert.ok(["pass", "unchecked"].includes(hold[0].status));
  assert.notEqual(hold[0].status, "fail", "a hold is not a failure");
  const stillHold = checkBeatMotion(STILL, [{ beat: "hold-end", startSec: 1, endSec: 4, expect: "static" }]);
  assert.equal(stillHold[0].status, "pass");
});

test("motion QA: a 0.6 s hook still gets sampled, and an unsampleable window says unchecked", () => {
  const hook = checkBeatMotion(MOVING, [{ beat: "flash-hook", startSec: 0.0, endSec: 0.6, expect: "animated" }]);
  assert.ok(["pass", "fail"].includes(hook[0].status), `hook was actually sampled (${hook[0].status}: ${hook[0].detail})`);
  assert.ok(hook[0].totalFrames >= 4, `0.6 s window yields frames (${hook[0].totalFrames})`);
  const tiny = checkBeatMotion(MOVING, [{ beat: "sliver", startSec: 0.0, endSec: 0.001, expect: "animated" }]);
  assert.equal(tiny[0].status, "unchecked");
  assert.match(tiny[0].detail, /only \d+ frame/);
});

test("motion QA: beats come from the recipe shot map, holds recognised by name", () => {
  const beats = beatsFromShotMap([{ beat: "fib-build", startSec: 3, endSec: 8 }, { beat: "hold-end", startSec: 29.2, endSec: 30 }], { "hold-end": "static" });
  assert.equal(beats[0].expect, "animated");
  assert.equal(beats[1].expect, "static");
});
