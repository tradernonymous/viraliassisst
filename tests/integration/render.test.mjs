import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { renderEdit } from "../../engines/ffmpeg/render.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

test("renders a playable draft without modifying the source", async () => {
  const media = ensureFixture("integration.mp4", { w: 320, h: 180, dur: 4 });
  const before = sha(media);
  const outFile = "/tmp/opencode/avs-fixtures/integration-out.mp4";
  const receipt = renderEdit(baseEdit(media), {
    outFile,
    workDir: "/tmp/opencode/avs-work",
    draft: true
  });
  assert.ok(fs.existsSync(outFile));
  assert.equal(receipt.durationFrames, 60);
  assert.equal(receipt.captionsRendered, true);
  const probe = await probeMedia(outFile);
  const v = probe.streams.find(s => s.kind === "video");
  const a = probe.streams.find(s => s.kind === "audio");
  assert.equal(v.width, 320);
  assert.equal(v.height, 180);
  assert.ok(probe.durationSec > 1.8 && probe.durationSec < 2.3, `duration ${probe.durationSec}`);
  assert.ok(a, "audio stream present");
  assert.equal(sha(media), before, "source media unchanged");
});
