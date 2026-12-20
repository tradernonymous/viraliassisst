import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";
import { HOOK_FORMULAS, PILLARS, planToMarkdown, beatPlan, validatePlan } from "../../templates/AV-02/planning/plan.mjs";
import { loadStylePresets } from "../../templates/AV-02/styles/compose.mjs";

const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const timing = () => read("templates/AV-02/contract.json").timingConstraints;

test("AV-02 every preset declares a known hook formula and pillar", () => {
  for (const p of loadStylePresets().presets) {
    assert.ok(HOOK_FORMULAS[p.planning?.hookFormula], `${p.id} hook formula exists`);
    assert.ok(PILLARS.includes(p.planning?.pillar), `${p.id} pillar exists`);
  }
});

test("AV-02 beat plans are producible at 15 / 30 / 60 s", () => {
  const t = timing();
  for (const p of loadStylePresets().presets) {
    for (const durationSec of [15, 30, 60]) {
      const plan = beatPlan(p, { durationSec, fps: 30, timing: t });
      assert.deepEqual(plan.checks, [], `${p.id} @ ${durationSec}s`);
      assert.equal(plan.beats[0].kind, "hook");
      assert.equal(plan.beats[0].fromFrame, 0);
      assert.equal(plan.beats.at(-1).kind, "cta");
      assert.equal(plan.beats.at(-1).toFrame, plan.totalFrames);
      assert.ok(plan.beats.at(-1).holdFrames >= 30 && plan.beats.at(-1).holdFrames <= 45);
      assert.ok(plan.hook.windowSec <= t.hookMaxSec);
      // beats are contiguous
      for (let i = 1; i < plan.beats.length; i++) assert.equal(plan.beats[i].fromFrame, plan.beats[i - 1].toFrame);
    }
  }
});

test("AV-02 plan validation catches what it should", () => {
  const plan = beatPlan(loadStylePresets().presets.find(p => p.id === "hook-first"), { durationSec: 30, fps: 30, timing: timing() });
  assert.deepEqual(validatePlan(plan), []);

  const gap = structuredClone(plan);
  gap.beats[2].fromFrame += 1;
  assert.ok(validatePlan(gap).some(e => /does not start where/.test(e.message)), "a gap between beats is caught");

  const longHook = structuredClone(plan);
  longHook.beats[0].frames += 45;
  longHook.beats[0].toFrame += 45;
  assert.ok(validatePlan(longHook).some(e => e.field === "beats[0].frames"), "an over-long hook is caught");

  const shortCta = structuredClone(plan);
  const last = shortCta.beats.at(-1);
  last.fromFrame = last.toFrame - 20;
  last.frames = 20;
  assert.ok(validatePlan(shortCta).some(e => e.field === "cta"), "a short CTA is caught");

  const noElement = structuredClone(plan);
  noElement.beats[3].heroElement = "";
  assert.ok(validatePlan(noElement).some(e => /names no element/.test(e.message)), "a beat without an element is caught");
});

test("AV-02 plan markdown carries the hook, the beat table and the gates", () => {
  const plan = beatPlan(loadStylePresets().presets.find(p => p.id === "glitch-hype"), { durationSec: 30, fps: 30, timing: timing() });
  const md = planToMarkdown(plan);
  assert.match(md, /Hook \*\*T2 Pattern interrupt\*\*/);
  assert.match(md, /\| # \| kind \| frames \|/);
  assert.match(md, /`treatment_locked`/);
  assert.match(md, /Plan passes its checks\./);
});
