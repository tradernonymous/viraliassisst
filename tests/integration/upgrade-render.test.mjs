import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { renderEdit } from "../../engines/ffmpeg/render.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

const PY = path.join(process.cwd(), "analysis", ".venv", "bin", "python");
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** Deterministic click track: a 55 Hz bed with an 1.8 kHz click every 0.5 s (120 BPM). */
function clickTrack(file, dur = 4) {
  if (fs.existsSync(file)) return file;
  const cmd = ["-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i",
    `aevalsrc='if(lt(mod(t,0.5),0.04),0.9*sin(2*PI*1800*t),0.2*sin(2*PI*55*t))':s=44100:d=${dur}`,
    "-c:a", "aac", file];
  const r = spawnSync("ffmpeg", cmd, { encoding: "utf8" });
  if (r.status !== 0) throw new Error("click track failed: " + r.stderr.slice(-400));
  return file;
}

test("beats worker proposes onset candidates and a BPM estimate", () => {
  const dir = "/tmp/opencode/avs-fixtures";
  fs.mkdirSync(dir, { recursive: true });
  const track = clickTrack(path.join(dir, "clicks-120bpm.m4a"));
  const out = path.join(dir, "beats-out");
  fs.rmSync(out, { recursive: true, force: true });

  const r = spawnSync(PY, [
    "-m", "avs_analysis", "beats",
    "--input", track, "--out", out, "--fingerprint", "sha256:test"
  ], { cwd: path.join(process.cwd(), "analysis"), encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  assert.equal(r.status, 0, `worker failed: ${r.stderr?.slice(-800)}`);

  const files = fs.readdirSync(out).filter(f => f.endsWith(".json") && f !== "cache");
  assert.ok(files.length > 0, `result written: ${fs.readdirSync(out).join(", ")}`);
  const result = JSON.parse(fs.readFileSync(path.join(out, files[0]), "utf8"));
  assert.equal(result.status, "ok");
  assert.ok(result.onsets.length >= 4, `onsets: ${result.onsets.length}`);
  // Clicks every 0.5 s -> median inter-onset interval folds to ~120 BPM.
  assert.ok(result.bpm, "bpm estimated");
  assert.ok(result.bpm >= 110 && result.bpm <= 130, `bpm ${result.bpm}`);
  assert.ok(result.notes.some(n => n.includes("Do not force every cut onto a beat")));
});

test("freeze, per-clip mute and audio offsets render correctly", async () => {
  const media = ensureFixture("upgrade.mp4", { w: 320, h: 180, dur: 4 });
  const before = sha(media);

  const edit = baseEdit(media, { audioSource: "preserve" });
  const clip = edit.tracks[0].clips[0];
  clip.effects.push({ id: "freeze", version: 1, params: { frame: 10 } });
  clip.audioPolicy = "mute";
  clip.audioOffsetFrames = 10;
  // audioOffsetFrames > 0 is a delay; keep it inside the clip.
  edit.tracks[0].clips[0].durationFrames = 60;

  const outFile = "/tmp/opencode/avs-fixtures/upgrade-out.mp4";
  const receipt = renderEdit(edit, { outFile, workDir: "/tmp/opencode/avs-work", draft: true });
  assert.ok(fs.existsSync(outFile));
  assert.equal(receipt.durationFrames, 60);

  const probe = await probeMedia(outFile);
  const v = probe.streams.find(s => s.kind === "video");
  const a = probe.streams.find(s => s.kind === "audio");
  assert.equal(v.width, 320);
  assert.ok(a, "audio stream present (silence from mute)");
  assert.ok(probe.durationSec > 1.8 && probe.durationSec < 2.3, `duration ${probe.durationSec}`);
  assert.equal(sha(media), before, "source media unchanged");

  // Muted clip: output audio must be effectively silent.
  const volumedetect = spawnSync("ffmpeg", [
    "-hide_banner", "-nostats", "-i", outFile, "-af", "volumedetect", "-f", "null", "-"
  ], { encoding: "utf8" });
  const mean = /mean_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(volumedetect.stderr);
  assert.ok(mean, "volumedetect parsed");
  assert.ok(Number(mean[1]) <= -60, `muted audio mean_volume ${mean[1]} dB`);
});

test("negative audio offsets (audio leads video) render", async () => {
  const media = ensureFixture("upgrade.mp4", { w: 320, h: 180, dur: 4 });
  const edit = baseEdit(media);
  const clip = edit.tracks[0].clips[0];
  clip.sourceIn = { n: 1, d: 1 };   // start 1 s in, so audio may lead by 15 frames
  clip.audioOffsetFrames = -15;

  const outFile = "/tmp/opencode/avs-fixtures/upgrade-jcut.mp4";
  const receipt = renderEdit(edit, { outFile, workDir: "/tmp/opencode/avs-work", draft: true });
  assert.ok(fs.existsSync(outFile));
  assert.equal(receipt.durationFrames, 60);
  const probe = await probeMedia(outFile);
  assert.ok(probe.streams.some(s => s.kind === "audio"));
});

test("explicit audioSource silent emits no audio stream at all", async () => {
  const media = ensureFixture("upgrade.mp4", { w: 320, h: 180, dur: 4 });
  const edit = baseEdit(media, { audioSource: "silent" });
  const outFile = "/tmp/opencode/avs-fixtures/upgrade-silent.mp4";
  const receipt = renderEdit(edit, { outFile, workDir: "/tmp/opencode/avs-work", draft: true });
  assert.equal(receipt.audioSilent, true);
  const probe = await probeMedia(outFile);
  assert.deepEqual(probe.streams.map(s => s.kind), ["video"], "video only, no audio stream");
});

test("AV-12 9:16 representative 20 s multi-clip output passes QA",
  { timeout: 300000 }, async () => {
    const media = ensureFixture("long.mp4", { w: 320, h: 180, dur: 24, audio: true });
    const slug = `accept-long-${process.pid}`;
    const { createProject, addSource, projectDir, loadProject } = await import("../../studio/project.mjs");
    const { renderCommand, validateCommand } = await import("../../scripts/commands/render.mjs");
    const { qaCommand } = await import("../../scripts/commands/qa.mjs");

    createProject(slug, { name: "Long acceptance" });
    try {
      const project = loadProject(slug);
      await addSource(project, media, "primary");

      const edit = baseEdit(media);
      edit.project.id = slug;
      edit.output.width = 180;
      edit.output.height = 320;
      edit.template = { id: "AV-12", revision: 1, mode: "auto-editor" };
      // 5 × 4 s hard cuts = 20 s output (no xfade: hard cuts are the tested path).
      edit.tracks[0].clips = Array.from({ length: 5 }, (_, i) => ({
        id: `c${i + 1}`, mediaId: "m1",
        sourceIn: { n: i * 4, d: 1 }, sourceOut: { n: i * 4 + 4, d: 1 },
        outputStartFrame: i * 120, durationFrames: 120,
        effects: [{ id: "eq", version: 1, params: { contrast: 1.05 } }]
      }));
      edit.captions.cues = [{ startFrame: 0, endFrame: 120, text: "twenty seconds of accepted output", words: [{ text: "twenty", start: 0, end: 40 }, { text: "seconds", start: 40, end: 80 }, { text: "output", start: 80, end: 120 }] }];
      fs.mkdirSync(path.join(projectDir(slug), "edits"), { recursive: true });
      fs.writeFileSync(path.join(projectDir(slug), "edits", "edit.json"), JSON.stringify(edit, null, 2));

      assert.equal(validateCommand(slug).ok, true);
      const draft = await renderCommand(slug, { draft: true });
      assert.ok(fs.existsSync(draft.output));
      const final = await renderCommand(slug, {});
      assert.equal(final.durationFrames, 600, "20 s at 30 fps");
      const probe = await probeMedia(final.output);
      const v = probe.streams.find(s => s.kind === "video");
      assert.equal(v.width, 180);
      assert.equal(v.height, 320);
      assert.ok(probe.durationSec > 19.5 && probe.durationSec < 20.5, `duration ${probe.durationSec}`);
      assert.ok(probe.streams.some(s => s.kind === "audio"));

      const qa = await qaCommand(slug);
      assert.equal(qa.ok, true, "QA failed: " + qa.failed.join(", "));
    } finally {
      fs.rmSync(projectDir(slug), { recursive: true, force: true });
    }
  });

test("analysis results are cached by fingerprint + stage + params + tool version", () => {
  const dir = "/tmp/opencode/avs-fixtures";
  fs.mkdirSync(dir, { recursive: true });
  const track = clickTrack(path.join(dir, "clicks-120bpm.m4a"));
  const out = path.join(dir, "beats-cache-out");
  fs.rmSync(out, { recursive: true, force: true });

  const run = (extra = []) => spawnSync(PY, [
    "-m", "avs_analysis", "beats",
    "--input", track, "--out", out, "--fingerprint", "sha256:cachetest", ...extra
  ], { cwd: path.join(process.cwd(), "analysis"), encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });

  const read = () => JSON.parse(fs.readFileSync(path.join(out, "beats.json"), "utf8"));

  assert.equal(run().status, 0, "first run computes");
  assert.equal(read().cached, false, "first run computes");

  assert.equal(run().status, 0, "second run ok");
  assert.equal(read().cached, true, "identical fingerprint + params + tool version hits the cache");

  // Changed params must not reuse the old entry.
  assert.equal(run(["--params", JSON.stringify({ sensitivity: 3.0 })]).status, 0);
  assert.equal(read().cached, false, "changed params recompute");

  // The cache key payload contains no brand or template field: brand or
  // template changes can never invalidate (or re-run) source analysis.
  const cacheSource = fs.readFileSync(path.join(process.cwd(), "analysis", "avs_analysis", "cache.py"), "utf8");
  const payloadBlock = cacheSource.slice(cacheSource.indexOf("payload ="), cacheSource.indexOf("sort_keys"));
  const keyFields = ["fingerprint", "stage", "params", "tool"].every(f => payloadBlock.includes(`"${f}"`));
  assert.ok(keyFields, "cache key = fingerprint + stage + params + tool version only");
  assert.ok(!/brand|template/i.test(payloadBlock), "no brand or template in the cache key");
});
