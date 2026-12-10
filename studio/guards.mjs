/**
 * Path and origin guards for the Studio server. Pure functions over the policy
 * so they can be unit-tested without starting a server.
 */
import fs from "node:fs";
import path from "node:path";

export function makeGuards(policy, root) {
  const allowed = policy.paths.allowedRoots.map(p => path.resolve(root, p));
  const writable = policy.paths.writableRoots.map(p => path.resolve(root, p));

  function assertPathAllowed(input, { write = false } = {}) {
    if (typeof input !== "string" || !input.trim()) throw httpError(400, "path is required");
    if (input.includes("\0")) throw httpError(400, "invalid path");
    const abs = path.resolve(input);
    let real;
    try { real = fs.realpathSync(abs); } catch { real = path.resolve(path.dirname(abs), path.basename(abs)); }
    const roots = write ? writable : allowed;
    const inside = roots.some(rootDir => real === rootDir || real.startsWith(rootDir + path.sep));
    if (!inside) throw httpError(403, `path outside allowed roots: ${abs}`);
    const name = path.basename(real);
    const denied = policy.paths.denyGlobs.some(g => {
      const base = g.replace("**/", "");
      if (base.startsWith("*.")) return name.endsWith(base.slice(1));
      if (base.endsWith("*")) return name.startsWith(base.slice(0, -1));
      return name === base;
    });
    if (denied) throw httpError(403, `path denied by policy: ${name}`);
    return real;
  }

  function assertOrigin(origin, port) {
    if (!origin) return;
    if (!new RegExp(`^http://(127\\.0\\.0\\.1|localhost)(:${port})?$`).test(origin)) throw httpError(403, "cross-origin request rejected");
  }

  return { assertPathAllowed, assertOrigin };
}

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
