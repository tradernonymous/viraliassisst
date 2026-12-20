/**
 * AV-02 element generators: (brand theme, params) -> one deterministic
 * HyperFrames overlay HTML.
 *
 * Every visual value is a CSS custom property resolved from the theme
 * (see _shared/tokens.mjs); the composition itself only references
 * var(--color-*), var(--font-*), var(--motion-*) and var(--radius-*), so the
 * token validation can police it. Timing is authored as a paused AVSTl
 * timeline (templates/_shared/seek.js) - the renderer seeks by frame, never by
 * clock, so the same params always produce the same frames.
 *
 * 3D elements use CSS 3D transforms (perspective + preserve-3d), which render
 * deterministically in headless Chrome. A real glTF/OBJ export needs Blender or
 * three.js installed; when that route is available the same element id is
 * exported through it, otherwise the export reports planned with a reason.
 */
import fs from "node:fs";
import path from "node:path";

/** The shared seek helper, inlined so a generated composition is self-contained. */
export function seekScript() {
  return fs.readFileSync(path.join(import.meta.dirname, "..", "..", "_shared", "seek.js"), "utf8");
}

const FORMAT = { "9x16": [1080, 1920], "16x9": [1920, 1080], "1x1": [1080, 1080], "4x5": [1080, 1350] };

/** Minimal HTML escaping: params are user data, never markup. */
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = (v) => JSON.stringify(v ?? null).replace(/</g, "\\u003c");

/** Theme -> CSS custom properties. The only place token values enter a composition. */
export function themeCss(theme) {
  const lines = [":root{"];
  for (const [k, v] of Object.entries(theme.color)) lines.push(`  --color-${k}: ${v};`);
  lines.push(`  --font-heading: ${theme.typography.headingFamily};`);
  lines.push(`  --font-body: ${theme.typography.bodyFamily};`);
  lines.push(`  --font-mono: ${theme.typography.monoFamily};`);
  for (const [k, v] of Object.entries(theme.typography.weights || {})) lines.push(`  --weight-${k}: ${v};`);
  for (const [k, v] of Object.entries(theme.typography.scale || {})) lines.push(`  --text-${k}: ${v};`);
  for (const [k, v] of Object.entries(theme.spacing || {})) lines.push(`  --space-${k}: ${v};`);
  for (const [k, v] of Object.entries(theme.radii || {})) lines.push(`  --radius-${k}: ${v};`);
  for (const [k, v] of Object.entries(theme.shadow || {})) lines.push(`  --shadow-${k}: ${v};`);
  for (const [k, v] of Object.entries(theme.motion.durations)) lines.push(`  --motion-${k}: ${v}s;`);
  for (const [k, v] of Object.entries(theme.motion.easing)) lines.push(`  --ease-${k}: cubic-bezier(${v.points.join(",")});`);
  lines.push(`  --caption-max-chars: ${theme.captions.maxCharsPerLine};`);
  lines.push(`  --caption-max-cps: ${theme.captions.maxCps};`);
  lines.push("}");
  return lines.join("\n");
}

/* The output format of the element being generated. Set by generateElement so
   each generator inherits it without repeating `format` in every overlay call. */
let CURRENT_FORMAT = "9x16";

/** Wrap an element body in the standard seekable overlay shell. */
function overlay({ id, theme, format = CURRENT_FORMAT, durationSec, css, body, script }) {
  const [w, h] = FORMAT[format] || FORMAT["9x16"];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AV-02 ${esc(id)}</title>
<style>
${themeCss(theme)}
html, body { margin: 0; background: transparent; overflow: hidden; }
#stage { position: relative; width: ${w}px; height: ${h}px; overflow: hidden;
  font-family: var(--font-body); color: var(--color-foreground); }
