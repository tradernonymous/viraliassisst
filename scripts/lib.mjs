import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT } from "./paths.mjs";

export function cliError(message, code = 1, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

/** Parse `--flag value`, `--flag=value`, `--bool` into { _, flags }. */
export function parseArgs(argv) {
  const _ = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) { flags[a.slice(2, eq)] = a.slice(eq + 1); continue; }
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) { flags[key] = true; continue; }
      flags[key] = next; i++;
    } else {
      _.push(a);
    }
  }
  return { _, flags };
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

export function runId(projectId, operation) {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `${projectId || "global"}-${operation}-${stamp}-${crypto.randomBytes(3).toString("hex")}`;
}

/** Execute an operation and always write a structured receipt under projects/<id>/logs. */
export async function withReceipt(project, operation, fn) {
  const id = runId(project?.id, operation);
  const receipt = {
    schemaVersion: 1,
    runId: id,
    operation,
    projectId: project?.id || null,
    status: "failed",
    exitCode: 1,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    engines: {},
    inputs: {},
    outputs: [],
    checks: [],
    error: null,
    metrics: {}
  };
  try {
    const result = await fn(receipt);
    receipt.status = "ok";
    receipt.exitCode = 0;
    return result;
  } catch (err) {
    receipt.status = "failed";
    receipt.exitCode = err.code || 1;
    receipt.error = { message: err.message || String(err), code: err.code || 1 };
    throw err;
  } finally {
    receipt.finishedAt = new Date().toISOString();
    if (project?.id) {
      const dir = path.join(ROOT, "projects", project.id, "logs");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, id + ".json"), JSON.stringify(receipt, null, 2) + "\n");
    }
  }
}

export function print(value) {
  if (typeof value === "string") console.log(value);
  else console.log(JSON.stringify(value, null, 2));
}
