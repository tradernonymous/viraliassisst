/**
 * AV-02 param validation - the typed params schema for every element.
 *
 * One table instead of a dependency: each element in elements/manifest.json
 * has a schema here of { param: { type, required, min, max, enum, default } }.
 * validateElementParams() is what the CLI and the overlay writer call before
 * anything is rendered, so a bad param fails with a field name and a reason
 * instead of producing a broken composition.
 *
 * Determinism note: every param is either a literal or a token NAME (a string
 * like "accent"); the element resolves token names against the brand theme.
 */

const T = {
  string: (v) => typeof v === "string",
  number: (v) => typeof v === "number" && Number.isFinite(v),
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === "boolean",
  array: (v) => Array.isArray(v),
  object: (v) => v !== null && typeof v === "object" && !Array.isArray(v)
};

/** Common fields every element accepts. */
const COMMON = {
  atSec: { type: "number", min: 0, default: 0 },
  durationSec: { type: "number", min: 0.1, max: 120 }
};

/** @type {Record<string, Record<string, object>>} element id -> param schema */
export const PARAM_SCHEMAS = {
  "animated-caption": { ...COMMON, text: { type: "string", required: true }, style: { type: "string", enum: ["kinetic", "karaoke", "minimal", "editorial"] }, maxChars: { type: "integer", min: 4, max: 120 } },
  "lower-third": { ...COMMON, title: { type: "string", required: true }, subtitle: { type: "string" }, align: { type: "string", enum: ["left", "center", "right"] } },
  "kinetic-text": { ...COMMON, words: { type: "array", required: true }, style: { type: "string", enum: ["stacked", "word-by-word", "letter-bounce", "typewriter"] }, emphasis: { type: "array" } },
  "shape-wipe": { ...COMMON, shape: { type: "string", enum: ["circle", "rect", "diamond", "star"] }, direction: { type: "string", enum: ["in", "out", "left", "right", "up", "down"] } },
  "sticker-badge": { ...COMMON, label: { type: "string", required: true }, tone: { type: "string", enum: ["accent", "success", "warning", "danger", "primary"] }, overshoot: { type: "boolean" } },
  "progress-bar": { ...COMMON, valueMax: { type: "number", min: 1 }, tone: { type: "string", enum: ["accent", "primary", "success"] } },
  counter: { ...COMMON, from: { type: "number" }, to: { type: "number", required: true }, decimals: { type: "integer", min: 0, max: 4 }, prefix: { type: "string" }, suffix: { type: "string" } },
  "ticker-strip": { ...COMMON, items: { type: "array", required: true }, speed: { type: "number", min: 1 } },
  "logo-reveal": { ...COMMON, asset: { type: "string", required: true }, reveal: { type: "string", enum: ["scale-pop", "mask-wipe", "fade"] } },
  "background-gradient": { durationSec: { type: "number", min: 0.1 }, from: { type: "string" }, to: { type: "string" }, angle: { type: "number" } },
  "background-grid": { durationSec: { type: "number", min: 0.1 }, cellPercent: { type: "number", min: 1, max: 50 }, opacity: { type: "number", min: 0, max: 1 } },
  "background-noise": { durationSec: { type: "number", min: 0.1 }, seed: { type: "integer", min: 0 }, intensity: { type: "number", min: 0, max: 1 } },
  "background-particles": { durationSec: { type: "number", min: 0.1 }, count: { type: "integer", min: 1, max: 400 }, seed: { type: "integer", min: 0 }, speed: { type: "number", min: 0 } },
  "bar-chart": { ...COMMON, values: { type: "array", required: true }, labels: { type: "array" } },
  "line-chart": { ...COMMON, values: { type: "array", required: true }, labels: { type: "array" } },
  "coin-3d": { radius: { type: "number", min: 0.1 }, thickness: { type: "number", min: 0.01 }, material: { type: "string", enum: ["matte", "glossy", "metallic-gold", "glass"] }, turntable: { type: "boolean" }, durationSec: { type: "number", min: 0.1 } },
  "logo-extrude-3d": { asset: { type: "string", required: true }, depth: { type: "number", min: 0.01 }, material: { type: "string", enum: ["matte", "glossy", "metallic-gold", "glass"] }, turntable: { type: "boolean" }, durationSec: { type: "number", min: 0.1 } },
  "card-3d": { width: { type: "number", min: 0.1 }, height: { type: "number", min: 0.1 }, tiltX: { type: "number" }, tiltY: { type: "number" }, material: { type: "string", enum: ["matte", "glossy", "metallic-gold", "glass"] }, durationSec: { type: "number", min: 0.1 } },
  "text-extrude-3d": { text: { type: "string", required: true }, depth: { type: "number", min: 0.01 }, material: { type: "string", enum: ["matte", "glossy", "metallic-gold", "glass"] }, turntable: { type: "boolean" }, durationSec: { type: "number", min: 0.1 } }
};

/**
 * Validate params for one element.
 * @returns {{ok:boolean, errors:Array<{field:string,message:string}>, params:object}} params with defaults applied
 */
export function validateElementParams(elementId, params = {}, manifest = null) {
  const schema = PARAM_SCHEMAS[elementId];
  const errors = [];
  if (!schema) return { ok: false, errors: [{ field: "element", message: `unknown element "${elementId}"` }], params: {} };
  const declared = manifest?.elements?.find(e => e.id === elementId)?.params;
  if (declared) for (const k of Object.keys(params || {})) if (!declared.includes(k)) errors.push({ field: k, message: `not a declared param of ${elementId} (declared: ${declared.join(", ")})` });
  const out = {};
  for (const [field, rule] of Object.entries(schema)) {
    const v = params[field];
    if (v === undefined) {
      if (rule.required) errors.push({ field, message: "required" });
      else if (rule.default !== undefined) out[field] = rule.default;
      continue;
    }
    if (!T[rule.type]?.(v)) { errors.push({ field, message: `expected ${rule.type}, got ${Array.isArray(v) ? "array" : typeof v}` }); continue; }
    if (rule.enum && !rule.enum.includes(v)) { errors.push({ field, message: `expected one of ${rule.enum.join("|")}` }); continue; }
    if (rule.min != null && v < rule.min) { errors.push({ field, message: `must be >= ${rule.min}` }); continue; }
    if (rule.max != null && v > rule.max) { errors.push({ field, message: `must be <= ${rule.max}` }); continue; }
    out[field] = v;
  }
  return { ok: errors.length === 0, errors, params: out };
}