${css}
</style>
</head>
<body>
<div id="stage" data-composition-id="av02-${esc(id)}" data-start="0" data-width="${w}" data-height="${h}" data-duration="${durationSec ?? 2}">
${body}
</div>
<script>
${seekScript()}
</script>
<script>
(function () {
  var tl = AVSTl.create({ paused: true });
  var el = function (id) { return document.getElementById(id); };
${script || ""}
  window.__timelines = window.__timelines || {};
  window.__timelines["av02-${esc(id)}"] = tl;
})();
</script>
</body>
</html>
`;
}

/* ------------------------------------------------------------- elements --- */

const GENERATORS = {
  "animated-caption": (theme, p) => {
    const words = String(p.text).split(/\s+/);
    const dur = p.durationSec ?? 1.2;
    const per = dur / Math.max(1, words.length);
    const spans = words.map((w, i) => `<span class="w" id="w${i}">${esc(w)}</span>`).join(" ");
    const cues = words.map((_, i) => `  tl.fromTo(el("w${i}"), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: ${(per * 0.6).toFixed(3)}, ease: "power2.out" }, ${(p.atSec ?? 0) + i * per});`).join("\n");
    return overlay({
      id: "animated-caption", theme, durationSec: (p.atSec ?? 0) + dur + 0.2,
      css: `#cap { position: absolute; left: 8%; right: 8%; bottom: 22%; text-align: center;
  font: var(--weight-black) 64px/1.15 var(--font-heading); letter-spacing: -0.01em; }
.w { display: inline-block; opacity: 0; padding: 0.08em 0.18em; border-radius: var(--radius-sm);
  background: var(--color-captionBackground); color: var(--color-captionText); text-shadow: 0 4px 18px var(--shadow-caption, none); }
.w.hot { background: var(--color-captionHighlight); color: var(--color-background); }`,
      body: `<div id="cap">${spans}</div>`,
      script: `${cues}
  tl.set(el("w0"), { className: "w hot" }, 0);`
    });
  },

  "lower-third": (theme, p) => {
    const dur = p.durationSec ?? 2;
    const align = p.align || "left";
    return overlay({
      id: "lower-third", theme, durationSec: (p.atSec ?? 0) + dur + 0.3,
      css: `#lt { position: absolute; left: 8%; bottom: 20%; width: 60%; text-align: ${align};
  border-left: 6px solid var(--color-accent); padding-left: 22px; }
