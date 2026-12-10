/**
 * Optional Video Shotcraft route.
 * Upstream: https://github.com/Vincentwei1021/video-shotcraft (Apache-2.0).
 *
 * Shotcraft is an agent skill built on Remotion (Remotion has its own license
 * terms: free for individuals and small teams; companies may need a paid
 * license). This adapter only probes for an installed checkout and discovers
 * recipe cards; it never installs anything and never renders by itself.
 * Fallback route: HyperFrames / FFmpeg product shots.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";

export const SHOTCRAFT_LICENSE = "Apache-2.0 (recipe docs); Remotion runtime has its own license terms";

export function shotcraftCandidates(dir) {
  return [
    dir || process.env.AVS_SHOTCRAFT_DIR || null,
    path.join(ROOT, "reference-libs", "video-shotcraft"),
    path.join(process.env.HOME || "", ".claude", "skills", "video-shotcraft"),
    path.join(process.env.HOME || "", ".codex", "skills", "video-shotcraft")
  ].filter(Boolean);
}

/**
 * @returns {{name:string, available:boolean, capability:string, license:string, fallback:string, dir:string|null, reason:string}}
 */
export function probeShotcraft(dir) {
  const found = shotcraftCandidates(dir).find(c =>
    fs.existsSync(path.join(c, "SKILL.md")) || fs.existsSync(path.join(c, "references", "shots"))
  ) || null;
  return {
    name: "video-shotcraft",
    available: !!found,
    capability: found ? "optional" : "planned",
    license: SHOTCRAFT_LICENSE,
    fallback: "hyperframes/ffmpeg product shots",
    dir: found,
    reason: found
      ? `Recipe library found at ${found}; port only compatible recipes with Apache-2.0 attribution and review Remotion licensing before rendering.`
      : "Not installed. Product shots use HyperFrames/FFmpeg recipes; set AVS_SHOTCRAFT_DIR to an installed checkout to enable discovery."
  };
}

/**
 * Discover shot recipe cards in an installed checkout:
 * references/shots/<category>/<card>.md. Unavailable results are structured,
 * never an exception, so callers can fall back cleanly.
 */
export function listShotRecipes(dir) {
  const probe = probeShotcraft(dir);
  if (!probe.available || !probe.dir) {
    return { status: "unavailable", reason: probe.reason, fallback: "hyperframes/ffmpeg product shots", recipes: [] };
  }
  const root = path.join(probe.dir, "references", "shots");
  if (!fs.existsSync(root)) {
    return { status: "unavailable", reason: `No references/shots directory at ${root}`, fallback: "hyperframes/ffmpeg product shots", recipes: [] };
  }
  const recipes = [];
  for (const category of fs.readdirSync(root).sort()) {
    const catDir = path.join(root, category);
    if (!fs.statSync(catDir).isDirectory()) continue;
    for (const file of fs.readdirSync(catDir).sort()) {
      if (!file.endsWith(".md")) continue;
      recipes.push({ category, id: file.replace(/\.md$/, ""), file: path.join(catDir, file) });
    }
  }
  return { status: "ok", source: "video-shotcraft", license: SHOTCRAFT_LICENSE, recipes };
}
