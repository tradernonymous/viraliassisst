import test from "node:test";
import assert from "node:assert/strict";
import { validateAgainstSchema } from "../../studio/validate.mjs";
import { ensureFixture, baseEdit } from "../helpers.mjs";

const media = ensureFixture();

test("a representative edit validates against the edit schema", () => {
  const errors = validateAgainstSchema("edit.schema.json", baseEdit(media));
  assert.deepEqual(errors, []);
});

test("unknown top-level fields are rejected", () => {
  const edit = baseEdit(media);
  edit.shellCommand = "rm -rf /";
  const errors = validateAgainstSchema("edit.schema.json", edit);
  assert.ok(errors.length > 0);
});

test("bad effect shape is rejected", () => {
  const edit = baseEdit(media);
  edit.tracks[0].clips[0].effects[0].id = 42;
  assert.ok(validateAgainstSchema("edit.schema.json", edit).length > 0);
});

test("production request validates structurally", () => {
  const production = {
    schemaVersion: 1,
    media: { sources: [{ path: media, role: "primary" }] },
    production: { mode: "auto-clipper", platform: "tiktok", aspect: "auto", duration: "auto" },
    template: { template: "auto", templateSource: "builtin" },
    creative: { freedom: "balanced", intensity: "auto", captions: "auto", reframing: "auto", grading: "auto", enhancements: "auto" },
    brand: { brandSource: "neutral" },
    audio: { audioSource: "preserve", language: "auto", music: "auto", sfx: "auto" },
    delivery: { cta: "none", instructions: "", resources: "standard" }
  };
  assert.deepEqual(validateAgainstSchema("production.schema.json", production), []);
});
