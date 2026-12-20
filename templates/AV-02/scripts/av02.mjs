#!/usr/bin/env node
/**
 * AV-02 element CLI - the agent-facing API for this template.
 *
 *   node templates/AV-02/scripts/av02.mjs list [elements|styles|templates|tokens] [--brand b]
 *   node templates/AV-02/scripts/av02.mjs tokens --brand b [--out dir]
 *   node templates/AV-02/scripts/av02.mjs create --brand b --element <id> --params '<json>' [--out dir] [--format 9x16]
 *   node templates/AV-02/scripts/av02.mjs create --brand b --style <preset> [--out dir]     (style preset composition)
 *   node templates/AV-02/scripts/av02.mjs plan --style <preset> [--duration 30] [--format 9x16] [--out dir]
 *   node templates/AV-02/scripts/av02.mjs plan:validate <plan.json>
 *   node templates/AV-02/scripts/av02.mjs validate [--brand b]                              (every element × brand, tokens only)
 *   node templates/AV-02/scripts/av02.mjs export:png  --brand b --element <id> --params '<json>' [--scale 2]
 *   node templates/AV-02/scripts/av02.mjs export:clip --brand b --element <id> --params '<json>' [--alpha]
 *
 * Rendering (png/clip) goes through HyperFrames when it is available; the
 * generated HTML is always written so the render can be retried or done by the
 * agent's own route. Exit codes follow the repo: 0 ok, 2 usage, 3 validation, 4 missing dependency, 5 render failure.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tokensToTheme, validateThemeUsage, readCssTokenFiles } from "../_shared/tokens.mjs";
import { validateElementParams, PARAM_SCHEMAS } from "../elements/params.mjs";
import { generateElement } from "../elements/generate.mjs";
import { styleComposition } from "../styles/compose.mjs";
import { beatPlan, planToMarkdown, validatePlan } from "../planning/plan.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TPL = path.resolve(HERE, "..");
const ROOT = path.resolve(TPL, "..", "..");
const DEFAULT_OUT = "/tmp/opencode/av02-out";

function arg(name, fallback = null) {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : fallback;
}
const flag = (name) => process.argv.includes("--" + name);
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
function fail(message, code) { console.error(`av02: ${message}`); process.exit(code); }

/** Brand tokens: design/<brand>/tokens/*.css when mounted, else brands/<brand>/{tokens,motion}.json. */
function loadTheme(brand) {
  if (!brand) fail("--brand is required", 2);
  const cfg = readJson(path.join(TPL, "av-02.json"));
  const designDir = path.join(ROOT, cfg.knownBrands?.[brand]?.designDir || `design/${brand}`);
  const bundleDir = path.join(ROOT, cfg.brandDirFallback.replace("<brand>", brand));
  if (fs.existsSync(path.join(designDir, "tokens"))) {
    const { vars, files } = readCssTokenFiles(path.join(designDir, "tokens"), [path.join(designDir, "styles.css")]);
    return { theme: tokensToTheme({ brand, cssVars: vars, fps: cfg.fps }), source: files.map(f => path.relative(ROOT, f)) };
  }
  if (fs.existsSync(path.join(bundleDir, "tokens.json"))) {
    const tokens = readJson(path.join(bundleDir, "tokens.json"));
    const motionFile = path.join(bundleDir, "motion.json");
    const motion = fs.existsSync(motionFile) ? readJson(motionFile) : {};
    return { theme: tokensToTheme({ brand, tokens, motion, fps: cfg.fps }), source: [path.relative(ROOT, bundleDir)] };
  }
  fail(`no tokens for brand "${brand}" (looked in ${path.relative(ROOT, designDir)}/tokens and ${path.relative(ROOT, bundleDir)})`, 3);
}

function write(dir, name, text) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
}

function renderRoute() {
  // The binary on PATH is the installed CLI; npx is only the fallback route.
  const direct = spawnSync("hyperframes", ["--version"], { encoding: "utf8", timeout: 20000 });
  if (direct.status === 0) return "hyperframes";
  const hf = spawnSync("npx", ["--no-install", "hyperframes", "--version"], { encoding: "utf8", timeout: 20000 });
  return hf.status === 0 ? "hyperframes-npx" : null;
}

