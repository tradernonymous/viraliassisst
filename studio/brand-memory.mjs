/**
 * Persistent per-brand editing memory (V3 §9).
 *
 * Stored at <bundleDir>/memory/brand-memory.json inside the normalized brand
 * bundle (repo brands/<id>/ for saved brands, projects/<id>/brands/<id>/ for
 * project imports). Holds ONLY the authorized fields: creative grade for
 * footage, approved assets, intro/outro bookend. Reference typography is
 * never stored here (referenceTextPolicy is a fixed constant).
 *
 * Persistence rules:
 * - A record persists only when explicitly saved with approved=true and an
 *   approval.source. Chat/one-off overrides never touch this file.
 * - Writes are atomic (tmp + rename) and revisioned (auto-increment).
 * - Re-import under a new source revision keeps the record; the lock reports
 *   a source-revision change instead of silently discarding memory.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../scripts/paths.mjs";
import { canonicalJson, sha256 } from "./canonical.mjs";
import { validateAgainstSchema } from "./validate.mjs";

export const MEMORY_FILE = path.join("memory", "brand-memory.json");

function fail(message, code = 3, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

export function sanitizeBrandId(brandId) {
  const id = String(brandId || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-_]*$/.test(id)) throw fail(`invalid brand id "${brandId}"`, 3, { field: "brandId" });
  return id;
}

export function memoryPathFor(bundleDir) {
  return path.join(bundleDir, MEMORY_FILE);
}

export function loadBrandMemory(bundleDir) {
  const file = memoryPathFor(bundleDir);
  if (!fs.existsSync(file)) return null;
  const record = JSON.parse(fs.readFileSync(file, "utf8"));
  const errors = validateAgainstSchema("brand-memory.schema.json", record);
  if (errors.length) throw fail(`brand memory in ${file} is invalid: ${errors.map(e => `${e.field}: ${e.message}`).join("; ")}`, 3);
  return record;
}

/** Locate a brand bundle dir: repo brands/<id>/ first, then a project bundle. */
export function findBrandBundleDir(brandId, { projectDir = null, root = ROOT } = {}) {
  const id = sanitizeBrandId(brandId);
  const repoDir = path.join(root, "brands", id);
  if (fs.existsSync(path.join(repoDir, "brand.json"))) return repoDir;
  const projDir = projectDir ? path.join(projectDir, "brands", id) : null;
  if (projDir && fs.existsSync(path.join(projDir, "brand.json"))) return projDir;
  return repoDir;
}

/**
 * Persist a memory record. Requires approved=true + approval.source for an
 * approved record; pass { propose: true } to store an unapproved draft.
 * Revision is managed here: stored revision = existing revision + 1.
 */
export function saveBrandMemory(bundleDir, record, { propose = false } = {}) {
  const errors = validateAgainstSchema("brand-memory.schema.json", record);
  if (errors.length) throw fail(`brand memory invalid: ${errors.map(e => `${e.field}: ${e.message}`).join("; ")}`, 3);
  const out = { ...record };
  if (propose) {
    out.approved = false;
  } else if (out.approved !== true || !out.approval?.source) {
    throw fail("refusing to persist: brand memory saves require approved=true and approval.source (explicit user approval). Use propose to store an unapproved draft.", 3);
  }
  const existing = fs.existsSync(memoryPathFor(bundleDir)) ? loadBrandMemory(bundleDir) : null;
  out.revision = (existing?.revision || 0) + 1;
  const file = memoryPathFor(bundleDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, canonicalJson(out));
  fs.renameSync(tmp, file);
  return out;
}

/**
 * Resolve the memory block embedded in a brand lock.
 * status: locked | proposed | missing | asset-mismatch | source-changed
 * A missing/mismatched asset never silently falls back: the fallback grade in
 * the record (if any) is reported as the documented approved fallback.
 */
export function resolveBrandMemoryLock(bundleDir, { sourceRevision = null } = {}) {
  const record = loadBrandMemory(bundleDir);
  if (!record) return { status: "missing", revision: null, memoryHash: null, grade: null, bookends: null, assets: null };
  const memoryHash = "sha256:" + sha256(canonicalJson(record));
  const base = {
    revision: record.revision,
    memoryHash,
    grade: record.grade || null,
    bookends: record.bookends || null,
    assets: record.assets || null,
    referenceTextPolicy: record.referenceTextPolicy,
    approved: record.approved === true
  };
  if (record.approved !== true) return { status: "proposed", ...base, note: "unapproved proposal; not applied by renders" };
  const lut = record.grade?.creativeLut;
  if (lut?.path) {
    const lutFile = path.resolve(bundleDir, lut.path);
    if (!fs.existsSync(lutFile)) {
      return { status: "asset-mismatch", ...base, note: `LUT not found: ${lut.path}; use the recorded fallback grade` };
    }
    const actual = "sha256:" + sha256(fs.readFileSync(lutFile));
    const expected = lut.sha256.startsWith("sha256:") ? lut.sha256 : `sha256:${lut.sha256}`;
    if (actual !== expected) {
      return { status: "asset-mismatch", ...base, note: `LUT hash mismatch for ${lut.path}; use the recorded fallback grade` };
    }
  }
  const storedRevision = record.source?.revision ?? null;
  if (sourceRevision !== null && storedRevision !== null && storedRevision !== sourceRevision) {
    return { status: "source-changed", ...base, storedSourceRevision: storedRevision, sourceRevision,
             note: "brand source revision changed since memory approval; memory kept, re-review advised" };
  }
  return { status: "locked", ...base };
}

/** Hash of an approved LUT file (for record authoring). */
export function hashFile(file) {
  return sha256(fs.readFileSync(file));
}
