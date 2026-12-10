import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { ROOT } from "../scripts/paths.mjs";

const ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true });
const validators = new Map();

function validatorFor(schemaName) {
  if (validators.has(schemaName)) return validators.get(schemaName);
  const file = path.join(ROOT, "config", "schemas", schemaName);
  if (!fs.existsSync(file)) throw new Error(`schema not found: ${schemaName}`);
  const schema = JSON.parse(fs.readFileSync(file, "utf8"));
  const validate = ajv.compile(schema);
  validators.set(schemaName, validate);
  return validate;
}

export function validateAgainstSchema(schemaName, data) {
  const validate = validatorFor(schemaName);
  if (validate(data)) return [];
  return (validate.errors || []).map(e => ({
    field: e.instancePath || e.params?.missingProperty || "",
    message: `${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ""}`
  }));
}
