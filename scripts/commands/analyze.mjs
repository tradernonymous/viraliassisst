/**
 * avs analyze <slug> - run cached local analysis stages over the project sources.
 * Stages: probe (Node), asr, scenes, ocr, track, audio, windows (Python workers).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../paths.mjs";
import { cliError, readJson, writeJson } from "../lib.mjs";
import { loadProject, saveProject, projectDir } from "../../studio/project.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";

const PY = path.join(ROOT, "analysis", ".venv", "bin", "python");

function stageList(flags) {
  if (typeof flags.stages === "string") return flags.stages.split(",").map(s => s.trim()).filter(Boolean);
  const base = ["probe", "asr", "scenes", "audio", "track"];
  if (flags.ocr) base.push("ocr");
  if (flags.beats) base.push("beats");
  // video-map composes asr/scenes/ocr/beats itself and adds per-shot pixel
  // measurements; it is only run on request.
  if (flags.map) base.push("video-map");
  return base;
}

function runStage(stage, source, dir, params) {
  if (!fs.existsSync(PY)) throw cliError("analysis venv missing: run `cd analysis && uv sync`", 4);
  const args = ["-m", "avs_analysis", stage, "--input", source.path, "--out", dir,
    "--fingerprint", source.fingerprint || source.path, "--params", JSON.stringify(params)];
  const r = spawnSync(PY, args, { cwd: path.join(ROOT, "analysis"), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw cliError(`could not start analysis worker: ${r.error.message}`, 4);
  if (r.status !== 0) throw cliError(`analysis stage "${stage}" failed: ${(r.stderr || "").trim().slice(-900)}`, 5);
  const last = (r.stdout || "").trim().split("\n").pop();
  let summary;
  try { summary = JSON.parse(last); } catch { throw cliError(`analysis stage "${stage}" returned no JSON summary`, 5); }
  const result = readJson(path.join(dir, stage + ".json"));
  if (result.status === "unavailable") return { ...summary, unavailable: result.error };
  if (result.status !== "ok") throw cliError(`analysis stage "${stage}" reported ${result.status}: ${result.error || ""}`, 5);
  return summary;
}

export async function analyzeCommand(slug, flags = {}) {
  const project = loadProject(slug);
  if (!project.sources.length) throw cliError("project has no media; run `avs ingest` or add sources in Studio", 3);
  const stages = stageList(flags);
  const model = flags.model || "small";
  const threads = Number(flags.threads || Math.max(2, Math.min(6, (await import("node:os")).cpus().length - 2)));
  const outRoot = path.join(projectDir(slug), "analysis");
  const summary = { schemaVersion: 1, generatedAt: new Date().toISOString(), model, stagesRun: stages, sources: {} };

  for (const source of project.sources) {
    if (source.role !== "primary" && source.role !== "supplemental-audio") continue;
    const dir = path.join(outRoot, source.id);
    fs.mkdirSync(dir, { recursive: true });
    const entry = { id: source.id, path: source.path, stages: {}, warnings: [] };

    if (stages.includes("probe")) {
      const probe = await probeMedia(source.path);
      writeJson(path.join(dir, "probe.json"), probe);
      entry.stages.probe = { ok: true, kind: probe.kind, durationSec: probe.durationSec };
    }
    const mediaIsVideo = source.kind === "video";
    if (stages.includes("asr")) entry.stages.asr = runStage("asr", source, dir, { model, threads, force: !!flags.force, language: flags.language || undefined });
    if (stages.includes("scenes") && mediaIsVideo) entry.stages.scenes = runStage("scenes", source, dir, { force: !!flags.force });
    if (stages.includes("audio")) entry.stages.audio = runStage("audio", source, dir, { force: !!flags.force });
    // Beat anchors: always proposed for music sources, or on demand with --beats.
    if (stages.includes("beats") || (source.kind === "audio" && stages.includes("audio"))) {
      entry.stages.beats = runStage("beats", source, dir, { force: !!flags.force, sensitivity: flags.beatSensitivity || undefined });
    }
    if (stages.includes("track") && mediaIsVideo) entry.stages.track = runStage("track", source, dir, { sampleSec: 1.5, force: !!flags.force });
    if (stages.includes("ocr") && mediaIsVideo) entry.stages.ocr = runStage("ocr", source, dir, { sampleSec: 3, maxFrames: 60, force: !!flags.force });
    if (stages.includes("video-map") && mediaIsVideo) {
      entry.stages.videoMap = runStage("video-map", source, dir, { asrModel: model, threads, force: !!flags.force });
      entry.videoMap = path.relative(ROOT, path.join(dir, "video-map.json"));
    }
    if (stages.includes("asr") && fs.existsSync(path.join(dir, "asr.json"))) {
      entry.stages.windows = runStage("windows", source, dir, { transcriptFile: path.join(dir, "asr.json"), force: !!flags.force });
    }
    for (const [stage, value] of Object.entries(entry.stages)) if (value.unavailable) entry.warnings.push(`${stage}: ${value.unavailable}`);
    summary.sources[source.id] = entry;
  }

  writeJson(path.join(outRoot, "summary.json"), summary);
  project.analysis = { model, at: summary.generatedAt, sources: Object.keys(summary.sources) };
  saveProject(project);
  return summary;
}
