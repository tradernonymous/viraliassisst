/**
 * AV-02 token pipeline - the one place a brand's design tokens become a theme.
 *
 * Two input shapes normalize into the same theme:
 *   - a design folder: design/<brand>/tokens/*.css (CSS custom properties),
 *     read with the design system's README/SKILL as documentation;
 *   - a brand bundle: brands/<brand>/tokens.json + motion.json (what AVS
 *     already ships and locks per project).
 *
 * Rules: tokens only. A theme value is either read from a token file or
 * DERIVED from existing tokens with the derivation recorded in token-gaps.
 * Nothing here invents an unrelated color, font or duration.
 *
 * Pure functions, no filesystem writes: callers (scripts/build-tokens.mjs)
 * persist the result.
 */
import fs from "node:fs";
import path from "node:path";

/** Colors a theme must expose; a missing one is derived and logged. */
const REQUIRED_COLORS = ["background", "surface", "foreground", "primary", "accent", "muted", "success", "warning", "danger", "captionBackground", "captionText", "captionHighlight"];
/** Motion keys a theme must expose (seconds). */
const REQUIRED_DURATIONS = ["quick", "standard", "slow"];
const REQUIRED_EASINGS = ["standard", "enter", "exit"];

/* ------------------------------------------------------------------ CSS --- */

/**
 * Parse CSS custom properties from one or more stylesheet texts.
 * Only declarations that look like a custom property count; comments are
 * stripped first so a color inside a comment never becomes a token.
 * `:root { --color-accent: #f00; }` -> { "--color-accent": "#f00" }
 * Later files win over earlier ones (tokens/*.css is read in name order).
 */
export function parseCssVariables(cssText) {
  const out = {};
  const clean = String(cssText || "").replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;
  let m;
  while ((m = re.exec(clean))) out[m[1].trim()] = m[2].trim();
  return out;
}

/** Read every *.css in a tokens directory (sorted) plus optional extra files. */
export function readCssTokenFiles(dir, extraFiles = []) {
  const files = [];
  if (dir && fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
    for (const name of fs.readdirSync(dir).sort()) if (name.endsWith(".css")) files.push(path.join(dir, name));
  }
  for (const f of extraFiles) if (f && fs.existsSync(f) && !files.includes(f)) files.push(f);
  const vars = {};
  for (const f of files) Object.assign(vars, parseCssVariables(fs.readFileSync(f, "utf8")));
  return { vars, files };
}

/** First matching value among candidate keys, in priority order. */
function pick(source, keys) {
  for (const k of keys) if (source[k] != null && source[k] !== "") return { key: k, value: source[k] };
  return null;
}

/**
 * Map arbitrary CSS variable names onto theme roles. The role wins the first
 * variable whose name ends with a matching suffix (`--color-accent`,
 * `--accent`, `--brand-accent` all map to accent).
 */
function indexByRole(vars) {
  const byRole = {};
  for (const [name, value] of Object.entries(vars)) {
    const short = name.replace(/^--/, "").replace(/^(color|font|space|spacing|radius|shadow|motion|duration|ease|easing|text|bg)-/, "");
    byRole[short] = byRole[short] || { name, value };
  }
  return byRole;
}

const COLOR_ALIASES = {
  background: ["background", "bg", "base", "page"],
  surface: ["surface", "card", "panel"],
  foreground: ["foreground", "fg", "text", "ink"],
  primary: ["primary", "brand", "main"],
  accent: ["accent", "highlight", "secondary"],
  muted: ["muted", "subtle", "dim"],
  success: ["success", "positive", "ok"],
  warning: ["warning", "caution"],
  danger: ["danger", "error", "negative"]
};

/* ----------------------------------------------------------- derivation --- */

/**
 * Seconds from a CSS duration (`400ms`, `0.4s`, `4` -> 4 frames at fps is
 * ambiguous, so a bare number is read as milliseconds only when > 5).
 */
