/**
 * HyperFrames adapter: renders timed HTML/GSAP overlays into video clips.
 * The edit timeline stays authoritative; this adapter only turns one overlay
 * composition into one clip file. Pin comes from config/engines.json.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../../scripts/paths.mjs";
import { applyMotion } from "./motion.mjs";

/**
 * Inline local relative `<script src>` and `<link rel=stylesheet href>` from
 * anywhere on disk. The renderer serves the composition directory only, so an
 * overlay that reaches up into `templates/_shared/` would 404; inlining keeps
 * one shared component set without copying it into every template.
 * Remote (http/https) references are left alone and rejected by the caller's
 * offline rule.
 */
export function inlineLocalAssets(html, htmlDir) {
  const readLocal = (ref) => {
    if (/^(https?:)?\/\//i.test(ref) || ref.startsWith("data:")) return null;
    const file = path.resolve(htmlDir, ref);
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, "utf8");
  };
  let out = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/gi, (m, ref) => {
    const code = readLocal(ref);
    // A script's own `</script>` (in a string or comment) would close the tag
    // early and corrupt the rest of the document - escape it.
    return code == null ? m : `<script>\n${code.replace(/<\/script>/gi, "<\\/script>")}\n</script>`;
  });
  out = out.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi, (m, ref) => {
    const css = readLocal(ref);
    return css == null ? m : `<style>\n${css}\n</style>`;
  });
  return out;
}

export function hyperframesPin() {
  const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "engines.json"), "utf8"));
  return reg.engines.find(e => e.id === "hyperframes").pin;
}

export function hyperframesAvailable() {
  // `npx --no-install` avoids a network fetch just to probe availability.
  const r = spawnSync("npx", ["--no-install", "hyperframes", "--version"], { encoding: "utf8", timeout: 20000 });
  return r.status === 0;
}

/**
 * Render a single HTML composition to MP4.
 * @returns {string} output file
 */
export function renderComposition({ html, htmlDir, outFile, workDir, format, timeoutMs = 900000 }) {
  const pin = hyperframesPin();
  const compDir = path.join(workDir, "hf-" + path.basename(outFile, ".mp4").replace(/\.mov$/, ""));
  fs.rmSync(compDir, { recursive: true, force: true });
  fs.mkdirSync(compDir, { recursive: true });
  fs.writeFileSync(path.join(compDir, "index.html"), html);
  if (htmlDir && fs.existsSync(htmlDir)) {
    for (const entry of fs.readdirSync(htmlDir, { withFileTypes: true })) {
      if (entry.name === "index.html") continue;
      const src = path.join(htmlDir, entry.name);
      if (entry.isDirectory() || /\.(png|jpe?g|svg|webp|gif|mp3|wav|m4a|ogg|mp4|webm|woff2?|ttf|otf|js|css|json)$/i.test(entry.name)) {
        fs.cpSync(src, path.join(compDir, entry.name), { recursive: true });
      }
    }
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const args = ["render", compDir, "--output", outFile];
  if (format) args.push("--format", format);
  const r = spawnSync("npx", ["--yes", `hyperframes@${pin}`, ...args], {
    encoding: "utf8",
    cwd: compDir,
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024
  });
  if (r.error) throw Object.assign(new Error(`HyperFrames could not start: ${r.error.message}`), { code: 4 });
  if (r.status !== 0) {
    throw Object.assign(new Error(`HyperFrames render failed: ${(r.stderr || r.stdout || "").trim().slice(-1200)}`), { code: 5 });
  }
  if (!fs.existsSync(outFile)) throw Object.assign(new Error("HyperFrames reported success but produced no output"), { code: 5 });
  return outFile;
}

/**
 * Pre-render every overlay clip that asks for the HyperFrames engine.
 * @returns {Object<string,string>} clipId -> rendered file
 */
export async function prerenderOverlays(edit, { workDir, projectSlug } = {}) {
  const overlays = [];
  for (const track of edit.tracks || []) {
    if (track.type !== "overlay") continue;
    for (const clip of track.clips || []) {
      if (clip.engine === "hyperframes" && clip.html) overlays.push(clip);
    }
  }
  if (!overlays.length) return {};
  const out = {};
  const fps = edit.output.fps.n / edit.output.fps.d;
  for (const clip of overlays) {
    const htmlPath = path.isAbsolute(clip.html)
      ? clip.html
      : path.join(ROOT, "projects", projectSlug, clip.html);
    if (!fs.existsSync(htmlPath)) {
      throw Object.assign(new Error(`overlay ${clip.id}: HTML not found: ${htmlPath}`), { code: 3 });
    }
    // `alpha` overlays render to ProRes 4444 .mov so the FFmpeg compositor
    // keeps the transparent background; opaque overlays stay on mp4.
    const wantsAlpha = clip.alpha === true;
    const target = path.join(workDir, "overlays", `${clip.id}.${wantsAlpha ? "mov" : "mp4"}`);
    let html = inlineLocalAssets(fs.readFileSync(htmlPath, "utf8"), path.dirname(htmlPath));
    const compositionId = (html.match(/data-composition-id="([^"]+)"/) || [])[1] || null;
    html = applyMotion(html, clip.motion, { fps, compositionId });
    renderComposition({
      html,
      htmlDir: path.dirname(htmlPath),
      outFile: target,
      workDir,
      format: wantsAlpha ? "mov" : undefined
    });
    out[clip.id] = target;
  }
  return out;
}
