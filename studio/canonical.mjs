import crypto from "node:crypto";

/** Recursively sort object keys so output is stable regardless of insertion order. */
export function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}

/** Canonical JSON: sorted keys, two-space indent, trailing newline. */
export function canonicalJson(value) {
  return JSON.stringify(sortKeys(value), null, 2) + "\n";
}

export function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export function digestOf(value) {
  return "sha256:" + sha256(canonicalJson(value));
}