#lt h1 { margin: 0; font: var(--weight-bold) 52px/1.1 var(--font-heading); color: var(--color-foreground); }
#lt p { margin: 6px 0 0; font: var(--weight-regular) 30px/1.3 var(--font-body); color: var(--color-muted); }
#lt { opacity: 0; }`,
      body: `<div id="lt"><h1>${esc(p.title)}</h1>${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ""}</div>`,
      script: `  tl.fromTo(el("lt"), { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: ${theme.motion.durations.standard}, ease: "power3.out" }, ${p.atSec ?? 0});
  tl.to(el("lt"), { opacity: 0, x: -30, duration: ${theme.motion.durations.quick}, ease: "power2.in" }, ${(p.atSec ?? 0) + dur});`
    });
  },

  "kinetic-text": (theme, p) => {
    const words = (p.words || []).map(String);
    const emphasis = new Set((p.emphasis || []).map(String));
    const dur = p.durationSec ?? Math.max(1, words.length * 0.28);
    const per = dur / Math.max(1, words.length);
    const style = p.style || "stacked";
    const spans = words.map((w, i) => `<span class="kw${emphasis.has(w) ? " em" : ""}" id="kw${i}">${esc(w)}</span>`).join("");
    const tweens = words.map((_, i) => {
      const at = (p.atSec ?? 0) + i * per;
      if (style === "typewriter") return `  tl.fromTo(el("kw${i}"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)", duration: ${(per * 0.8).toFixed(3)}, ease: "steps(1)" }, ${at});`;
      if (style === "letter-bounce") return `  tl.fromTo(el("kw${i}"), { opacity: 0, y: 40, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: ${(per * 0.8).toFixed(3)}, ease: "back.out(2)" }, ${at});`;
      if (style === "word-by-word") return `  tl.fromTo(el("kw${i}"), { opacity: 0 }, { opacity: 1, duration: ${(per * 0.5).toFixed(3)}, ease: "power1.out" }, ${at});`;
      return `  tl.fromTo(el("kw${i}"), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: ${(per * 0.7).toFixed(3)}, ease: "back.out(2)" }, ${at});`;
    }).join("\n");
    return overlay({
      id: "kinetic-text", theme, durationSec: (p.atSec ?? 0) + dur + 0.4,
      css: `#kt { position: absolute; inset: 30% 6%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.02em; text-align: center; }
.kw { display: block; font: var(--weight-black) 96px/0.98 var(--font-heading); text-transform: uppercase; letter-spacing: -0.02em; color: var(--color-foreground); opacity: 0; }
.kw.em { color: var(--color-accent); }`,
      body: `<div id="kt">${spans}</div>`,
      script: tweens
    });
  },

  "shape-wipe": (theme, p) => {
    const dur = p.durationSec ?? 0.6;
    const shape = p.shape || "circle";
    const clipIn = { circle: "circle(0% at 50% 50%)", rect: "inset(0 100% 0 0)", diamond: "polygon(50% 0%,50% 0%,50% 50%,50% 50%)", star: "polygon(50% 50%,50% 50%,50% 50%)" }[shape] || "circle(0% at 50% 50%)";
    return overlay({
      id: "shape-wipe", theme, durationSec: (p.atSec ?? 0) + dur + 0.1,
      css: `#wipe { position: absolute; inset: 0; background: var(--color-accent); clip-path: ${clipIn}; }
#wipe.alt { background: var(--color-surface); }`,
      body: `<div id="wipe"></div>`,
      script: `  tl.to(el("wipe"), { clipPath: "${shape === "circle" ? "circle(75% at 50% 50%)" : shape === "rect" ? "inset(0 0 0 0)" : "polygon(50% 0%,100% 50%,50% 100%,0% 50%)"}", duration: ${dur}, ease: "power2.inOut" }, ${p.atSec ?? 0});`
    });
  },

  "sticker-badge": (theme, p) => {
    const dur = p.durationSec ?? 1;
    const tone = p.tone || "accent";
    return overlay({
      id: "sticker-badge", theme, durationSec: (p.atSec ?? 0) + dur + 0.3,
      css: `#sb { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%);
  background: var(--color-${tone}); color: var(--color-background);
  font: var(--weight-black) 46px/1 var(--font-heading); padding: 0.42em 0.7em; border-radius: var(--radius-lg);
  box-shadow: var(--shadow-badge, none); opacity: 0; }`,
      body: `<div id="sb">${esc(p.label)}</div>`,
      script: `  tl.fromTo(el("sb"), { opacity: 0, scale: 0.4, rotation: -6 }, { opacity: 1, scale: 1, rotation: -3, duration: ${theme.motion.durations.standard}, ease: "${p.overshoot === false ? "power2.out" : "back.out(2)"}" }, ${p.atSec ?? 0});
  tl.to(el("sb"), { opacity: 0, scale: 0.8, duration: ${theme.motion.durations.quick}, ease: "power2.in" }, ${(p.atSec ?? 0) + dur});`
    });
  },

  "progress-bar": (theme, p) => {
    const dur = p.durationSec ?? 2;
    const tone = p.tone || "accent";
    return overlay({
      id: "progress-bar", theme, durationSec: (p.atSec ?? 0) + dur + 0.2,
      css: `#pb { position: absolute; left: 8%; right: 8%; bottom: 12%; height: 14px; border-radius: var(--radius-sm); background: var(--color-surface); overflow: hidden; }
#fill { height: 100%; width: 0%; background: var(--color-${tone}); border-radius: var(--radius-sm); }`,
      body: `<div id="pb"><div id="fill"></div></div>`,
      script: `  tl.to(el("fill"), { width: "100%", duration: ${dur}, ease: "none" }, ${p.atSec ?? 0});`
    });
  },

  counter: (theme, p) => {
    const dur = p.durationSec ?? 1.2;
    const obj = { v: p.from ?? 0 };
    return overlay({
      id: "counter", theme, durationSec: (p.atSec ?? 0) + dur + 0.2,
      css: `#c { position: absolute; left: 0; right: 0; top: 44%; text-align: center;
  font: var(--weight-black) 120px/1 var(--font-heading); color: var(--color-foreground); font-variant-numeric: tabular-nums; }`,
      body: `<div id="c">${esc(p.prefix || "")}${(p.from ?? 0).toFixed(p.decimals ?? 0)}${esc(p.suffix || "")}</div>`,
      script: `  var o = { v: ${p.from ?? 0} };
  tl.to(o, { v: ${p.to}, duration: ${dur}, ease: "power2.out", onUpdate: function () { el("c").textContent = ${json(p.prefix || "")} + o.v.toFixed(${p.decimals ?? 0}) + ${json(p.suffix || "")}; } }, ${p.atSec ?? 0});`
    });
  },

  "ticker-strip": (theme, p) => {
    const dur = p.durationSec ?? 4;
    const items = (p.items || []).map(String);
    const row = items.map((t, i) => `<span class="ti">${esc(t)}</span>`).join('<span class="dot">•</span>');
    return overlay({
      id: "ticker-strip", theme, durationSec: (p.atSec ?? 0) + dur,
      css: `#tk { position: absolute; left: 0; right: 0; bottom: 16%; background: var(--color-background); border-top: 1px solid var(--color-surface); border-bottom: 1px solid var(--color-surface); overflow: hidden; white-space: nowrap; padding: 18px 0; }
#inner { display: inline-block; font: var(--weight-bold) 34px/1 var(--font-mono); color: var(--color-foreground); }
.ti { padding: 0 24px; } .dot { color: var(--color-accent); }`,
      body: `<div id="tk"><div id="inner">${row}${row}</div></div>`,
      script: `  var w = el("inner").scrollWidth / 2;
  tl.fromTo(el("inner"), { x: 0 }, { x: -w, duration: ${dur}, ease: "none" }, ${p.atSec ?? 0});`
    });
  },

  "logo-reveal": (theme, p) => {
    const dur = p.durationSec ?? 1;
    const reveal = p.reveal || "scale-pop";
    const from = reveal === "mask-wipe" ? '{ clipPath: "inset(0 100% 0 0)" }' : reveal === "fade" ? "{ opacity: 0 }" : "{ opacity: 0, scale: 0.6 }";
    const to = reveal === "mask-wipe" ? '{ clipPath: "inset(0 0 0 0)" }' : reveal === "fade" ? "{ opacity: 1 }" : "{ opacity: 1, scale: 1 }";
    return overlay({
      id: "logo-reveal", theme, durationSec: (p.atSec ?? 0) + dur + 0.2,
      css: `#lr { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); max-width: 40%; }
#lr img { width: 100%; display: block; }`,
      body: `<div id="lr"><img src="${esc(p.asset)}" alt="brand asset"></div>`,
      script: `  tl.fromTo(el("lr"), ${from}, Object.assign(${to}, { duration: ${dur}, ease: "power3.out" }), ${p.atSec ?? 0});`
    });
  },

  "background-gradient": (theme, p) => overlay({
    id: "background-gradient", theme, durationSec: p.durationSec ?? 3,
    css: `#bg { position: absolute; inset: 0; background: linear-gradient(${p.angle ?? 160}deg, var(--color-${p.from || "background"}), var(--color-${p.to || "surface"})); }`,
    body: `<div id="bg"></div>`
  }),

  "background-grid": (theme, p) => overlay({
    id: "background-grid", theme, durationSec: p.durationSec ?? 3,
    css: `#bg { position: absolute; inset: 0; opacity: ${p.opacity ?? 0.5};
  background-image: linear-gradient(var(--color-surface) 1px, transparent 1px), linear-gradient(90deg, var(--color-surface) 1px, transparent 1px);
  background-size: ${p.cellPercent ?? 6}% ${p.cellPercent ?? 6}%; }`,
    body: `<div id="bg"></div>`
  }),

  "background-noise": (theme, p) => {
    const seed = p.seed ?? 7;
    return overlay({
      id: "background-noise", theme, durationSec: p.durationSec ?? 3,
      css: `#bg { position: absolute; inset: 0; background: var(--color-background); }
#grain { position: absolute; inset: -50%; opacity: ${p.intensity ?? 0.12}; background-image: var(--grain); background-size: 240px 240px; }
#stage { --grain: none; }`,
      body: `<div id="bg"></div><div id="grain"></div>`,
      script: `  /* Seeded noise: an LCG fills a tiny canvas once, then a repeating tile -
     no Math.random, so the same seed is the same grain. */
  var c = document.createElement("canvas"); c.width = c.height = 64;
  var g = c.getContext("2d"), img = g.createImageData(64, 64), s = ${seed};
  for (var i = 0; i < img.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; var v = s % 255; img.data[i] = img.data[i+1] = img.data[i+2] = v; img.data[i+3] = 255; }
  g.putImageData(img, 0, 0);
  el("grain").style.backgroundImage = "url(" + c.toDataURL() + ")";`
    });
  },

  "background-particles": (theme, p) => {
    const count = Math.min(400, p.count ?? 40), seed = p.seed ?? 3;
    return overlay({
      id: "background-particles", theme, durationSec: p.durationSec ?? 4,
      css: `#bg { position: absolute; inset: 0; background: var(--color-background); }
.pt { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: var(--color-accent); opacity: 0.5; }`,
      body: `<div id="bg"></div><div id="pts"></div>`,
      script: `  var s = ${seed}, host = el("pts");
  var rnd = function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (var i = 0; i < ${count}; i++) {
    var d = document.createElement("div"); d.className = "pt";
    d.style.left = (rnd() * 100) + "%"; d.style.top = (rnd() * 100) + "%";
    host.appendChild(d);
    tl.fromTo(d, { y: 0, opacity: 0 }, { y: -60 - rnd() * 120, opacity: 0.5, duration: ${(p.durationSec ?? 4)}, ease: "none" }, 0);
  }`
    });
  },

  "bar-chart": (theme, p) => {
    const values = (p.values || []).map(Number), labels = p.labels || values.map((_, i) => String(i + 1));
    const max = Math.max(1, ...values), dur = p.durationSec ?? 2;
    const bars = values.map((v, i) => `<div class="bcol"><div class="bar" id="b${i}" style="height: 0%"></div><span class="lab">${esc(labels[i] ?? "")}</span></div>`).join("");
    const tweens = values.map((v, i) => `  tl.to(el("b${i}"), { height: "${(v / max * 100).toFixed(2)}%", duration: ${(dur * 0.6).toFixed(3)}, ease: "power2.out" }, ${(p.atSec ?? 0) + i * dur * 0.1});`).join("\n");
    return overlay({
      id: "bar-chart", theme, durationSec: (p.atSec ?? 0) + dur + 0.4,
      css: `#chart { position: absolute; left: 10%; right: 10%; bottom: 24%; top: 30%; display: flex; align-items: flex-end; gap: 3%; border-bottom: 2px solid var(--color-surface); }
.bcol { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
.bar { width: 100%; background: var(--color-accent); border-radius: var(--radius-sm) var(--radius-sm) 0 0; }
.lab { margin-top: 10px; font: var(--weight-medium) 24px/1 var(--font-mono); color: var(--color-muted); }`,
      body: `<div id="chart">${bars}</div>`,
      script: tweens
    });
  },

  "line-chart": (theme, p) => {
    const values = (p.values || []).map(Number), dur = p.durationSec ?? 2;
    const min = Math.min(...values, 0), max = Math.max(...values, 1);
    const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1) * 100).toFixed(2)},${(100 - (v - min) / Math.max(1e-6, max - min) * 100).toFixed(2)}`).join(" ");
    return overlay({
      id: "line-chart", theme, durationSec: (p.atSec ?? 0) + dur + 0.4,
      css: `#chart { position: absolute; left: 8%; right: 8%; top: 28%; bottom: 28%; }
