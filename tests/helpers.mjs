import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const FIXTURE_DIR = "/tmp/opencode/avs-fixtures";

/** Deterministic, tiny test media generated with FFmpeg. Never committed. */
export function ensureFixture(name = "unit.mp4", { w = 320, h = 180, dur = 4, audio = true } = {}) {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const file = path.join(FIXTURE_DIR, name);
  if (fs.existsSync(file)) return file;
  const args = ["-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", `testsrc2=size=${w}x${h}:rate=30:duration=${dur}`];
  if (audio) args.push("-f", "lavfi", "-i", `sine=frequency=440:duration=${dur}`, "-c:a", "aac", "-shortest");
  args.push("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", file);
  const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error("could not generate fixture: " + r.stderr.slice(-500));
  return file;
}

export function baseEdit(mediaPath, overrides = {}) {
  return {
    schemaVersion: "avs.edit/1",
    project: { id: "unit-test", name: "Unit test", revision: 1 },
    output: {
      width: 320, height: 180, fps: { n: 30, d: 1 },
      videoCodec: "h264", audioCodec: "aac", audioRate: 48000,
      loudness: { targetLufs: -16, truePeakDb: -1.5 }
    },
    media: [{ id: "m1", path: mediaPath, kind: "video", durationSec: 4, streams: [{ kind: "video" }, { kind: "audio" }] }],
    tracks: [{
      id: "main", type: "video", clips: [{
        id: "c1", mediaId: "m1",
        sourceIn: { n: 0, d: 1 }, sourceOut: { n: 2, d: 1 },
        outputStartFrame: 0, durationFrames: 60,
        effects: [{ id: "eq", version: 1, params: { contrast: 1.05 } }]
      }]
    }],
    captions: { style: "kinetic", cues: [{ startFrame: 0, endFrame: 60, text: "hello fixture", words: [{ text: "hello", start: 0, end: 20 }, { text: "fixture", start: 20, end: 60 }] }] },
    audio: { master: { chain: ["compress", "loudnorm"] } },
    render: { engine: "ffmpeg", effectVersions: { eq: 1 } },
    ...overrides
  };
}
