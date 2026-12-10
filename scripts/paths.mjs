import path from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root, resolved from this file (scripts/paths.mjs). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
