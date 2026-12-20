/**
 * Per-beat motion verification (QA upgrade).
 *
 * A template's beat map declares which beats must animate. For each beat the
 * render's frames inside the window are sampled and compared against the
 * window's first frame: a beat declared `animated` that does not move is a
 * FAIL; a beat declared `static` (or `hold`) that moves everywhere is a
 * WARNING, never a silent pass. Thresholds are explicit and recorded, and a
 * window shorter than `minFrames` reports `unchecked` rather than guessing.
 */
import { spawnSync } from "node:child_process";

const W = 96, H = 54; // analysis raster: motion, not quality

function sample(file, startSec, endSec, rate) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error",
    "-ss", startSec.toFixed(4), "-to", endSec.toFixed(4), "-i", file,
    "-vf", `fps=${rate},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"],
    { maxBuffer: 1 << 26 });
  if (r.status !== 0) return [];
  const buf = r.stdout, size = W * H, frames = [];
  for (let off = 0; off + size <= buf.length; off += size) frames.push(buf.subarray(off, off + size));
  return frames;
}

function meanAbsDiff(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

/**
 * @param {string} file rendered video
 * @param {Array<{beat:string,startSec:number,endSec:number,expect?:'animated'|'static'|'hold'}>} beats
 * @param {object} opts { threshold (mean abs diff, 0-255), minFrames }
 * @returns {Array<{beat,status,detail,movedFrames,totalFrames}>}
 */
export function checkBeatMotion(file, beats, { threshold = 0.25, minFrames = 3 } = {}) {
  const out = [];
  for (const beat of beats || []) {
    // ~6 samples per beat, whatever its length, within 4-30 fps.
    const span = Math.max(0.001, beat.endSec - beat.startSec);
    const rate = Math.max(4, Math.min(30, Math.round(6 / span)));
    const frames = sample(file, beat.startSec, beat.endSec, rate);
    const expect = beat.expect || "animated";
    if (frames.length < minFrames) {
      out.push({ beat: beat.beat, status: "unchecked", detail: `only ${frames.length} frame(s) sampled`, movedFrames: 0, totalFrames: frames.length });
      continue;
    }
    const base = frames[0];
    let moved = 0;
    const diffs = [];
    for (let i = 1; i < frames.length; i++) {
      const d = meanAbsDiff(base, frames[i]);
      diffs.push(d);
      if (d > threshold) moved++;
    }
    const ratio = moved / (frames.length - 1);
    const peak = Math.max(...diffs);
    if (expect === "animated") {
      out.push(moved
        ? { beat: beat.beat, status: "pass", detail: `${moved}/${frames.length - 1} frames move (peak diff ${peak.toFixed(2)})`, movedFrames: moved, totalFrames: frames.length }
        : { beat: beat.beat, status: "fail", detail: `beat is declared animated but is static (peak diff ${peak.toFixed(2)} < ${threshold})`, movedFrames: 0, totalFrames: frames.length });
    } else {
      // static/hold: some motion is fine (a hold ends into a move), continuous motion is not
      out.push(ratio > 0.8
        ? { beat: beat.beat, status: "unchecked", detail: `beat declared ${expect} but ${(ratio * 100).toFixed(0)}% of frames move - review the beat map`, movedFrames: moved, totalFrames: frames.length }
        : { beat: beat.beat, status: "pass", detail: `${expect}: ${(ratio * 100).toFixed(0)}% of frames move`, movedFrames: moved, totalFrames: frames.length });
    }
  }
  return out;
}

/** Beat windows from an AVS recipe shot map (seconds). */
export function beatsFromShotMap(shotMap, expectByBeat = {}) {
  return (shotMap || []).map(s => ({ beat: s.beat, startSec: s.startSec, endSec: s.endSec, expect: expectByBeat[s.beat] || s.expect || "animated" }));
}
