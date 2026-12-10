import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createProject, addSource, projectDir, loadProject } from "../../studio/project.mjs";
import { normalizeProduction, compileHandoff } from "../../studio/compiler.mjs";
import { renderCommand, validateCommand } from "../../scripts/commands/render.mjs";
import { qaCommand, packageCommand } from "../../scripts/commands/qa.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

test("full local pipeline: project -> handoff -> edit -> render -> qa -> package", { timeout: 180000 }, async () => {
  const slug = `test-${process.pid}`;
  const media = ensureFixture("pipeline.mp4", { w: 320, h: 180, dur: 4 });
  createProject(slug, { name: "Pipeline test" });
  const project = loadProject(slug);
  try {
    await addSource(project, media, "primary");
    const fresh = loadProject(slug);

    const values = normalizeProduction({ template: "AV-01", aspect: "16x9", platform: "youtube", captions: "kinetic" });
    const { files, production } = compileHandoff(fresh, values);
    const hdir = path.join(projectDir(slug), "handoff");
    fs.mkdirSync(hdir, { recursive: true });
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(hdir, name), content);
    assert.ok(production.digest.startsWith("sha256:"));
    assert.ok(fs.existsSync(path.join(hdir, "agent-prompt.md")));

    const edit = baseEdit(media);
    edit.project.id = slug;
    edit.template = { id: "AV-01", revision: 1, mode: "auto-clipper" };
    fs.writeFileSync(path.join(projectDir(slug), "edits", "edit.json"), JSON.stringify(edit, null, 2));

    const check = validateCommand(slug);
    assert.equal(check.ok, true);
    assert.equal(check.durationFrames, 60);

    const receipt = await renderCommand(slug, { draft: true });
    assert.ok(fs.existsSync(receipt.output));
    assert.equal(receipt.draft, true);

    const qa = await qaCommand(slug);
    assert.ok(qa.checks.length > 10);
    assert.equal(qa.ok, true, "QA failed: " + qa.failed.join(", "));

    const pkg = await packageCommand(slug);
    assert.ok(pkg.ok);
    assert.ok(fs.existsSync(path.join(projectDir(slug), "output", "clip-01.mp4")));
    assert.ok(fs.existsSync(path.join(projectDir(slug), "output", "timeline.otio")));
  } finally {
    fs.rmSync(projectDir(slug), { recursive: true, force: true });
  }
});
