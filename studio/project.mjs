/**
 * Project store: projects/<slug>/ ... Originals are never copied or modified.
 * All project paths are relative to the repository root unless absolute.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT } from "../scripts/paths.mjs";
import { probeMedia } from "../engines/ffmpeg/probe.mjs";

export const PROJECTS_DIR = path.join(ROOT, "projects");
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function assertSlug(slug) {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) {
    throw Object.assign(new Error(`Invalid project slug "${slug}" (lowercase letters, digits, dashes; max 64)`), { code: 3 });
  }
  return slug;
}

export function projectDir(slug) {
  return path.join(PROJECTS_DIR, assertSlug(slug));
}

export function projectExists(slug) {
  return fs.existsSync(path.join(projectDir(slug), "project.json"));
}

export function createProject(slug, { name } = {}) {
  const dir = projectDir(slug);
  if (projectExists(slug)) throw Object.assign(new Error(`Project "${slug}" already exists`), { code: 3 });
  for (const sub of ["media", "analysis", "cache", "edits", "handoff", "renders", "output", "logs"]) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  const project = {
    schemaVersion: 1,
    id: slug,
    name: name || slug,
    createdAt: new Date().toISOString(),
    revision: 1,
    sources: [],
    preset: null
  };
  saveProject(project);
  return project;
}

export function loadProject(slug) {
  const file = path.join(projectDir(slug), "project.json");
  if (!fs.existsSync(file)) throw Object.assign(new Error(`Project "${slug}" not found (run avs init ${slug})`), { code: 3 });
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function saveProject(project) {
  const dir = projectDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "project.json");
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(project, null, 2) + "\n");
  fs.renameSync(tmp, file);
  return project;
}

/** Content fingerprint, cached by (size, mtime) in the project so large media are hashed once. */
export function fingerprintFile(file, project) {
  const st = fs.statSync(file);
  const cached = project?.sources?.find(s => s.path === file && s.size === st.size && s.mtimeMs === st.mtimeMs);
  if (cached?.fingerprint) return cached.fingerprint;
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(file, "r");
  const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
  try {
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) hash.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return "sha256:" + hash.digest("hex");
}

export async function addSource(project, file, role = "primary") {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw Object.assign(new Error(`Media not found: ${abs}`), { code: 3 });
  const st = fs.statSync(abs);
  if (!st.isFile()) throw Object.assign(new Error(`Not a file: ${abs}`), { code: 3 });
  const existing = project.sources.find(s => s.path === abs);
  if (existing) return existing;
  const fingerprint = fingerprintFile(abs, project);
  const probe = await probeMedia(abs);
  const source = {
    id: "m" + String(project.sources.length + 1).padStart(2, "0"),
    path: abs,
    role,
    size: st.size,
    mtimeMs: st.mtimeMs,
    fingerprint,
    kind: probe.kind,
    durationSec: probe.durationSec,
    streams: probe.streams
  };
  project.sources.push(source);
  saveProject(project);
  return source;
}

/** Media manifest for handoff: absolute paths preserved, plus a portable relative map. */
export function mediaManifest(project, { portable = false } = {}) {
  return {
    schemaVersion: 1,
    projectId: project.id,
    generatedAt: new Date().toISOString(),
    portable,
    sources: project.sources.map(s => ({
      id: s.id,
      role: s.role,
      kind: s.kind,
      durationSec: s.durationSec,
      fingerprint: s.fingerprint,
      path: portable ? path.relative(ROOT, s.path) : s.path,
      absolutePath: s.path
    }))
  };
}
