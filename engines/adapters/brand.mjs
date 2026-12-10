/**
 * Universal brand resolver.
 * Sources: neutral | saved | local | design-md | tokens | github | website.
 * Network is used only while importing a remote source; rendering reads the brand lock.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../../scripts/paths.mjs";
import { canonicalJson, sha256 } from "../../studio/canonical.mjs";
import { resolveBrandMemoryLock } from "../../studio/brand-memory.mjs";

const COLOR_RE = /^(#(?:[0-9a-f]{3,8})|rgba?\([^)]*\)|hsla?\([^)]*\))$/i;

export function resolveBrandLock({ brandSource = "neutral", brandValue = "", projectDir }) {
  const source = String(brandSource || "neutral");
  const value = String(brandValue || "").trim();
  if (source === "neutral") return neutralLock();

  if (!value) {
    throw Object.assign(new Error(`Brand source "${source}" needs a location (path, URL or saved id)`), { code: 3, field: "brandValue" });
  }

  let bundle;
  let brandId;
  switch (source) {
    case "saved": {
      // A saved brand may live in the repo (brands/) or inside the project
      // (projects/<id>/brands/, where project-scoped imports land).
      brandId = slugify(value);
      const repoDir = path.join(ROOT, "brands", brandId);
      const projDir = projectDir ? path.join(projectDir, "brands", brandId) : null;
      const dir = fs.existsSync(path.join(repoDir, "brand.json")) || !projDir ? repoDir
        : fs.existsSync(path.join(projDir, "brand.json")) ? projDir : repoDir;
      bundle = readExistingBundle(dir, brandId, source, value);
      break;
    }
    case "local": {
      const dir = path.resolve(value);
      brandId = slugify(path.basename(dir));
      bundle = fromLocalDir(dir, brandId);
      break;
    }
    case "design-md": {
      const file = path.resolve(value);
      brandId = slugify(path.basename(file, path.extname(file)));
      bundle = fromDesignMd(fs.readFileSync(file, "utf8"), brandId, { type: "design-md", value });
      break;
    }
    case "tokens": {
      const file = path.resolve(value);
      brandId = slugify(path.basename(file, path.extname(file)));
      bundle = fromTokens(JSON.parse(fs.readFileSync(file, "utf8")), brandId, { type: "tokens", value });
      break;
    }
    case "github": {
      const repo = parseGithub(value);
      brandId = slugify(repo.split("/")[1]);
      const cacheDir = path.join(ROOT, "projects", path.basename(projectDir || "brand-cache"), "brand-sources", brandId);
      const revision = cloneOrUpdate(repo, cacheDir);
      bundle = fromLocalDir(cacheDir, brandId, { type: "github", value, revision });
      break;
    }
    case "website": {
      const url = new URL(value);
      brandId = slugify(url.hostname.replace(/^www\./, ""));
      const html = fetchText(url.href);
      bundle = fromWebsite(html, brandId, url.href);
      break;
    }
    default:
      throw Object.assign(new Error(`Unknown brand source "${source}"`), { code: 3, field: "brandSource" });
  }

  const projectBrandDir = projectDir ? path.join(projectDir, "brands", brandId) : null;
  const projectHasBundle = !!(projectBrandDir && fs.existsSync(path.join(projectBrandDir, "brand.json")));
  const repoHasBundle = fs.existsSync(path.join(ROOT, "brands", brandId, "brand.json"));
  const bundleDir = projectHasBundle ? projectBrandDir : (repoHasBundle ? path.join(ROOT, "brands", brandId) : (projectBrandDir || path.join(ROOT, "brands", brandId)));
  writeBundle(bundleDir, bundle);
  const lock = makeLock(bundle, bundleDir);
  fs.writeFileSync(path.join(bundleDir, "brand-lock.json"), canonicalJson(lock));
  return lock;
}

function neutralLock() {
  const dir = path.join(ROOT, "brands", "neutral");
  const brand = JSON.parse(fs.readFileSync(path.join(dir, "brand.json"), "utf8"));
  const tokens = JSON.parse(fs.readFileSync(path.join(dir, "tokens.json"), "utf8"));
  return makeLock({
    brandId: "neutral",
    name: brand.name,
    source: { type: "neutral", value: "", revision: null },
    tokens,
    motion: readJsonIfExists(path.join(dir, "motion.json")) || {},
    fonts: [],
    assets: []
  }, dir);
}

function readExistingBundle(dir, brandId, sourceType, value) {
  if (!fs.existsSync(path.join(dir, "brand.json"))) {
    throw Object.assign(new Error(`Saved brand "${brandId}" not found in brands/ (import it first)`), { code: 3, field: "brandValue" });
  }
  return {
    brandId,
    name: readJsonIfExists(path.join(dir, "brand.json"))?.name || brandId,
    source: { type: sourceType, value, revision: readJsonIfExists(path.join(dir, "brand.json"))?.source?.revision || null },
    tokens: readJsonIfExists(path.join(dir, "tokens.json")) || {},
    motion: readJsonIfExists(path.join(dir, "motion.json")) || {},
    fonts: (readJsonIfExists(path.join(dir, "brand.json"))?.fonts) || [],
    assets: (readJsonIfExists(path.join(dir, "asset-manifest.json"))?.assets) || []
  };
}

function fromLocalDir(dir, brandId, source = { type: "local", value: dir, revision: null }) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw Object.assign(new Error(`Brand folder not found: ${dir}`), { code: 3, field: "brandValue" });
  }
  const brandJson = readJsonIfExists(path.join(dir, "brand.json")) || {};
  let tokens = readJsonIfExists(path.join(dir, "tokens.json"));
  if (!tokens) {
    const designMd = path.join(dir, "DESIGN.md");
    if (fs.existsSync(designMd)) tokens = normalizeTokens(parseDesignMd(fs.readFileSync(designMd, "utf8")));
  }
  const fonts = [];
  const assets = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) { walk(p); continue; }
      const rel = path.relative(dir, p);
      if (/\.(ttf|otf|woff2?)$/i.test(entry.name)) fonts.push({ family: path.basename(entry.name, path.extname(entry.name)), file: rel, license: brandJson.fonts?.find(f => f.file === rel)?.license || "unknown" });
      else if (/\.(png|jpe?g|svg|webp|gif|mp3|wav|m4a|ogg|glb|gltf|lottie|json)$/i.test(entry.name) && !/^(brand|tokens|motion|asset-manifest)\.json$/.test(entry.name)) {
        assets.push({ id: slugify(path.basename(rel, path.extname(rel))), type: assetType(entry.name), path: rel, approved: false, rights: "unverified" });
      }
    }
  };
  walk(dir);
  return {
    brandId: brandJson.id || brandId,
    name: brandJson.name || brandId,
    source,
    tokens: normalizeTokens(tokens || {}),
    motion: readJsonIfExists(path.join(dir, "motion.json")) || {},
    fonts,
    assets
  };
}

function fromDesignMd(md, brandId, source) {
  return {
    brandId,
    name: firstHeading(md) || brandId,
    source,
    tokens: normalizeTokens(parseDesignMd(md)),
    motion: {},
    fonts: extractFonts(md),
    assets: []
  };
}

function fromTokens(json, brandId, source) {
  return {
    brandId,
    name: json.name || brandId,
    source,
    tokens: normalizeTokens(json),
    motion: {},
    fonts: [],
    assets: []
  };
}

function fromWebsite(html, brandId, url) {
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join("\n");
  const inline = [...html.matchAll(/style=["']([^"']+)["']/gi)].map(m => m[1]).join("\n");
  const css = styles + "\n" + inline;
  const raw = {};
  for (const m of css.matchAll(/--([a-z0-9-_]+)\s*:\s*([^;}]+)/gi)) raw[m[1]] = m[2].trim();
  const theme = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i);
  if (theme) raw["theme-color"] = theme[1];
  const fonts = [...css.matchAll(/font-family\s*:\s*([^;}]+)/gi)].map(m => m[1].trim().split(",")[0].replace(/["']/g, "").trim());
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim();
  return {
    brandId,
    name: title || brandId,
    source: { type: "website", value: url, revision: null, inferred: true },
    tokens: { ...normalizeTokens(raw), inferred: true },
    motion: {},
    fonts: [...new Set(fonts)].map(family => ({ family, file: null, license: "unknown" })),
    assets: []
  };
}

/** Normalize arbitrary token shapes into the internal semantic model. */
export function normalizeTokens(input) {
  const flat = {};
  flatten(input, "", flat);
  const colors = {};
  const typography = {};
  const radii = {};
  const spacing = {};
  for (const [key, value] of Object.entries(flat)) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const k = key.toLowerCase();
    const v = String(value);
    if (COLOR_RE.test(v.trim())) {
      const role = colorRole(k);
      if (role && !colors[role]) colors[role] = v.trim();
    } else if (/radius/.test(k) && /^\d+(px|rem|em)?$/.test(v)) {
      radii[shortKey(k)] = v;
    } else if (/spacing|gap|padding|margin/.test(k) && /^\d+(px|rem|em)?$/.test(v)) {
      spacing[shortKey(k)] = v;
    } else if (/font[-_]?family|typeface/.test(k)) {
      const role = /heading|display|title/.test(k) ? "headingFamily" : "bodyFamily";
      if (!typography[role]) typography[role] = v.split(",")[0].replace(/["']/g, "").trim();
    }
  }
  const out = { colors, typography, radii, spacing };
  if (input?.motion) out.motion = input.motion;
  return out;
}

function colorRole(key) {
  if (/background|bg|canvas|base/.test(key)) return "background";
  if (/foreground|text|fg|on-|content/.test(key)) return "foreground";
  if (/primary|brand/.test(key)) return "primary";
  if (/accent|highlight/.test(key)) return "accent";
  if (/surface|card|panel/.test(key)) return "surface";
  if (/muted|gray|grey|neutral|subtle/.test(key)) return "muted";
  if (/success|positive/.test(key)) return "success";
  if (/warning|warn/.test(key)) return "warning";
  if (/danger|error|destructive|negative/.test(key)) return "danger";
  return null;
}

function shortKey(key) {
  const parts = key.split(/[.\-_/]/).filter(Boolean);
  return parts[parts.length - 1] || key;
}

function flatten(value, prefix, out) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (v && typeof v === "object" && "$value" in v) flatten(v.$value, prefix ? `${prefix}.${k}` : k, out);
      else flatten(v, prefix ? `${prefix}.${k}` : k, out);
    }
  } else if (value !== undefined) {
    out[prefix] = value;
  }
}

