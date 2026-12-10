import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../scripts/paths.mjs";

let cached = null;

export function loadOptions() {
  if (cached) return cached;
  cached = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "studio-options.json"), "utf8"));
  return cached;
}

/** All pickers flattened, with their group. */
export function allPickers(options = loadOptions()) {
  return options.groups.flatMap(g => g.pickers.map(p => ({ ...p, group: g.id })));
}

/** Default values for every picker. */
export function defaultValues(options = loadOptions()) {
  const out = {};
  for (const p of allPickers(options)) out[p.id] = structuredClone(p.default);
  return out;
}

export function pickerById(id, options = loadOptions()) {
  return allPickers(options).find(p => p.id === id);
}

/** A picker is visible when every `when` condition matches an allowed value. */
export function isVisible(picker, values) {
  if (!picker.when) return true;
  return Object.entries(picker.when).every(([key, allowed]) => allowed.includes(values[key]));
}

export function visiblePickers(values, options = loadOptions()) {
  return allPickers(options).filter(p => isVisible(p, values));
}

/**
 * Validate a flat choice map against the option catalogue.
 * Returns an array of {field, message}. Empty means valid.
 */
export function validateChoices(values, options = loadOptions()) {
  const errors = [];
  const pickers = allPickers(options);
  const byId = new Map(pickers.map(p => [p.id, p]));
  for (const [id, value] of Object.entries(values)) {
    const p = byId.get(id);
    if (!p) { errors.push({ field: id, message: "unknown picker" }); continue; }
    if (p.type === "select") {
      const ids = p.options.map(o => o.id);
      if (!ids.includes(value)) errors.push({ field: id, message: `"${value}" is not one of ${ids.join(", ")}` });
    }
    if (p.type === "number") {
      if (typeof value !== "number" || Number.isNaN(value)) errors.push({ field: id, message: "must be a number" });
      else if (p.min !== undefined && value < p.min) errors.push({ field: id, message: `must be >= ${p.min}` });
      else if (p.max !== undefined && value > p.max) errors.push({ field: id, message: `must be <= ${p.max}` });
    }
  }
  for (const p of pickers) {
    if (p.type === "select" && values[p.id] === undefined) errors.push({ field: p.id, message: "missing" });
  }
  return errors;
}