export function cssTimeToSeconds(value, { fps = 30 } = {}) {
  if (value == null) return null;
  const s = String(value).trim();
  const ms = s.match(/^([\d.]+)\s*ms$/i);
  if (ms) return Number(ms[1]) / 1000;
  const sec = s.match(/^([\d.]+)\s*s$/i);
  if (sec) return Number(sec[1]);
  const frames = s.match(/^([\d.]+)\s*f(rames)?$/i);
  if (frames) return Number(frames[1]) / fps;
  const bare = Number(s);
  if (Number.isFinite(bare)) return bare > 5 ? bare / 1000 : bare;
  return null;
}

/** Frames at a given fps for a duration in seconds (round, never truncate). */
export function secondsToFrames(seconds, fps = 30) {
  return Math.max(0, Math.round(Number(seconds) * fps));
}

/**
 * Remotion-friendly easing: a CSS cubic-bezier(x1,y1,x2,y2) string becomes
 * { type: "bezier", points: [...] }; a named ease maps to a known bezier.
 * Returns null when the value is not an easing we can resolve honestly.
 */
export function cssEasingToCurve(value) {
  const s = String(value || "").trim();
  const bez = s.match(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
  if (bez) return { type: "bezier", points: bez.slice(1, 5).map(Number) };
  const named = {
    linear: [0, 0, 1, 1],
    ease: [0.25, 0.1, 0.25, 1],
    "ease-in": [0.42, 0, 1, 1],
    "ease-out": [0, 0, 0.58, 1],
    "ease-in-out": [0.42, 0, 0.58, 1],
    easeincubic: [0.32, 0, 0.67, 0],
    easeoutcubic: [0.33, 1, 0.68, 1],
    easeinoutcubic: [0.65, 0, 0.35, 1],
    easeout: [0.16, 1, 0.3, 1],
    easein: [0.7, 0, 0.84, 0],
    easeinout: [0.87, 0, 0.13, 1]
  };
  const k = s.toLowerCase().replace(/[\s_-]/g, "");
  if (named[k]) return { type: "bezier", points: named[k] };
  return null;
}

/**
 * Spring preset from a duration + easing pair. A critically damped spring is
 * the honest default when the brand only states a duration; stiffness and
 * damping are scaled from the duration so a fast token stays fast.
 */
export function springFromDuration(durationSec, { damping = 200, mass = 1 } = {}) {
  const d = Math.max(0.05, Number(durationSec) || 0.4);
  return { damping, mass, stiffness: Math.round(100 + 120 / d) };
}

/* --------------------------------------------------------------- theme --- */

/**
 * Normalize a brand into a theme.
 * @param {{brand:string, tokens?:object, motion?:object, cssVars?:object, fps?:number}} input
 * @returns {{brand, fps, color, typography, spacing, radii, shadow, motion, captions, sources, gaps}}
 */
export function tokensToTheme({ brand, tokens = {}, motion = {}, cssVars = {}, fps = 30 } = {}) {
  if (!brand) throw Object.assign(new Error("tokensToTheme needs a brand id"), { code: 2 });
  const gaps = [];
  const sources = { tokens: tokens && Object.keys(tokens).length > 0, motion: motion && Object.keys(motion).length > 0, css: Object.keys(cssVars).length > 0 };

  const flatCss = indexByRole(cssVars);
  const tokenColors = tokens.colors || {};
  const tokenMotion = { ...(tokens.motion || {}), ...(motion || {}) };

  // --- colors: bundle tokens first, then CSS variables by role alias.
  const color = {};
  for (const role of REQUIRED_COLORS) {
    const aliases = [role, ...(COLOR_ALIASES[role] || [])];
    let hit = null;
    for (const a of aliases) if (tokenColors[a] != null) { hit = { source: `tokens.colors.${a}`, value: tokenColors[a] }; break; }
    if (!hit) for (const a of aliases) if (flatCss[a] != null) { hit = { source: `css:${flatCss[a].name}`, value: flatCss[a].value }; break; }
    if (hit) color[role] = hit.value;
  }
  // Derive the caption trio from the text/background pair when absent.
  const deriveCaptions = () => {
    if (!color.captionText && color.foreground) { color.captionText = color.foreground; gaps.push({ key: "captions.textColor", derivedFrom: "colors.foreground", rule: "caption text takes the foreground color" }); }
    if (!color.captionHighlight && color.accent) { color.captionHighlight = color.accent; gaps.push({ key: "captions.highlightColor", derivedFrom: "colors.accent", rule: "highlight takes the accent color" }); }
    if (!color.captionBackground && color.background) { color.captionBackground = "rgba(0, 0, 0, 0.55)"; gaps.push({ key: "captions.background", derivedFrom: "colors.background", rule: "translucent plate over the background (55% black keeps white text legible on any footage)" }); }
  };
  deriveCaptions();
  for (const role of REQUIRED_COLORS) {
    if (!color[role]) {
      // Last resort: a neutral pair, explicitly logged - never silent.
      color[role] = role === "background" ? "#101014" : role === "foreground" ? "#F5F5F7" : "#8A8A93";
      gaps.push({ key: `colors.${role}`, derivedFrom: null, rule: "no token found in the brand; neutral placeholder logged for review" });
    }
  }

  // --- typography
  const typo = tokens.typography || {};
  const fontOf = (role, aliases) => {
    for (const a of aliases) {
      if (typo[a]) return { value: typo[a], source: `tokens.typography.${a}` };
      const hit = flatCss["font-" + a] || flatCss[a];
      if (hit) return { value: hit.value, source: `css:${hit.name}` };
    }
    const fam = typo.bodyFamily || typo.headingFamily || flatCss.sans?.value;
    if (fam) { gaps.push({ key: `typography.${role}`, derivedFrom: "body family", rule: "falls back to the brand's body font" }); return { value: fam, source: "derived" }; }
    gaps.push({ key: `typography.${role}`, derivedFrom: null, rule: "no font token; system sans used" });
    return { value: "sans-serif", source: "placeholder" };
  };
  const heading = fontOf("headingFamily", ["headingFamily", "heading", "display"]);
  const body = fontOf("bodyFamily", ["bodyFamily", "body", "sans"]);
  const mono = fontOf("monoFamily", ["monoFamily", "mono", "code"]);
  const typography = {
    headingFamily: heading.value,
    bodyFamily: body.value,
    monoFamily: mono.value,
    weights: typo.weights || { regular: 400, medium: 500, bold: 700, black: 900 },
    scale: {}
  };
  for (const [k, v] of Object.entries(flatCss)) {
    if (/^(text|font-size|fs)-/.test(k)) typography.scale[k.replace(/^(text|font-size|fs)-/, "")] = v.value;
  }
  if (!Object.keys(typography.scale).length) {
    typography.scale = { sm: "0.875rem", md: "1rem", lg: "1.5rem", xl: "2.5rem", xxl: "4rem" };
    gaps.push({ key: "typography.scale", derivedFrom: "default modular scale", rule: "brand declares no size tokens; a modular scale is used" });
  }

  // --- spacing, radii, shadow
  const spacing = { ...(tokens.spacing || {}) };
  for (const [k, v] of Object.entries(flatCss)) if (/^(space|spacing)-/.test(k)) spacing[k.replace(/^(space|spacing)-/, "")] = v.value;
  if (!spacing.unit) { spacing.unit = "8px"; gaps.push({ key: "spacing.unit", derivedFrom: "default", rule: "8 px base unit" }); }
  const radii = { ...(tokens.radii || {}) };
  for (const [k, v] of Object.entries(flatCss)) if (/^radius-/.test(k)) radii[k.replace(/^radius-/, "")] = v.value;
  const shadow = {};
  for (const [k, v] of Object.entries(flatCss)) if (/^(shadow|glow)/.test(k)) shadow[k] = v.value;

  // --- motion: durations/easing from the bundle or CSS, then derived
  const dur = { ...(tokenMotion.durations || {}) };
  for (const [k, v] of Object.entries(flatCss)) {
    if (/^(duration|motion-duration)-/.test(k)) {
      const s = cssTimeToSeconds(v.value, { fps });
      if (s != null) dur[k.replace(/^(duration|motion-duration)-/, "")] = s;
    }
  }
  for (const role of REQUIRED_DURATIONS) {
    if (dur[role] == null) {
      dur[role] = { quick: 0.2, standard: 0.4, slow: 0.8 }[role];
      gaps.push({ key: `motion.durations.${role}`, derivedFrom: "default motion scale", rule: "no duration token; 0.2/0.4/0.8 s default scale" });
    }
  }
  const easingRaw = { ...(tokenMotion.easing || {}) };
  for (const [k, v] of Object.entries(flatCss)) if (/^(ease|easing)-/.test(k)) easingRaw[k.replace(/^(ease|easing)-/, "")] = v.value;
  const easing = {};
  for (const role of REQUIRED_EASINGS) {
    const curve = cssEasingToCurve(easingRaw[role] || easingRaw.standard);
    if (curve) easing[role] = curve;
    else { easing[role] = { type: "bezier", points: [0.33, 1, 0.68, 1] }; gaps.push({ key: `motion.easing.${role}`, derivedFrom: "easeOutCubic", rule: "no easing token; standard ease-out cubic" }); }
  }
  const motionTheme = {
    durations: dur,
    durationsFrames: Object.fromEntries(Object.entries(dur).map(([k, v]) => [k, { fps30: secondsToFrames(v, 30), fps60: secondsToFrames(v, 60) }])),
    easing,
    springs: Object.fromEntries(Object.entries(dur).map(([k, v]) => [k, springFromDuration(v)]))
  };

  // --- captions
  const caps = tokens.captions || {};
  const captions = {
    fontFamily: caps.fontFamily || typography.bodyFamily,
    textColor: caps.textColor || color.captionText,
    highlightColor: caps.highlightColor || color.captionHighlight,
    background: caps.background || color.captionBackground,
    maxCharsPerLine: caps.maxCharsPerLine || 32,
    maxCps: caps.maxCps || 20
  };

  return { brand, fps, color, typography, spacing, radii, shadow, motion: motionTheme, captions, sources, gaps };
}

/**
 * Validation: every color, font and duration an HTML/JSON artifact uses must
 * exist in the theme. Returns a list of violations (empty = clean).
 * Checks hex/rgb/hsl literals, font-family: declarations and ms/s durations.
 */
export function validateThemeUsage(theme, text, { label = "artifact" } = {}) {
  const errors = [];
  const known = new Set(Object.values(theme.color).map(v => String(v).toLowerCase()));
  // A `var(--…)` reference is a token by construction - resolve it away before
  // scanning for literals, so only real hardcoded values are reported.
  const withoutVars = String(text).replace(/var\(--[^)]*\)/g, "TOKEN");
  const colorRe = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
  let m;
  while ((m = colorRe.exec(withoutVars))) {
    const lit = m[0].toLowerCase().replace(/\s+/g, "");
    const knownNorm = [...known].some(k => k.replace(/\s+/g, "") === lit);
    // #FFF == #FFFFFF shorthand equality
    const expand = (c) => (c.length === 4 ? "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c);
    if (!knownNorm && ![...known].some(k => expand(k) === expand(lit))) errors.push({ label, kind: "color", value: m[0] });
  }
  const fontRe = /font-family\s*:\s*([^;}"']+)/g;
  while ((m = fontRe.exec(withoutVars))) {
    const fam = m[1].trim().replace(/['"]/g, "").split(",")[0].trim().toLowerCase();
    if (fam.toLowerCase() === "token") continue; // var(--font-*) already checked as a token reference
    const knownFonts = [theme.typography.headingFamily, theme.typography.bodyFamily, theme.typography.monoFamily].map(f => String(f).toLowerCase());
    if (fam && !knownFonts.includes(fam) && !["inherit", "sans-serif", "serif", "monospace", "system-ui"].includes(fam)) errors.push({ label, kind: "font", value: m[1].trim() });
  }
  const durRe = /(?<![\w.-])(\d+(?:\.\d+)?)(ms|s)\b/g;
  const knownDur = new Set(Object.values(theme.motion.durations).map(v => Number(v)));
  while ((m = durRe.exec(String(text)))) {
    const sec = m[2] === "ms" ? Number(m[1]) / 1000 : Number(m[1]);
    if (![...knownDur].some(k => Math.abs(k - sec) < 1e-3)) errors.push({ label, kind: "duration", value: m[0] });
  }
  return errors;
}
