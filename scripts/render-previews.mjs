/**
 * Render committed template previews with HyperFrames.
 * Usage: node scripts/render-previews.mjs [--templates AV-01,AV-02] [--formats 9x16,16x9] [--scale 0.5] [--duration 4]
 * Previews are short and small on purpose; the layouts stay full resolution.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.mjs";
import { renderComposition, hyperframesPin } from "../engines/hyperframes/adapter.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

/** Every template directory that ships layouts, discovered (no hard-coded count). */
const discoverTemplates = () => fs.readdirSync(path.join(ROOT, "templates"))
  .filter(id => /^AV-\d{2}$/.test(id))
  .filter(id => fs.existsSync(path.join(ROOT, "templates", id, "layouts")))
  .sort();

const templates = flag("templates", discoverTemplates().join(",")).split(",").filter(Boolean);
const formats = flag("formats", "9x16,16x9").split(",").filter(Boolean);
const scale = Number(flag("scale", "0.5"));
const duration = Number(flag("duration", "4"));
const sharedCss = fs.readFileSync(path.join(ROOT, "templates", "_shared", "preview.css"), "utf8");
const workRoot = path.join(ROOT, "projects", "_previews", "work");

console.log(`HyperFrames pin: ${hyperframesPin()} · ${templates.length} template(s) × ${formats.length} format(s) · scale ${scale} · ${duration}s`);

for (const id of templates) {
  for (const fmt of formats) {
    const file = path.join(ROOT, "templates", id, "layouts", fmt + ".html");
    if (!fs.existsSync(file)) { console.log(`skip ${id} ${fmt}: no layout`); continue; }
    const outFile = path.join(ROOT, "templates", id, "previews", `${id}-${fmt}-preview.mp4`);
    if (fs.existsSync(outFile) && !args.includes("--force")) { console.log(`skip ${id} ${fmt}: preview exists`); continue; }
    let html = fs.readFileSync(file, "utf8");
    html = html.replace(/<link rel="stylesheet" href="[^"]*preview\.css">/, `<style>\n${sharedCss}\n</style>`);
    html = html.replace(/data-width="(\d+)" data-height="(\d+)"/, (_, w, h) => `data-width="${Math.round(Number(w) * scale)}" data-height="${Math.round(Number(h) * scale)}"`);
    html = html.replace(/data-duration="[\d.]+"/, `data-duration="${duration}"`);
    const started = Date.now();
    try {
      renderComposition({
        html,
        htmlDir: path.dirname(file),
        outFile,
        workDir: path.join(workRoot, `${id}-${fmt}`),
        timeoutMs: 900000
      });
      console.log(`ok ${id} ${fmt} -> ${path.relative(ROOT, outFile)} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    } catch (err) {
      console.error(`fail ${id} ${fmt}: ${err.message.slice(0, 600)}`);
      process.exitCode = 1;
    }
  }
}
