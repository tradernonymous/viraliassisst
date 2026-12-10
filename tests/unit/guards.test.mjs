import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { makeGuards } from "../../studio/guards.mjs";

const policy = JSON.parse(fs.readFileSync(new URL("../../config/policy.json", import.meta.url), "utf8"));
const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const guards = makeGuards(policy, ROOT);

test("an allowed root accepts existing files", () => {
  const file = path.join("/tmp/opencode", "guard-test.txt");
  fs.mkdirSync("/tmp/opencode", { recursive: true });
  fs.writeFileSync(file, "x");
  assert.equal(guards.assertPathAllowed(file), fs.realpathSync(file));
});

test("paths outside the allowlist are rejected", () => {
  assert.throws(() => guards.assertPathAllowed("/etc/passwd"), /outside allowed roots/);
});

test("dotenv and key files are denied even inside an allowed root", () => {
  const dir = "/tmp/opencode/guard-deny";
  fs.mkdirSync(dir, { recursive: true });
  for (const name of [".env", "server.key", "id_rsa"]) {
    const f = path.join(dir, name);
    fs.writeFileSync(f, "secret");
    assert.throws(() => guards.assertPathAllowed(f), /denied by policy/, name);
  }
});

test("writes are restricted to writable roots", () => {
  assert.doesNotThrow(() => guards.assertPathAllowed("/tmp/opencode/x.txt", { write: true }));
  assert.throws(() => guards.assertPathAllowed("/mnt/hdd/storage/projects/viraliassisst/README.md", { write: true }), /outside allowed roots/);
});

test("null bytes and empty paths are rejected", () => {
  assert.throws(() => guards.assertPathAllowed(""), /required/);
  assert.throws(() => guards.assertPathAllowed("/tmp/a\0b"), /invalid/);
});

test("cross-origin requests are rejected", () => {
  assert.doesNotThrow(() => guards.assertOrigin("http://127.0.0.1:4317", 4317));
  assert.doesNotThrow(() => guards.assertOrigin(undefined, 4317));
  assert.throws(() => guards.assertOrigin("https://evil.example", 4317), /cross-origin/);
});