/** The executable + leading args for a render, matching renderRoute(). */
function renderCmd(route) {
  return route === "hyperframes" ? ["hyperframes", []] : ["npx", ["--yes", "hyperframes@0.10.29"]];
}

function list(what, brand) {
  const manifest = readJson(path.join(TPL, "elements", "manifest.json"));
  const styles = readJson(path.join(TPL, "styles", "presets.json"));
  if (what === "elements") return manifest.elements;
  if (what === "styles") return styles.presets;
  if (what === "templates") return fs.readdirSync(path.join(TPL, "layouts")).map(f => ({ id: path.basename(f, ".html"), file: `templates/AV-02/layouts/${f}` }));
  if (what === "tokens") { const { theme, source } = loadTheme(brand); return { source, theme }; }
  fail(`unknown list target "${what}" (elements|styles|templates|tokens)`, 2);
}

function create(opts) {
  const { theme } = loadTheme(opts.brand);
  const outDir = opts.out || DEFAULT_OUT;
  const manifest = readJson(path.join(TPL, "elements", "manifest.json"));
  if (opts.style) {
    const html = styleComposition(opts.style, theme, { format: opts.format });
    const file = write(outDir, `style-${opts.style}-${opts.format}.html`, html);
    return { ok: true, kind: "style", style: opts.style, html: file };
  }
  const params = opts.params ? JSON.parse(opts.params) : {};
  const v = validateElementParams(opts.element, params, manifest);
  if (!v.ok) fail(`${opts.element}: ${v.errors.map(e => `${e.field} ${e.message}`).join("; ")}`, 3);
  const html = generateElement(opts.element, theme, v.params, { format: opts.format });
  const offToken = validateThemeUsage(theme, html.replace(/:root\{[\s\S]*?\}/, ""), { label: opts.element });
  if (offToken.length) fail(`off-token values in ${opts.element}: ${offToken.map(e => `${e.kind} ${e.value}`).join(", ")}`, 3);
  const file = write(outDir, `${opts.element}-${opts.brand}-${opts.format}.html`, html);
  return { ok: true, kind: "element", element: opts.element, html: file, params: v.params };
}

function planFor(styleId, opts = {}) {
  const presets = readJson(path.join(TPL, "styles", "presets.json"));
  const preset = presets.presets.find(p => p.id === styleId);
  if (!preset) fail(`unknown style preset "${styleId}" (known: ${presets.presets.map(p => p.id).join(", ")})`, 2);
  const timing = readJson(path.join(TPL, "contract.json")).timingConstraints;
  const plan = beatPlan(preset, { durationSec: opts.durationSec, fps: 30, format: opts.format, timing });
  if (plan.checks.length) fail(`plan for "${styleId}" has ${plan.checks.length} blocking check(s): ${plan.checks.map(c => `${c.field} ${c.message}`).join("; ")}`, 3);
  return plan;
}

function validateAll(brand) {
  const manifest = readJson(path.join(TPL, "elements", "manifest.json"));
  const { theme } = loadTheme(brand);
  const results = [];
  for (const el of manifest.elements) {
    // Sample params from the schema: required fields get a deterministic value
    // of their declared type, so every element is actually generated.
    const sample = {};
    for (const [field, rule] of Object.entries(PARAM_SCHEMAS[el.id] || {})) {
      if (!rule.required) continue;
      sample[field] = rule.type === "array" ? [1, 2, 3] : rule.type === "number" || rule.type === "integer" ? 1 : "Sample";
    }
    try {
      const v = validateElementParams(el.id, sample, manifest);
      if (!v.ok) { results.push({ element: el.id, ok: false, errors: v.errors }); continue; }
      const html = generateElement(el.id, theme, v.params, { format: "9x16" });
      const off = validateThemeUsage(theme, html.replace(/:root\{[\s\S]*?\}/, ""), { label: `${brand}/${el.id}` });
      results.push({ element: el.id, ok: off.length === 0, offToken: off });
    } catch (e) {
      results.push({ element: el.id, ok: false, reason: e.message });
    }
  }
  return { brand, ok: results.every(r => r.ok), results };
}

