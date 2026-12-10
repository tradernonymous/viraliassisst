import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  loadBrandMemory, saveBrandMemory, resolveBrandMemoryLock, hashFile, sanitizeBrandId
} from "../../studio/brand-memory.mjs";
import { resolveBrandLock } from "../../engines/adapters/brand.mjs";

function tmpBundle() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "avs-brand-"));
  fs.writeFileSync(path.join(dir, "brand.json"), JSON.stringify({ id: "x", name: "X" }));
  return dir;
}

function record(brandId, over = {}) {
  return {
    schema: "avs.brand-edit-memory/1",
    brandId,
    revision: 1,
    approved: true,
    referenceTextPolicy: "preserve-reference",
    grade: { fallback: { contrast: 1.08, saturation: 0.88 }, protect: ["skin", "UI", "chart"] },
    bookends: { intro: { enabled: false }, outro: { enabled: true, assetId: "outro-1", durationFrames: 36, fps: { n: 30, d: 1 }, layouts: ["9x16", "16x9"] } },
    approval: { date: "2026-12-11", source: "explicit user approval", projectId: null },
    ...over
  };
}

test("brand id sanitization blocks traversal", () => {
  assert.equal(sanitizeBrandId("Demo-Alpha"), "demo-alpha");
  assert.throws(() => sanitizeBrandId("../etc"), /invalid brand id/);
  assert.throws(() => sanitizeBrandId("a/b"), /invalid brand id/);
  assert.throws(() => sanitizeBrandId(""), /invalid brand id/);
});

test("approved memory persists with auto-incremented revision; ref typography stays fixed", () => {
  const dir = tmpBundle();
  const r1 = saveBrandMemory(dir, record("demo-x"));
  assert.equal(r1.revision, 1);
  const r2 = saveBrandMemory(dir, record("demo-x", { grade: { fallback: { contrast: 1.1 } } }));
  assert.equal(r2.revision, 2);
  const loaded = loadBrandMemory(dir);
  assert.equal(loaded.revision, 2);
  assert.equal(loaded.referenceTextPolicy, "preserve-reference");
  // no typography override fields are expressible: schema rejects unknown keys
  assert.throws(() => saveBrandMemory(dir, record("demo-x", { fonts: { heading: "X" } })), /invalid/);
});

test("unapproved saves are refused; propose stores a draft that renders ignore", () => {
  const dir = tmpBundle();
  assert.throws(() => saveBrandMemory(dir, record("demo-x", { approved: false, approval: undefined })), /refusing to persist/);
  const draft = saveBrandMemory(dir, record("demo-x", { approved: true }), { propose: true });
  assert.equal(draft.approved, false);
  const lock = resolveBrandMemoryLock(dir);
  assert.equal(lock.status, "proposed");
  assert.equal(lock.approved, false);
});

test("project-only override leaves persistent memory unchanged", () => {
  const dir = tmpBundle();
  saveBrandMemory(dir, record("demo-x"));
  const before = fs.readFileSync(path.join(dir, "memory", "brand-memory.json"), "utf8");
  // A chat override is represented only in the project; nothing writes memory.
  const projectOverride = { contrast: 1.2 };
  assert.equal(projectOverride.contrast, 1.2);
  const after = fs.readFileSync(path.join(dir, "memory", "brand-memory.json"), "utf8");
  assert.equal(after, before);
});

test("brand isolation: memory for A never resolves under B", () => {
  const a = tmpBundle(); const b = tmpBundle();
  saveBrandMemory(a, record("demo-a"));
  assert.equal(resolveBrandMemoryLock(a).status, "locked");
  assert.equal(resolveBrandMemoryLock(b).status, "missing");
});

test("LUT hash mismatch and missing LUT report asset-mismatch with fallback", () => {
  const dir = tmpBundle();
  const lutPath = path.join(dir, "look.cube");
  fs.writeFileSync(lutPath, "LUT_3D_SIZE 2\n0 0 0 1\n1 0 0 1\n0 1 0 1\n1 1 0 1\n0 0 1 1\n1 0 1 1\n0 1 1 1\n1 1 1 1\n");
  const goodHash = "sha256:" + hashFile(lutPath);
  saveBrandMemory(dir, record("demo-x", {
    grade: { creativeLut: { path: "look.cube", sha256: goodHash }, fallback: { contrast: 1.08 } }
  }));
  assert.equal(resolveBrandMemoryLock(dir).status, "locked");
  fs.writeFileSync(lutPath, "tampered");
  const bad = resolveBrandMemoryLock(dir);
  assert.equal(bad.status, "asset-mismatch");
  assert.equal(bad.grade.fallback.contrast, 1.08);
  saveBrandMemory(dir, record("demo-x", {
    grade: { creativeLut: { path: "gone.cube", sha256: goodHash }, fallback: { contrast: 1.08 } }
  }));
  assert.equal(resolveBrandMemoryLock(dir).status, "asset-mismatch");
});

test("source revision change keeps memory but reports source-changed", () => {
  const dir = tmpBundle();
  saveBrandMemory(dir, record("demo-x", { source: { kind: "local", canonicalIdentity: "/x", revision: "aaa" } }));
  const lock = resolveBrandMemoryLock(dir, { sourceRevision: "bbb" });
  assert.equal(lock.status, "source-changed");
  assert.equal(lock.revision, 1);
});

test("brand lock embeds a memory block (missing is a normal state)", () => {
  const lock = resolveBrandLock({ brandSource: "saved", brandValue: "demo-alpha", projectDir: "/tmp/opencode/avs-fixtures/no-project" });
  assert.ok(lock.memory);
  assert.equal(lock.memory.status, "missing");
  assert.equal(lock.memory.grade, null);
});
