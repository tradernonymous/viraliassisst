/**
 * avs preflight / template / brand / reference / cache / studio
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../paths.mjs";
import { cliError, readJson, writeJson } from "../lib.mjs";
import { loadProject, projectDir, createProject, projectExists } from "../../studio/project.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { resolveBrandLock } from "../../engines/adapters/brand.mjs";
import { findBrandBundleDir, loadBrandMemory, saveBrandMemory, resolveBrandMemoryLock } from "../../studio/brand-memory.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";

const cmdOk = (cmd, args = ["--version"]) => spawnSync(cmd, args, { encoding: "utf8" }).status === 0;

export function preflightCommand() {
  const checks = [];
  const add = (id, ok, detail, required = true) => checks.push({ id, status: ok ? "pass" : required ? "fail" : "warn", detail });
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  add("node", nodeMajor >= 22, `node ${process.versions.node} (need >= 22.19)`);
  add("ffmpeg", cmdOk("ffmpeg", ["-version"]), "ffmpeg on PATH");
  add("ffprobe", cmdOk("ffprobe", ["-version"]), "ffprobe on PATH");
  const venv = path.join(ROOT, "analysis", ".venv", "bin", "python");
  add("analysis-venv", fs.existsSync(venv), fs.existsSync(venv) ? "analysis/.venv present" : "run `cd analysis && uv sync`", false);
  add("uv", cmdOk("uv"), "uv on PATH", false);
  add("tesseract", cmdOk("tesseract", ["--version"]), "OCR (optional until OCR stages run)", false);
  add("fpcalc", cmdOk("fpcalc", ["-v"]), "Chromaprint fingerprinting (optional; libchromaprint-tools)", false);
  add("yt-dlp", cmdOk("yt-dlp"), "URL intake (authorized media only)", false);
  add("chrome", cmdOk("google-chrome", ["--version"]) || fs.existsSync("/usr/bin/google-chrome"), "HyperFrames needs a Chrome binary", true);
  add("npx", cmdOk("npx", ["--version"]), "HyperFrames runs through npx", true);
  const total = os.totalmem() / 1024 ** 3;
  const free = os.freemem() / 1024 ** 3;
  add("memory", total >= 7.5, `${total.toFixed(1)} GiB total, ${free.toFixed(1)} GiB free (budget 6 GiB per heavy job)`, false);
  add("cpu", os.cpus().length >= 4, `${os.cpus().length} threads - bounded parallelism`, false);
  const stat = fs.statfsSync(ROOT);
  const freeGb = (stat.bavail * stat.bsize) / 1024 ** 3;
  add("disk", freeGb >= 10, `${freeGb.toFixed(0)} GiB free at ${ROOT}`, true);
  const gpu = spawnSync("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader"], { encoding: "utf8" });
  add("gpu", gpu.status === 0, gpu.status === 0 ? gpu.stdout.trim() + " (optional; CPU is the default)" : "none detected (CPU only)", false);
  const engines = readJson(path.join(ROOT, "config", "engines.json")).engines.map(e => `${e.id}@${e.pin}`);
  return { checks, engines, ok: checks.every(c => c.status !== "fail") };
}

export function templateCommand(action, id) {
  if (action === "list" || !action) {
    const dirs = fs.readdirSync(path.join(ROOT, "templates")).filter(d => /^AV-\d{2}$/.test(d)).sort();
    return dirs.map(d => {
      const t = readJson(path.join(ROOT, "templates", d, "template.json"));
      return { id: t.id, name: t.name, modes: t.modes.join("/"), formats: t.formats.filter(f => f.tested).map(f => f.id).join(",") };
    });
  }
  if (action === "check") {
    const dirs = id ? [id] : fs.readdirSync(path.join(ROOT, "templates")).filter(d => /^AV-\d{2}$/.test(d)).sort();
    const results = [];
    for (const d of dirs) {
      const dir = path.join(ROOT, "templates", d);
      const errors = [];
      const tpl = readJson(path.join(dir, "template.json"));
      errors.push(...validateAgainstSchema("template.schema.json", tpl).map(e => `template.json ${e.field}: ${e.message}`));
      for (const f of ["contract.json", "style-spec.md", "qa.json", "layouts/9x16.html", "layouts/16x9.html"]) {
        if (!fs.existsSync(path.join(dir, f))) errors.push(`missing ${f}`);
      }
      results.push({ template: d, ok: errors.length === 0, errors });
    }
    return results;
  }
  throw cliError(`unknown template action "${action}" (list|check)`, 2);
}

export function brandCommand(args, flags = {}) {
  const [action, kind, ...rest] = args;
  const value = rest.join(" ");
  if (action === "memory") {
    // avs brand memory show|save|propose <brandId> [--from file] [--project slug]
    const sub = kind;
    const brandId = rest.join(" ").trim();
    if (!["show", "save", "propose"].includes(sub) || !brandId) {
      throw cliError("usage: avs brand memory <show|save|propose> <brandId> [--from <file>] [--project <slug>]", 2);
    }
    const pDir = flags.project && projectExists(flags.project) ? projectDir(flags.project) : null;
    const bundleDir = findBrandBundleDir(brandId, { projectDir: pDir });
    if (sub === "show") {
      const record = loadBrandMemory(bundleDir);
      return { ok: true, brandId, bundleDir: path.relative(ROOT, bundleDir), record, lock: resolveBrandMemoryLock(bundleDir) };
    }
    const from = flags.from;
    if (!from) throw cliError(`brand memory ${sub} needs --from <record.json>`, 2);
    const record = readJson(path.resolve(from));
    if (record.brandId !== brandId) throw cliError(`record brandId "${record.brandId}" != "${brandId}"`, 3);
    const saved = saveBrandMemory(bundleDir, record, { propose: sub === "propose" });
    return { ok: true, brandId, revision: saved.revision, approved: saved.approved, bundleDir: path.relative(ROOT, bundleDir) };
  }
  if (action !== "import" || !kind || !["neutral", "saved", "local", "design-md", "tokens", "github", "website"].includes(kind)) {
    throw cliError("usage: avs brand import <neutral|saved|local|design-md|tokens|github|website> <value> --project <slug>", 2);
  }
  const projectSlug = flags.project;
  if (!projectSlug) throw cliError("brand import needs --project <slug>", 2);
  const project = projectExists(projectSlug) ? loadProject(projectSlug) : createProject(projectSlug);
  const lock = resolveBrandLock({ brandSource: kind, brandValue: value, projectDir: projectDir(project.id) });
  writeJson(path.join(projectDir(project.id), "handoff", "brand-lock.json"), lock);
  return { ok: true, project: project.id, brand: lock.brandId, tokenHash: lock.tokenHash, lockDigest: lock.lockDigest, bundleDir: lock.bundleDir, unverifiedAssets: lock.rights.unverified };
}

export async function referenceCommand(args, flags = {}) {
  const projectSlug = flags.project;
  if (!projectSlug) throw cliError("reference analyze needs --project <slug>", 2);
  const project = projectExists(projectSlug) ? loadProject(projectSlug) : createProject(projectSlug);
  const source = args.join(" ").trim();
  if (!source) throw cliError("usage: avs reference analyze <url|path> --project <slug>", 2);
  const refDir = path.join(projectDir(project.id), "references");
  fs.mkdirSync(refDir, { recursive: true });

  let mediaPath = source;
  let provenanceUrl = null;
  if (/^https?:\/\//i.test(source)) {
    provenanceUrl = source;
    const target = path.join(refDir, "source", "%(title)s.%(ext)s");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const r = spawnSync("yt-dlp", ["-o", target, "--no-playlist", source], { encoding: "utf8", timeout: 600000 });
    if (r.status !== 0) throw cliError(`could not fetch reference (authorized access only): ${(r.stderr || "").trim().slice(-500)}`, 4);
    const files = fs.readdirSync(path.dirname(target)).filter(f => !f.endsWith(".part"));
    if (!files.length) throw cliError("yt-dlp produced no file", 4);
    mediaPath = path.join(path.dirname(target), files[0]);
  } else {
    mediaPath = path.resolve(source);
    if (!fs.existsSync(mediaPath)) throw cliError(`reference not found: ${mediaPath}`, 3);
  }

  const probe = await probeMedia(mediaPath);
  const fingerprint = "sha256:" + (await import("node:crypto")).createHash("sha256").update(fs.readFileSync(mediaPath)).digest("hex");
  const cuts = detectCuts(mediaPath);
  const colors = dominantColors(mediaPath);
  const ocr = sampleOcr(mediaPath);
  const shotLens = cuts.length ? cuts.map((t, i) => Number((t - (cuts[i - 1] ?? 0)).toFixed(3))) : [probe.durationSec];
  const style = {
    schemaVersion: 1,
    source: { kind: provenanceUrl ? "url" : "file", value: provenanceUrl || mediaPath, fingerprint },
    provenance: {
      creator: null,
      url: provenanceUrl,
      accessedAt: new Date().toISOString(),
      usage: "style evidence only; no footage, logos, music or assets are copied",
      segments: [`0-${probe.durationSec.toFixed(1)}s`],
      confidence: 0.4
    },
    measured: {
      durationSec: Number(probe.durationSec.toFixed(3)),
      shotCount: Math.max(1, cuts.length + 1),
      avgShotSec: Number((probe.durationSec / Math.max(1, cuts.length + 1)).toFixed(3)),
      cuts,
      colors,
      captionRegions: ocr.captionRegions,
      aspect: probe.streams.find(s => s.kind === "video") ? `${probe.streams.find(s => s.kind === "video").width}x${probe.streams.find(s => s.kind === "video").height}` : "unknown"
    },
    inferred: {
      styleLabels: [],
      pacing: shotLens.length > 3 && probe.durationSec / shotLens.length < 2 ? "fast" : "unknown",
      typography: ocr.detected ? "text detected (see regions)" : null,
      motion: null,
      notes: "Inferences requiring actual sight are left null. A vision-capable coding agent may fill them from the contact sheet."
    },
    brand: null
  };
  const schemaErrors = validateAgainstSchema("reference.schema.json", style);
  writeJson(path.join(refDir, "reference.style.json"), style);
  fs.writeFileSync(path.join(refDir, "findings.md"), findingsMd(style, probe));
  return { ok: schemaErrors.length === 0, file: path.join(refDir, "reference.style.json"), findings: path.join(refDir, "findings.md"), schemaErrors, measured: style.measured };
}

function detectCuts(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "select='gt(scene,0.3)',showinfo", "-an", "-f", "null", "-"], { encoding: "utf8", timeout: 600000 });
  const cuts = [];
  for (const line of (r.stderr || "").split("\n")) {
    const m = line.match(/pts_time:([\d.]+)/);
    if (m) cuts.push(Number(Number(m[1]).toFixed(3)));
  }
  return [...new Set(cuts)].slice(0, 500);
}

function dominantColors(file) {
  // Downscale sampled frames to 1x1 and read raw RGB: each pixel is the frame average.
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-vf", "fps=1/2,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout?.length) return [];
  const counts = new Map();
  for (let i = 0; i + 2 < r.stdout.length; i += 3) {
    const hex = "#" + [r.stdout[i], r.stdout[i + 1], r.stdout[i + 2]].map(x => x.toString(16).padStart(2, "0")).join("");
    counts.set(hex, (counts.get(hex) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([hex]) => hex);
}

function sampleOcr(file) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "avs-ref-"));
  const duration = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" }).stdout) || 0;
  const regions = [];
  let detected = false;
  if (cmdOk("tesseract", ["--version"])) {
    for (const pct of [0.2, 0.5, 0.8]) {
      const png = path.join(tmp, `f${pct}.png`);
      const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", (duration * pct).toFixed(3), "-i", file, "-frames:v", "1", png], { encoding: "utf8" });
      if (r.status !== 0 || !fs.existsSync(png)) continue;
      const t = spawnSync("tesseract", [png, "stdout", "tsv"], { encoding: "utf8", timeout: 120000 });
      for (const line of (t.stdout || "").split("\n").slice(1)) {
        const p = line.split("\t");
        if (p.length < 12) continue;
        const text = p.slice(11).join(" ").trim();
        const conf = Number(p[10]);
        if (!text || conf < 60) continue;
        detected = true;
        regions.push({ atPct: pct, text: text.slice(0, 80), conf: Number((conf / 100).toFixed(2)), x: Number(p[6]), y: Number(p[7]), w: Number(p[8]), h: Number(p[9]) });
      }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return { detected, captionRegions: regions.slice(0, 40) };
}

function findingsMd(style, probe) {
  const m = style.measured;
  return [
    `# Reference findings`,
    "",
    `Source: ${style.source.value}  `,
    `Fingerprint: ${style.source.fingerprint}  `,
    `Duration: ${m.durationSec}s · Aspect: ${m.aspect}  `,
    "",
    "## Measured (objective)",
    "",
    `- Shots: ${m.shotCount} (average ${m.avgShotSec}s)`,
    `- Cut timestamps: ${m.cuts.slice(0, 30).join(", ")}${m.cuts.length > 30 ? " …" : ""}`,
    `- Dominant frame-average colors: ${m.colors.join(", ") || "none"}`,
    `- Text regions detected: ${m.captionRegions.length}`,
    "",
    "## Inferred (subjective)",
    "",
    "- Requires a vision-capable reviewer or the owner. Not generated here.",
    "",
    "## Provenance and use",
    "",
    "- Style evidence only. Do not reuse footage, logos, music or assets.",
    "- The brand overrides reference palette and typography unless the owner authorizes otherwise."
  ].join("\n") + "\n";
}

export function cacheCommand(action, flags = {}) {
  const slug = flags.project;
  if (!slug) throw cliError("cache needs --project <slug>", 2);
  const roots = [path.join(projectDir(slug), "cache"), path.join(projectDir(slug), "analysis")];
  const files = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else files.push({ path: p, size: fs.statSync(p).size, mtimeMs: fs.statSync(p).mtimeMs });
      }
    };
    walk(root);
  }
  const total = files.reduce((n, f) => n + f.size, 0);
  if (action === "status" || !action) {
    return { project: slug, files: files.length, totalBytes: total, totalMb: Number((total / 1024 ** 2).toFixed(1)) };
  }
  if (action === "prune") {
    if (!flags.yes) throw cliError("cache prune deletes generated files; re-run with --yes (originals are never touched)", 3);
    const olderThanDays = Number(flags["older-than"] || 0);
    const cutoff = olderThanDays ? Date.now() - olderThanDays * 86400000 : Infinity;
    let freed = 0, removed = 0;
    for (const f of files) {
      if (f.mtimeMs <= cutoff) { fs.rmSync(f.path, { force: true }); freed += f.size; removed++; }
    }
    return { project: slug, removed, freedMb: Number((freed / 1024 ** 2).toFixed(1)) };
  }
  throw cliError(`unknown cache action "${action}" (status|prune)`, 2);
}

export async function studioCommand(flags = {}) {
  const { startStudio } = await import("../../studio/server.mjs");
  const port = Number(flags.port || 0) || undefined;
  const server = startStudio({ ...(port ? { port } : {}) });
  if (!flags["no-open"]) {
    setTimeout(() => spawnSync("xdg-open", [`http://127.0.0.1:${server.address()?.port || 4317}`]), 400);
  }
  return new Promise(() => {}); // keep running until the user stops it
}