const sub = process.argv[2];
try {
  if (sub === "list") console.log(JSON.stringify(list(process.argv[3] || "elements", arg("brand")), null, 2));
  else if (sub === "create") console.log(JSON.stringify(create({ brand: arg("brand"), element: arg("element"), params: arg("params"), style: arg("style"), out: arg("out"), format: arg("format", "9x16") }), null, 2));
  else if (sub === "validate") {
    const brands = arg("brand") ? [arg("brand")] : ["neutral", "demo-alpha", "demo-beta"];
    const out = brands.map(validateAll);
    console.log(JSON.stringify(out, null, 2));
    if (!out.every(o => o.ok)) process.exitCode = 3;
  }
  else if (sub === "plan") {
    const styleId = arg("style");
    if (!styleId) fail("plan needs --style <preset>", 2);
    const plan = planFor(styleId, { durationSec: Number(arg("duration", 30)), format: arg("format", "9x16") });
    const outDir = arg("out");
    const md = outDir ? write(outDir, `plan-${styleId}-${plan.format}.md`, planToMarkdown(plan)) : null;
    if (outDir) write(outDir, `plan-${styleId}-${plan.format}.json`, JSON.stringify(plan, null, 2) + "\n");
    console.log(JSON.stringify({ ok: true, preset: styleId, beats: plan.beats.length, hook: plan.hook.formula, totalFrames: plan.totalFrames, markdown: md }, null, 2));
  }
  else if (sub === "plan:validate") {
    const file = process.argv[3];
    if (!file) fail("plan:validate needs a plan.json path", 2);
    const errors = validatePlan(readJson(file));
    console.log(JSON.stringify({ ok: errors.length === 0, checks: errors }, null, 2));
    if (errors.length) process.exitCode = 3;
  }
  else if (sub === "tokens") { const { theme, source } = loadTheme(arg("brand")); const file = arg("out") ? write(arg("out"), `theme-${theme.brand}.json`, JSON.stringify(theme, null, 2) + "\n") : null; console.log(JSON.stringify({ brand: theme.brand, source, file, gaps: theme.gaps.length }, null, 2)); }
  else if (sub === "export:png" || sub === "export:clip") {
    const made = create({ brand: arg("brand"), element: arg("element"), params: arg("params"), out: arg("out"), format: arg("format", "9x16") });
    const route = renderRoute();
    if (!route) { console.log(JSON.stringify({ ...made, render: "unavailable", reason: "HyperFrames (npx hyperframes) not available; HTML written, render it with the repo's HyperFrames route" }, null, 2)); process.exitCode = 4; }
    else {
      // Each composition renders in its own project dir as index.html:
      // HyperFrames discovers the composition from the directory.
      const outDir = path.dirname(made.html);
      const base = path.basename(made.html, ".html");
      const projDir = path.join(outDir, "render-" + base);
      fs.mkdirSync(projDir, { recursive: true });
      fs.copyFileSync(made.html, path.join(projDir, "index.html"));
      const outFile = path.join(outDir, sub === "export:png" ? `${base}.png` : `${base}.${flag("alpha") ? "mov" : "mp4"}`);
      const [cmd, lead] = renderCmd(route);
      const args = sub === "export:png"
        ? [...lead, "snapshot", projDir, "--at", String(flag("at") ? arg("at") : "1"), "--no-end", "--output", path.join(projDir, "snap")]
        : [...lead, "render", projDir, "--output", outFile, "--quiet", ...(flag("alpha") ? ["--format", "mov"] : [])];
      const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 900000, cwd: projDir });
      const png = sub === "export:png" && fs.existsSync(path.join(projDir, "snap"))
        ? fs.readdirSync(path.join(projDir, "snap")).filter(f => f.endsWith(".png")).sort().map(f => path.join(projDir, "snap", f)).pop() : null;
      const finalPng = png && png !== outFile ? (fs.copyFileSync(png, outFile), outFile) : png;
      console.log(JSON.stringify({ ...made, render: r.status === 0 ? "ok" : "failed", out: sub === "export:png" ? (finalPng || projDir) : outFile, ...(r.status === 0 ? {} : { stderr: (r.stderr || r.stdout || "").slice(-800) }) }, null, 2));
      if (r.status !== 0) process.exitCode = 5;
    }
  }
  else fail("usage: av02.mjs list|create|plan|plan:validate|validate|tokens|export:png|export:clip [options] (see the file header)", 2);
} catch (e) {
  if (e.code && typeof e.code === "number" && ![0, 1].includes(e.code)) fail(e.message, e.code);
  throw e;
}
