import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createProject, addSource, projectDir, loadProject } from "../../studio/project.mjs";
import { normalizeProduction, compileHandoff } from "../../studio/compiler.mjs";
import { resolveBrandLock } from "../../engines/adapters/brand.mjs";
import { renderCommand, validateCommand } from "../../scripts/commands/render.mjs";
import { qaCommand } from "../../scripts/commands/qa.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

/**
 * Template acceptance (plan section 7): AV-12/AV-13 must produce real draft and
 * final renders in both aspect ratios and pass QA - layout HTML alone is not
 * "shipped".
 */
const CASES = [
  { tpl: "AV-12", aspect: "9x16", w: 180, h: 320 },
  { tpl: "AV-12", aspect: "16x9", w: 320, h: 180 },
  { tpl: "AV-13", aspect: "9x16", w: 180, h: 320 },
  { tpl: "AV-13", aspect: "16x9", w: 320, h: 180 }
];

test("AV-12 and AV-13: draft + final render and QA in 9:16 and 16:9",
  { timeout: 600000 }, async () => {
    const media = ensureFixture("acceptance.mp4", { w: 320, h: 180, dur: 4 });

    for (const cfg of CASES) {
      const slug = `accept-${cfg.tpl.toLowerCase().replace("-", "")}-${cfg.aspect.replace("x", "")}-${process.pid}`;
      createProject(slug, { name: `Acceptance ${cfg.tpl} ${cfg.aspect}` });
      try {
        const project = loadProject(slug);
        await addSource(project, media, "primary");
        const fresh = loadProject(slug);

        const values = normalizeProduction({
          template: cfg.tpl, aspect: cfg.aspect, platform: cfg.aspect === "9x16" ? "tiktok" : "youtube",
          captions: "kinetic", objective: "auto"
        });
        const { files, production } = compileHandoff(fresh, values);
        const hdir = path.join(projectDir(slug), "handoff");
        fs.mkdirSync(hdir, { recursive: true });
        for (const [name, content] of Object.entries(files)) {
          fs.writeFileSync(path.join(hdir, name), content);
        }
        assert.ok(fs.existsSync(path.join(hdir, "capabilities.json")), "capability report written");

        const edit = baseEdit(media);
        edit.project.id = slug;
        edit.output.width = cfg.w;
        edit.output.height = cfg.h;
        edit.template = { id: cfg.tpl, revision: 1, mode: "auto-clipper" };
        edit.intent = { objective: "viral-montage", timing: "music", captionMode: "burned", audioMode: "speech", route: "ffmpeg" };
        fs.writeFileSync(path.join(projectDir(slug), "edits", "edit.json"), JSON.stringify(edit, null, 2));

        const check = validateCommand(slug);
        assert.equal(check.ok, true, `${cfg.tpl} ${cfg.aspect} validate failed`);

        const draft = await renderCommand(slug, { draft: true });
        assert.ok(fs.existsSync(draft.output), `${cfg.tpl} ${cfg.aspect} draft exists`);

        const final = await renderCommand(slug, {});
        assert.ok(fs.existsSync(final.output), `${cfg.tpl} ${cfg.aspect} final exists`);
        assert.equal(final.draft, false);
        assert.equal(final.durationFrames, 60);
        assert.equal(final.audioSilent, false);

        const probe = await probeMedia(final.output);
        const v = probe.streams.find(s => s.kind === "video");
        assert.equal(v.width, cfg.w, `${cfg.tpl} ${cfg.aspect} width`);
        assert.equal(v.height, cfg.h, `${cfg.tpl} ${cfg.aspect} height`);
        assert.ok(probe.streams.some(s => s.kind === "audio"), "audio stream present");

        const qa = await qaCommand(slug);
        assert.equal(qa.ok, true, `QA failed for ${cfg.tpl} ${cfg.aspect}: ${qa.failed.join(", ")}`);

        // Source untouched.
        const stat = fs.statSync(media);
        assert.ok(stat.size > 0);
      } finally {
        fs.rmSync(projectDir(slug), { recursive: true, force: true });
      }
    }
  });

test("brand isolation: neutral, demo-alpha and demo-beta resolve to distinct locks", () => {
  const mk = (brandSource, brandValue) => resolveBrandLock({ brandSource, brandValue, projectDir: "/tmp/opencode/avs-brand-probe" });

  const neutral = mk("neutral", "");
  const alpha = mk("saved", "demo-alpha");
  const beta = mk("saved", "demo-beta");

  const digests = [neutral.lockDigest, alpha.lockDigest, beta.lockDigest];
  assert.equal(new Set(digests).size, 3, "every brand resolves to a distinct lock digest");

  assert.equal(neutral.brandId, "neutral");
  assert.equal(alpha.brandId, "demo-alpha");
  assert.equal(beta.brandId, "demo-beta");

  const accentOf = (lock) => lock.tokenHash;
  assert.notEqual(accentOf(alpha), accentOf(beta), "token hashes differ");
  assert.notEqual(accentOf(alpha), accentOf(neutral));
  assert.notEqual(accentOf(beta), accentOf(neutral));

  // Each lock only ever names its own bundle directory (no cross-brand leakage).
  assert.ok(String(alpha.bundleDir ?? "").endsWith(path.join("brands", "demo-alpha")), `alpha bundleDir ${alpha.bundleDir}`);
  assert.ok(String(beta.bundleDir ?? "").endsWith(path.join("brands", "demo-beta")), `beta bundleDir ${beta.bundleDir}`);

  // Bundles carry no third-party assets.
  for (const dir of ["brands/demo-alpha", "brands/demo-beta"]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "asset-manifest.json"), "utf8"));
    assert.deepEqual(manifest.assets, [], `${dir} ships no assets`);
  }
});