function parseDesignMd(md) {
  const tokens = {};
  const lines = md.split(/\r?\n/);
  let section = "";
  for (const line of lines) {
    const h = line.match(/^#{1,4}\s+(.*)/);
    if (h) { section = h[1].trim(); continue; }
    for (const m of line.matchAll(/(#(?:[0-9a-f]{3,8})\b)/gi)) {
      const before = line.slice(0, m.index).replace(/[*`|:\-â]/g, " ").trim().split(/\s{2,}|\|/).pop().trim();
      const name = slugify(before || section);
      if (name && !tokens[`${section}.${name}`]) tokens[`${section}.${name}`] = m[1];
    }
    for (const m of line.matchAll(/font-family\s*:\s*([^;]+)/gi)) tokens[`typography.${slugify(section)}.font-family`] = m[1].trim();
  }
  return tokens;
}

function extractFonts(md) {
  const fonts = new Set();
  for (const m of md.matchAll(/font-family\s*:\s*([^;\n]+)/gi)) fonts.add(m[1].split(",")[0].replace(/["']/g, "").trim());
  return [...fonts].map(family => ({ family, file: null, license: "unknown" }));
}

function firstHeading(md) {
  return md.match(/^#\s+(.+)/m)?.[1]?.trim();
}

function makeLock(bundle, bundleDir) {
  // Persistent brand editing memory (approved grade/bookends), locked by
  // revision+hash. Missing memory is a normal state; a hash-mismatched or
  // missing LUT asset surfaces as asset-mismatch with the recorded fallback.
  const memory = resolveBrandMemoryLock(bundleDir, { sourceRevision: bundle.source?.revision ?? null });
  const payload = {
    brandId: bundle.brandId,
    name: bundle.name,
    source: bundle.source,
    tokens: bundle.tokens,
    motion: bundle.motion,
    fonts: bundle.fonts,
    assets: bundle.assets,
    memory: { status: memory.status, revision: memory.revision, memoryHash: memory.memoryHash }
  };
  const tokenHash = "sha256:" + sha256(canonicalJson(bundle.tokens));
  const lockDigest = "sha256:" + sha256(canonicalJson(payload));
  return {
    schemaVersion: 1,
    brandId: bundle.brandId,
    name: bundle.name,
    source: bundle.source,
    bundleDir: path.relative(ROOT, bundleDir),
    tokenHash,
    lockDigest,
    fonts: bundle.fonts,
    assets: bundle.assets,
    memory,
    rights: {
      note: "Assets default to approved:false until their license is recorded. Renderer must not use unapproved assets.",
      unverified: bundle.assets.filter(a => !a.approved).length
    },
    resolvedAt: new Date().toISOString()
  };
}

function writeBundle(dir, bundle) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "brand.json"), canonicalJson({
    schemaVersion: 1, id: bundle.brandId, name: bundle.name, source: bundle.source,
    revision: 1, tokensFile: "tokens.json", motionFile: "motion.json",
    assetManifest: "asset-manifest.json", fonts: bundle.fonts
  }));
  fs.writeFileSync(path.join(dir, "tokens.json"), canonicalJson(bundle.tokens));
  fs.writeFileSync(path.join(dir, "motion.json"), canonicalJson(bundle.motion));
  fs.writeFileSync(path.join(dir, "asset-manifest.json"), canonicalJson({ schemaVersion: 1, assets: bundle.assets }));
  copyAssets(dir, bundle, "fonts", /\.(ttf|otf|woff2?)$/i);
  copyAssets(dir, bundle, "logos", /\.(svg|png|jpe?g|webp)$/i);
}

/** Copy the source folder's font/logo files into the bundle so rendering needs no network. */
function copyAssets(bundleDir, bundle, sub, pattern) {
  if (!bundle.source || typeof bundle.source.value !== "string" || !bundle.source.value) return;
  const srcRoot = path.resolve(bundle.source.value);
  if (!fs.existsSync(srcRoot) || !fs.statSync(srcRoot).isDirectory()) return;
  for (const font of bundle.fonts.filter(f => f.file)) {
    const from = path.join(srcRoot, font.file);
    if (fs.existsSync(from)) {
      const to = path.join(bundleDir, "fonts", path.basename(from));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
  for (const asset of bundle.assets.filter(a => pattern.test(a.path || ""))) {
    const from = path.join(srcRoot, asset.path);
    if (fs.existsSync(from)) {
      const to = path.join(bundleDir, "logos", path.basename(from));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
}

function readJsonIfExists(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

function assetType(name) {
  const ext = path.extname(name).toLowerCase();
  if (/\.(png|jpe?g|svg|webp|gif)$/.test(ext)) return "image";
  if (/\.(mp3|wav|m4a|ogg)$/.test(ext)) return "audio";
  if (/\.(glb|gltf)$/.test(ext)) return "3d";
  if (ext === ".json") return "data";
  return "other";
}

function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "brand";
}

function parseGithub(value) {
  const m = String(value).match(/^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
  if (!m) throw Object.assign(new Error(`Not a GitHub repository: ${value}`), { code: 3, field: "brandValue" });
  return `${m[1]}/${m[2]}`;
}

function cloneOrUpdate(repo, dir) {
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  if (fs.existsSync(path.join(dir, ".git"))) {
    const r = spawnSync("git", ["-C", dir, "pull", "--ff-only", "--depth", "1"], { encoding: "utf8" });
    if (r.status !== 0) throw Object.assign(new Error(`git pull failed for ${repo}: ${r.stderr.trim().slice(0, 400)}`), { code: 4 });
  } else {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    const r = spawnSync("git", ["clone", "--depth", "1", `https://github.com/${repo}.git`, dir], { encoding: "utf8" });
    if (r.status !== 0) throw Object.assign(new Error(`git clone failed for ${repo}: ${r.stderr.trim().slice(0, 400)}`), { code: 4 });
  }
  const rev = spawnSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" });
  return rev.status === 0 ? rev.stdout.trim() : null;
}

function fetchText(url) {
  const r = spawnSync("curl", ["-fsSL", "--max-time", "20", url], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) {
    throw Object.assign(new Error(`Could not fetch ${url}: ${(r.stderr || "").trim().slice(0, 300)}`), { code: 4, field: "brandValue" });
  }
  return r.stdout;
}
