/**
 * Optional external Concat route.
 * Upstream: https://github.com/jub0t/Concat (AGPL-3.0-or-later).
 *
 * License boundary: AGPL code is never vendored or linked into this repo.
 * Concat may only run as a separate process the user installed and explicitly
 * requested. By default every operation returns a structured unsupported or
 * unavailable result and the caller renders with the FFmpeg compiler.
 *
 * Detection never spawns a shell: PATH is scanned with fs.accessSync.
 */
import fs from "node:fs";
import path from "node:path";

export const CONCAT_LICENSE = "AGPL-3.0-or-later (external process only; never vendored)";

/** Find an executable on PATH without spawning anything. */
export function findOnPath(bin) {
  if (!bin) return null;
  if (bin.includes("/")) {
    try { fs.accessSync(bin, fs.constants.X_OK); return bin; } catch { return null; }
  }
  for (const dir of String(process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, bin);
    try { fs.accessSync(candidate, fs.constants.X_OK); return candidate; } catch { /* keep looking */ }
  }
  return null;
}

/**
 * Availability probe for the external route.
 * @returns {{name:string, available:boolean, capability:string, license:string, fallback:string, reason:string, bin:string|null}}
 */
export function probeConcat({ bin = process.env.AVS_CONCAT_BIN || "concat" } = {}) {
  const found = findOnPath(bin);
  return {
    name: "concat",
    available: !!found,
    capability: found ? "optional" : "planned",
    license: CONCAT_LICENSE,
    fallback: "ffmpeg",
    bin: found,
    reason: found
      ? `Detected at ${found}. The external route stays off unless the user requests it for a project; AGPL terms apply to Concat itself.`
      : `"${bin}" not found on PATH. The FFmpeg compiler is the default and only active route.`
  };
}

/** Which edit operations the external route could accept, for capability reports. */
export function concatTimelineSupport(edit = {}) {
  const hasTransition = (edit.tracks || []).some(t => (t.clips || []).some(c => c.transitionIn));
  const hasOverlay = (edit.tracks || []).some(t => t.type === "overlay" || t.type === "audio");
  return {
    trims: "supported",
    hardCuts: "supported",
    transitions: hasTransition ? "supported-by-concat, unverified-in-avs" : "not-used",
    overlaysAndAudio: hasOverlay ? "supported-by-concat, unverified-in-avs" : "not-used",
    note: "Operations are reported from Concat's documented feature set; this build ships no client, so none are executed here."
  };
}

/**
 * Render entry point for the external route. Always safe to call: with no
 * installed Concat (the default) it returns a structured fallback result and
 * never starts a process.
 * @returns {{status:string, reason:string, fallback:string, probe:object}}
 */
export function renderWithConcat(opts = {}) {
  const probe = probeConcat(opts);
  if (!probe.available) {
    return { status: "unavailable", reason: probe.reason, fallback: "ffmpeg", probe };
  }
  return {
    status: "unsupported",
    reason: "Concat is installed but this build ships no JSON-RPC client for it; rendering stays on the FFmpeg compiler. Implement a client only after the user opts in, under AGPL process boundaries.",
    fallback: "ffmpeg",
    probe
  };
}
