/**
 * avs validate / render - load the agent-authored edit.json, validate it and render it.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../paths.mjs";
import { cliError, readJson, writeJson } from "../lib.mjs";
import { loadProject, projectDir } from "../../studio/project.mjs";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { validateEdit, loadEffectRegistry } from "../../engines/ffmpeg/compile.mjs";
import { renderEdit } from "../../engines/ffmpeg/render.mjs";
import { prerenderOverlays } from "../../engines/hyperframes/adapter.mjs";

export function loadAndValidateEdit(slug, flags = {}) {
  const project = loadProject(slug);
  const editPath = flags.edit ? path.resolve(flags.edit) : path.join(projectDir(slug), "edits", "edit.json");
  if (!fs.existsSync(editPath)) throw cliError(`no edit.json at ${editPath} - the agent authors it first`, 3);
  const edit = readJson(editPath);
  const schemaErrors = validateAgainstSchema("edit.schema.json", edit);
  const effects = loadEffectRegistry(ROOT);
  const semantic = schemaErrors.length ? [] : validateEdit(edit, {
    effects,
    mediaExists: (p) => { try { return fs.existsSync(p); } catch { return false; } },
    contract: loadTemplateContract(edit.template?.id)
  });
  const errors = [...schemaErrors, ...semantic.map(m => ({ field: "edit", message: m }))];
  return { project, edit, editPath, errors };
}

export function validateCommand(slug, flags = {}) {
  const { edit, editPath, errors } = loadAndValidateEdit(slug, flags);
  if (errors.length) throw cliError(`edit.json is invalid:\n` + errors.map(e => `  ${e.field}: ${e.message}`).join("\n"), 3, { errors });
  return { ok: true, file: editPath, clips: edit.tracks.reduce((n, t) => n + t.clips.length, 0), durationFrames: edit.tracks.find(t => t.type === "video")?.clips.reduce((n, c, i) => i ? n + c.durationFrames - (c.transitionIn?.durationFrames || 0) : c.durationFrames, 0) };
}

/** Template contract (with cutSec) when the edit names a known template; null otherwise. */
export function loadTemplateContract(templateId) {
  if (!templateId) return null;
  const file = path.join(ROOT, "templates", templateId, "contract.json");
  return fs.existsSync(file) ? readJson(file) : null;
}

export async function renderCommand(slug, flags = {}) {
  const { project, edit, errors } = loadAndValidateEdit(slug, flags);
  if (errors.length) throw cliError(`edit.json is invalid:\n` + errors.map(e => `  ${e.field}: ${e.message}`).join("\n"), 3, { errors });
  const draft = !!flags.draft && !flags.final;
  const workDir = path.join(projectDir(slug), "cache", "render", draft ? "draft" : "final");
  fs.mkdirSync(workDir, { recursive: true });
  const outFile = flags.out
    ? path.resolve(flags.out)
    : path.join(projectDir(slug), "renders", `${slug}-${draft ? "draft" : "final"}.mp4`);

  const brandTokens = loadBrandTokens(project);
  const overlayRenders = await prerenderOverlays(edit, { workDir, projectSlug: slug });

  if (flags["dry-run"]) {
    return { ok: true, dryRun: true, outFile, overlayRenders: Object.keys(overlayRenders) };
  }

  const receipt = renderEdit(edit, { outFile, workDir, brandTokens, draft, overlayRenders });
  receipt.projectId = slug;
  receipt.editRevision = edit.project?.revision;
  receipt.finishedAt = new Date().toISOString();
  writeJson(path.join(projectDir(slug), "logs", "render-latest.json"), receipt);
  writeJson(path.join(projectDir(slug), "logs", "render-" + path.basename(outFile) + ".json"), receipt);
  return receipt;
}

function loadBrandTokens(project) {
  const lockFile = path.join(projectDir(project.id), "handoff", "brand-lock.json");
  if (fs.existsSync(lockFile)) {
    const lock = readJson(lockFile);
    const bundle = lock.bundleDir ? path.join(ROOT, lock.bundleDir) : null;
    if (bundle && fs.existsSync(path.join(bundle, "tokens.json"))) return readJson(path.join(bundle, "tokens.json"));
  }
  const neutral = path.join(ROOT, "brands", "neutral", "tokens.json");
  return fs.existsSync(neutral) ? readJson(neutral) : {};
}
