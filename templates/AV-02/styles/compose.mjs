/**
 * AV-02 style preset -> full composition.
 *
 * A preset (styles/presets.json) is data: caption look, pacing, transitions,
 * effects, all named as token roles. This module turns a preset into one
 * seekable overlay by composing the element primitives the preset names -
 * no preset gets its own component, so a new trend is a new JSON entry.
 *
 * Brand isolation: one theme per call; nothing reads a second brand.
 */
import fs from "node:fs";
import path from "node:path";
import { seekScript } from "../elements/generate.mjs";

const FORMAT = { "9x16": [1080, 1920], "16x9": [1920, 1080], "1x1": [1080, 1080], "4x5": [1080, 1350] };

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Read the preset catalogue that ships next to this module. */
export function loadStylePresets(file = path.join(import.meta.dirname, "presets.json")) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** Theme -> CSS custom properties (same shape as elements/generate.mjs themeCss). */
export function themeVars(theme) {
  const out = [];
  for (const [k, v] of Object.entries(theme.color)) out.push(`--color-${k}: ${v};`);
  out.push(`--font-heading: ${theme.typography.headingFamily};`, `--font-body: ${theme.typography.bodyFamily};`, `--font-mono: ${theme.typography.monoFamily};`);
  for (const [k, v] of Object.entries(theme.motion.durations)) out.push(`--motion-${k}: ${v}s;`);
  for (const [k, v] of Object.entries(theme.motion.easing)) out.push(`--ease-${k}: cubic-bezier(${v.points.join(",")});`);
  for (const [k, v] of Object.entries(theme.radii || {})) out.push(`--radius-${k}: ${v};`);
  return out.join("\n  ");
}

/**
 * Render a style preset as a composition.
 * @param {string} presetId id in styles/presets.json
 * @param {object} theme normalized theme (tokensToTheme)
 * @param {{format?:string, durationSec?:number, hook?:string, cta?:string, caption?:string, presets?:object}} opts
 */
export function styleComposition(presetId, theme, opts = {}) {
  const catalogue = opts.presets || loadStylePresets();
  const preset = catalogue.presets.find(p => p.id === presetId);
  if (!preset) throw Object.assign(new Error(`unknown style preset "${presetId}" (known: ${catalogue.presets.map(p => p.id).join(", ")})`), { code: 2 });
  const [w, h] = FORMAT[opts.format || "9x16"] || FORMAT["9x16"];
  const dur = opts.durationSec ?? 5;
  const hook = opts.hook ?? "HOOK";
  const cta = opts.cta ?? "FOLLOW FOR MORE";
  const cap = opts.caption ?? "token-driven caption";
  const m = theme.motion.durations;
  const quick = m.quick ?? 0.2, std = m.standard ?? 0.4;
  const words = String(cap).split(/\s+/);
  const per = dur / Math.max(1, words.length);

  // The caption look comes from the preset's own captionStyle, never from a
  // hardcoded trend name; the token roles resolve against the theme.
  const cs = preset.captionStyle || {};
  const active = `var(--color-${cs.activeWord || "accent"})`;
  const text = `var(--color-${cs.text || "captionText"})`;
  const backing = cs.backing === "none" ? "transparent" : `var(--color-${cs.backing || "captionBackground"})`;
  const fx = new Set(preset.effects || []);
  const safeTop = Math.round(h * 0.10), safeBottom = Math.round(h * 0.20);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AV-02 style ${esc(preset.id)}</title>
<style>
:root {
  ${themeVars(theme)}
}
html, body { margin: 0; background: transparent; overflow: hidden; }
#stage { position: relative; width: ${w}px; height: ${h}px; overflow: hidden; background: var(--color-background);
  font-family: var(--font-body); color: var(--color-foreground); }
.safe { position: absolute; left: 0; right: 0; top: ${safeTop}px; height: ${h - safeTop - safeBottom}px; pointer-events: none;
  outline: 1px dashed color-mix(in srgb, var(--color-muted) 25%, transparent); }
