/**
 * Motion recipes (registry effect gsap-timeline): pure injection into a
 * composition's HTML. The overlay's own paused timeline stays authoritative;
 * each recipe appends one focal tween that starts at an absolute time.
 * Deterministic: frames -> seconds, no wall clock, no randomness.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";

export function loadMotionRecipes(root = ROOT) {
  const file = path.join(root, "engines", "hyperframes", "recipes.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { recipes: {} };
}

/**
 * Append recipe tweens to a composition.
 * Injection point: the composition's `<script>` that registers
 * `window.__timelines[...]`. Recipes run after registration, on the same
 * timeline object, so seeking by frame plays the overlay and the recipes.
 * @returns {string} html with recipes applied
 */
export function applyMotion(html, motions, { fps = 30, recipes = loadMotionRecipes().recipes, compositionId = null } = {}) {
  if (!motions?.length) return html;
  const blocks = [];
  for (const m of motions) {
    const def = recipes[m.recipe];
    if (!def) throw Object.assign(new Error(`unknown motion recipe "${m.recipe}" (known: ${Object.keys(recipes).join(", ")})`), { code: 3 });
    const params = { ...(def.defaults || {}), ...(m.params || {}) };
    const frames = m.durationFrames ?? params.durationFrames ?? 12;
    const at = (m.atFrame ?? 0) / fps;
    const selector = m.target ? JSON.stringify(m.target) : null;
    blocks.push(
      `(function(){var root=${selector ? `document.querySelector(${selector})` : "document.getElementById('stage')"};` +
      `if(!root){throw new Error('motion target not found: ${(m.target || "#stage").replace(/'/g, "\\'")}');}` +
      `var params=${JSON.stringify(params)},at=${at.toFixed(4)},df=${frames},fps=${fps};` +
      `${def.code};})();`
    );
  }
  // Attach after the composition registers its timeline. The adapter renders
  // the file with a browser that runs scripts top-to-bottom; a second script
  // block at the end of body is the stable insertion point.
  const key = compositionId ? JSON.stringify(compositionId) : "null";
  const script = `<script>(function(){var T=window.__timelines||{};var tl=T[${key}]||Object.values(T)[0];if(!tl){throw new Error('motion: composition registered no window.__timelines entry');}${blocks.join("")}})();</script>`;
  return html.includes("</body>") ? html.replace("</body>", `${script}\n</body>`) : html + script;
}
