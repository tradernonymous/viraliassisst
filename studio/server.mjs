/**
 * AVS Studio local server.
 * Loopback only. No shell. Request input is data: paths are resolved inside an
 * allowlist, bodies are size-limited, and imported content is never executed.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT } from "../scripts/paths.mjs";
import { loadOptions, defaultValues, visiblePickers } from "./options.mjs";
import { compileHandoff, listTemplates, normalizeProduction, validateProduction } from "./compiler.mjs";
import { createProject, loadProject, projectExists, addSource, saveProject, projectDir } from "./project.mjs";
import { probeMedia } from "../engines/ffmpeg/probe.mjs";
import { canonicalJson } from "./canonical.mjs";
import { makeGuards } from "./guards.mjs";

const POLICY = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "policy.json"), "utf8"));
const GUARDS = makeGuards(POLICY, ROOT);
const HOST = HOST_OVERRIDE();
const PORT = Number(process.env.AVS_PORT || POLICY.server.port);
const TOKEN = crypto.randomBytes(24).toString("hex");
const STATIC = new Set(["/", "/index.html", "/studio.css", "/app.js"]);

function HOST_OVERRIDE() {
  // Always loopback; the policy value is advisory and must never be a public bind.
  return "127.0.0.1";
}

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };

function json(res, status, body) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(text);
}

const assertPathAllowed = GUARDS.assertPathAllowed;

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

async function readBody(req) {
  const max = POLICY.server.maxBodyBytes;
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw Object.assign(new Error("request body too large"), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw badRequest("body must be JSON"); }
}

function checkRequest(req) {
  const origin = req.headers.origin;
  if (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
    throw Object.assign(new Error("cross-origin request rejected"), { status: 403 });
  }
  if (req.method === "POST" && req.headers["x-avs-token"] !== TOKEN) {
    throw Object.assign(new Error("missing or invalid session token"), { status: 403 });
  }
}

function serveStatic(res, urlPath) {
  const file = urlPath === "/" ? "index.html" : urlPath.slice(1);
  if (!STATIC.has(urlPath === "/" ? "/" : "/" + file)) return false;
  const full = path.join(ROOT, "studio", file);
  if (!fs.existsSync(full)) return false;
  let html = fs.readFileSync(full, "utf8");
  if (file === "index.html") html = html.replace("__AVS_TOKEN__", TOKEN);
  res.writeHead(200, { "content-type": MIME[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(html);
  return true;
}

function projectFromValues(body) {
  const slug = String(body.slug || "").trim();
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) throw badRequest("project slug: lowercase letters, digits, dashes");
  let project = projectExists(slug) ? loadProject(slug) : createProject(slug);
  return { project, slug };
}

async function ingestSources(project, values) {
  const sources = Array.isArray(values.sources) ? values.sources : [];
  for (const s of sources) {
    const entry = typeof s === "string" ? { path: s, role: "primary" } : s;
    const real = assertPathAllowed(entry.path);
    if (!fs.statSync(real).isFile()) continue;
    await addSource(project, real, entry.role || "primary");
  }
  return project;
}

async function handle(req, res, url) {
  if (req.method === "GET" && STATIC.has(url.pathname)) {
    if (serveStatic(res, url.pathname)) return;
  }

  if (req.method === "GET" && url.pathname === "/api/options") {
    return json(res, 200, {
      token: TOKEN,
      options: loadOptions(),
      defaults: defaultValues(),
      templates: listTemplates().map(t => ({ id: t.id, name: t.name, modes: t.modes, formats: t.formats, capabilities: t.capabilities, defaults: t.defaults })),
      presets: JSON.parse(fs.readFileSync(path.join(ROOT, "config", "presets.json"), "utf8")).presets,
      server: { host: HOST, port: PORT }
    });
  }

  if (req.method === "GET" && url.pathname === "/api/templates") {
    return json(res, 200, listTemplates().map(t => ({ id: t.id, name: t.name, modes: t.modes, formats: t.formats, defaults: t.defaults })));
  }

  if (req.method === "POST" && url.pathname === "/api/validate") {
    const body = await readBody(req);
    const values = normalizeProduction(body.values || {});
    const errors = validateProduction(values);
    const visible = visiblePickers(values).map(p => p.id);
    return json(res, 200, { ok: errors.length === 0, errors, visible });
  }

  if (req.method === "POST" && url.pathname === "/api/plan") {
    const body = await readBody(req);
    const { project } = projectFromValues(body);
    await ingestSources(project, body.values || {});
    const fresh = loadProject(project.id);
    const values = normalizeProduction(body.values || {});
    const errors = validateProduction(values);
    if (errors.length) return json(res, 400, { ok: false, errors });
    const { production } = compileHandoff(fresh, values);
    return json(res, 200, {
      ok: true,
      digest: production.digest,
      requested: production.requested,
      resolved: production.resolved,
      auto: production.auto,
      reasons: production.reasons
    });
  }

  if (req.method === "POST" && url.pathname === "/api/handoff") {
    const body = await readBody(req);
    const { project } = projectFromValues(body);
    await ingestSources(project, body.values || {});
    const fresh = loadProject(project.id);
    const values = normalizeProduction(body.values || {});
    const { files, production } = compileHandoff(fresh, values);
    const dir = path.join(projectDir(project.id), "handoff");
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) {
      if (name.includes("/") || name.includes("\\") || name.startsWith(".")) throw badRequest("invalid handoff filename");
      fs.writeFileSync(path.join(dir, name), content);
    }
    return json(res, 200, {
      ok: true,
      digest: production.digest,
      dir: path.relative(ROOT, dir),
      files: Object.keys(files),
      prompt: files["agent-prompt.md"],
      summary: summarize(production)
    });
  }

  if (req.method === "POST" && url.pathname === "/api/preset") {
    const body = await readBody(req);
    const { project } = projectFromValues(body);
    project.preset = body.values || null;
    saveProject(project);
    return json(res, 200, { ok: true, preset: project.preset });
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/project/")) {
    const slug = decodeURIComponent(url.pathname.slice("/api/project/".length));
    if (!projectExists(slug)) return json(res, 404, { ok: false, error: "project not found" });
    return json(res, 200, { ok: true, project: loadProject(slug) });
  }

  if (req.method === "POST" && url.pathname === "/api/probe") {
    const body = await readBody(req);
    const real = assertPathAllowed(body.path);
    const probe = await probeMedia(real);
    return json(res, 200, { ok: true, probe });
  }

  if (req.method === "POST" && url.pathname === "/api/scan") {
    const body = await readBody(req);
    const dir = assertPathAllowed(body.dir);
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => e.isFile() && POLICY.paths.mediaExtensions.includes(path.extname(e.name).slice(1).toLowerCase()))
      .slice(0, 200)
      .map(e => path.join(dir, e.name));
    return json(res, 200, { ok: true, files: entries });
  }

  return json(res, 404, { ok: false, error: "not found" });
}

function summarize(production) {
  const r = production.resolved;
  return {
    template: r.template, mode: r.mode, aspect: r.aspect, platform: r.platform,
    duration: r.duration, count: r.count, captions: r.captions, reframing: r.reframing,
    grading: r.grading, brand: r.brandSource
  };
}

export function startStudio({ port = PORT } = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      checkRequest(req);
      const url = new URL(req.url, `http://${HOST}:${port}`);
      await handle(req, res, url);
    } catch (err) {
      const status = err.status || (err.code === 3 ? 400 : 500);
      json(res, status, { ok: false, error: err.message || String(err), field: err.field });
    }
  });
  server.listen(port, HOST, () => {
    console.log(`AVS Studio running at http://${HOST}:${port}`);
    console.log(`Session token: ${TOKEN.slice(0, 8)}… (embedded in the page; do not share)`);
  });
  return server;
}

export { TOKEN };