.hook { position: absolute; left: 6%; right: 6%; top: ${safeTop + 40}px; text-align: center;
  font: 900 ${Math.round(w * 0.085)}px/1.02 var(--font-heading); color: var(--color-foreground); letter-spacing: -0.02em; }
.caption { position: absolute; left: 6%; right: 6%; bottom: ${safeBottom + 40}px; text-align: center;
  font: 900 ${Math.round(w * 0.062)}px/1.1 var(--font-heading); color: ${text}; }
.caption .w { display: inline-block; padding: 0.06em 0.16em; margin: 0 0.04em; border-radius: var(--radius-sm); background: ${backing}; }
.caption .w.on { color: ${active}; }
.cta { position: absolute; left: 50%; bottom: ${safeBottom + 140}px; transform: translateX(-50%);
  font: 700 ${Math.round(w * 0.032)}px/1 var(--font-mono); letter-spacing: 0.14em; text-transform: uppercase; color: var(--color-background);
  background: var(--color-accent); padding: 0.7em 1.1em; border-radius: 999px; opacity: 0; white-space: nowrap; }
${fx.has("flash") ? ".flash { position: absolute; inset: 0; background: var(--color-foreground); opacity: 0; }" : ""}
${fx.has("progress-bar") ? `.prog { position: absolute; left: 0; right: 0; bottom: ${safeBottom - 18}px; height: 6px; background: color-mix(in srgb, var(--color-foreground) 18%, transparent); } .prog > i { display: block; height: 100%; width: 0; background: var(--color-accent); }` : ""}
${fx.has("rgb-split") ? `.glitch { text-shadow: -3px 0 var(--color-danger), 3px 0 var(--color-accent); }` : ""}
</style>
</head>
<body>
<div id="stage" data-composition-id="av02-style-${esc(preset.id)}" data-start="0" data-width="${w}" data-height="${h}" data-duration="${dur}">
  <div class="safe"></div>
  <div class="hook" id="hook">${esc(hook)}</div>
  <div class="caption${fx.has("rgb-split") ? " glitch" : ""}" id="cap"></div>
  <div class="cta" id="cta">${esc(cta)}</div>
  ${fx.has("flash") ? '<div class="flash" id="flash"></div>' : ""}
  ${fx.has("progress-bar") ? '<div class="prog"><i id="progfill"></i></div>' : ""}
</div>
<script>
${seekScript()}
</script>
<script>
(function () {
  var tl = AVSTl.create({ paused: true });
  var words = ${JSON.stringify(words)};
  var cap = document.getElementById("cap");
  var spans = words.map(function (w) {
    var s = document.createElement("span"); s.className = "w"; s.textContent = w; cap.appendChild(s); return s;
  });
  var per = ${per.toFixed(4)};
  var style = ${JSON.stringify(cs.layout || "word-highlight")};
  tl.fromTo("#hook", { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: ${std}, ease: "power3.out" }, 0);
  spans.forEach(function (s, i) {
    var at = i * per;
    if (style === "stacked-oversized") tl.fromTo(s, { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: ${std}, ease: "back.out(2)" }, at);
    else tl.fromTo(s, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: ${quick}, ease: "power2.out" }, at);
    tl.set(s, { className: "w on" }, at + ${quick.toFixed(2)});
    tl.set(s, { className: "w" }, at + per);
  });
  tl.fromTo("#cta", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: ${std}, ease: "back.out(2)" }, ${Math.max(0, dur - 1)});
  ${fx.has("flash") ? `tl.set("#flash", { opacity: 0.5 }, ${Math.min(3, dur - 0.5)}); tl.to("#flash", { opacity: 0, duration: ${quick} }, ${Math.min(3, dur - 0.5)});` : ""}
  ${fx.has("progress-bar") ? `tl.to("#progfill", { width: "100%", duration: ${dur}, ease: "none" }, 0);` : ""}
  window.__timelines = window.__timelines || {};
  window.__timelines["av02-style-${esc(preset.id)}"] = tl;
})();
</script>
</body>
</html>
`;
}
