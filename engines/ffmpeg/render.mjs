import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compileEdit } from "./compile.mjs";
import { requireFfmpeg } from "./probe.mjs";

/**
 * Render a validated edit.json to a file. Originals are only read.
 * @returns receipt object with argv, duration and output path.
 */
export function renderEdit(edit, { outFile, workDir, brandTokens = {}, draft = false, overlayRenders = {} } = {}) {
  requireFfmpeg();
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.mkdirSync(workDir, { recursive: true });
  const compiled = compileEdit(edit, { workDir, brandTokens, draft, overlayRenders });
  fs.writeFileSync(path.join(workDir, "ffmpeg-command.txt"), ["ffmpeg", ...compiled.argv, outFile].join(" ") + "\n");
  fs.writeFileSync(path.join(workDir, "filtergraph.txt"), compiled.filter + "\n");
  const started = Date.now();
  const r = spawnSync("ffmpeg", [...compiled.argv, outFile], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
  const elapsedMs = Date.now() - started;
  if (r.status !== 0) {
    throw Object.assign(new Error(`FFmpeg render failed (${r.status}): ${(r.stderr || "").trim().split("\n").slice(-12).join("\n")}`), {
      code: 5,
      stderr: (r.stderr || "").slice(-8000)
    });
  }
  return {
    schemaVersion: 1,
    output: outFile,
    draft,
    durationFrames: compiled.durationFrames,
    argv: compiled.argv,
    elapsedMs,
    captionsRendered: !!compiled.ass,
    audioSilent: !!compiled.audioIsSilent,
    engine: "ffmpeg"
  };
}