#chart svg { width: 100%; height: 100%; }`,
      body: `<div id="chart"><svg viewBox="0 0 100 100" preserveAspectRatio="none">
  <polyline id="ln" vector-effect="non-scaling-stroke" fill="none" stroke="var(--color-accent)" stroke-width="2" points="${pts}" />
</svg></div>`,
      script: `  var L = el("ln").getTotalLength();
  tl.fromTo(el("ln"), { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: ${dur}, ease: "power2.inOut" }, ${p.atSec ?? 0});`
    });
  },

  /* --- 3D: CSS 3D (renders in headless Chrome). glTF/OBJ export needs Blender/three.js. --- */
  "coin-3d": (theme, p) => {
    const mat = p.material || "metallic-gold";
    const fill = mat === "metallic-gold" ? "var(--color-accent)" : mat === "glass" ? "color-mix(in srgb, var(--color-surface) 40%, transparent)" : "var(--color-primary)";
    return overlay({
      id: "coin-3d", theme, durationSec: p.durationSec ?? 2,
      css: `#scene { position: absolute; inset: 0; perspective: 1200px; display: grid; place-items: center; }
#coin { width: 280px; height: 280px; border-radius: 50%; transform-style: preserve-3d; position: relative; }
.face { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle at 35% 30%, color-mix(in srgb, ${fill} 70%, white), ${fill} 60%, color-mix(in srgb, ${fill} 60%, black));
  box-shadow: var(--shadow-coin, none); border: 8px solid color-mix(in srgb, ${fill} 80%, black); }
.face.back { transform: rotateY(180deg) translateZ(-14px); }
.face.front { transform: translateZ(14px); }
.edge { position: absolute; inset: 0; border-radius: 50%; border: 14px solid color-mix(in srgb, ${fill} 70%, black); transform: translateZ(0); }`,
      body: `<div id="scene"><div id="coin"><div class="edge"></div><div class="face front"><div class="glyph">AV</div></div><div class="face back"></div></div></div>`,
      script: `  ${p.turntable === false ? `tl.set(el("coin"), { rotationY: 20 }, 0);` : `tl.fromTo(el("coin"), { rotationY: -18 }, { rotationY: 360 - 18, duration: ${p.durationSec ?? 2}, ease: "none" }, 0);`}`
    });
  },

  "logo-extrude-3d": (theme, p) => overlay({
    id: "logo-extrude-3d", theme, durationSec: p.durationSec ?? 2,
    css: `#scene { position: absolute; inset: 0; perspective: 1000px; display: grid; place-items: center; }
#logo { width: 40%; transform-style: preserve-3d; }
#logo img { width: 100%; display: block; filter: var(--logo-shadow, none); }`,
    body: `<div id="scene"><div id="logo"><img src="${esc(p.asset)}" alt="brand asset"></div></div>`,
    script: `  tl.fromTo(el("logo"), { rotationY: -25 }, { rotationY: 25, duration: ${p.durationSec ?? 2}, ease: "power1.inOut" }, 0);`
  }),

  "card-3d": (theme, p) => overlay({
    id: "card-3d", theme, durationSec: p.durationSec ?? 1.2,
    css: `#scene { position: absolute; inset: 0; perspective: 1400px; display: grid; place-items: center; }
#card { width: 46%; aspect-ratio: ${(p.width ?? 1)} / ${(p.height ?? 1.3)}; background: var(--color-surface); border-radius: var(--radius-lg);
  border: 1px solid color-mix(in srgb, var(--color-foreground) 12%, transparent); box-shadow: var(--shadow-md, none); transform-style: preserve-3d; }`,
    body: `<div id="scene"><div id="card"></div></div>`,
    script: `  tl.fromTo(el("card"), { rotationX: 0, rotationY: 0 }, { rotationX: ${p.tiltX ?? 14}, rotationY: ${p.tiltY ?? -16}, duration: ${p.durationSec ?? 1.2}, ease: "power2.out" }, 0);`
  }),

  "text-extrude-3d": (theme, p) => overlay({
    id: "text-extrude-3d", theme, durationSec: p.durationSec ?? 2,
    css: `#scene { position: absolute; inset: 0; perspective: 900px; display: grid; place-items: center; }
#txt { font: var(--weight-black) 140px/1 var(--font-heading); color: var(--color-foreground); transform-style: preserve-3d;
  text-shadow: 1px 1px 0 var(--color-accent), 2px 2px 0 var(--color-accent), 3px 3px 0 var(--color-accent), 4px 4px 0 var(--color-accent); }`,
    body: `<div id="scene"><div id="txt">${esc(p.text)}</div></div>`,
    script: `  tl.fromTo(el("txt"), { rotationY: -20, rotationX: 6 }, { rotationY: ${p.turntable === false ? -6 : 18}, rotationX: 2, duration: ${p.durationSec ?? 2}, ease: "power1.inOut" }, 0);`
  })
};

export const ELEMENT_IDS = Object.keys(GENERATORS);

/**
 * Generate one element's overlay HTML.
 * @param {string} elementId id from elements/manifest.json
 * @param {object} theme normalized theme (tokensToTheme)
 * @param {object} params validated params
 * @param {{format?:string}} opts
 */
export function generateElement(elementId, theme, params = {}, opts = {}) {
  const gen = GENERATORS[elementId];
  if (!gen) throw Object.assign(new Error(`unknown element "${elementId}" (known: ${ELEMENT_IDS.join(", ")})`), { code: 2 });
  CURRENT_FORMAT = opts.format || "9x16";
  try {
    return gen(theme, params);
  } finally {
    CURRENT_FORMAT = "9x16";
  }
}
