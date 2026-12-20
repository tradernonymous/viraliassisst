/**
 * Pure edit.json -> FFmpeg command compiler.
 * No shell: the caller spawns the returned argv directly.
 */
import fs from "node:fs";
import path from "node:path";
import { buildAss, escapeFilterPath } from "./captions.mjs";

export const SUPPORTED_EFFECTS = new Set([
  "scale", "crop", "pad", "eq", "hue", "lut3d", "fade", "speed", "xfade", "zoompan",
  "overlay", "chromakey", "mask", "volume", "afade", "atempo", "highpass", "lowpass",
  "equalizer", "acompressor", "loudnorm", "silenceremove", "freeze"
]);

const r = (x) => (x && typeof x === "object" && "n" in x) ? x.n / x.d : Number(x);
const fpsOf = (edit) => r(edit.output.fps);
const secOfFrame = (frame, edit) => frame / fpsOf(edit);

export function loadEffectRegistry(root) {
  const file = path.join(root, "config", "effects.json");
  if (!fs.existsSync(file)) return new Map();
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  return new Map(data.effects.map(e => [e.id, e]));
}

/**
 * Semantic validation beyond JSON Schema.
 * @returns {string[]} errors
 */
export function validateEdit(edit, { effects = new Map(), mediaExists = () => true, contract = null } = {}) {
  const errors = [];
  const fps = fpsOf(edit);
  if (!(fps > 0)) errors.push("output.fps must be positive");
  if (edit.output.width % 2 || edit.output.height % 2) errors.push("output width/height must be even for yuv420p");
  const mediaIds = new Set((edit.media || []).map(m => m.id));
  for (const m of edit.media || []) {
    if (!mediaExists(m.path)) errors.push(`media ${m.id}: file not accessible: ${m.path}`);
  }
  const tracks = edit.tracks || [];
  for (const track of tracks) {
    for (const clip of track.clips || []) {
      if (clip.mediaId && !mediaIds.has(clip.mediaId)) errors.push(`clip ${clip.id}: unknown mediaId ${clip.mediaId}`);
      for (const eff of clip.effects || []) {
        const reg = effects.get(eff.id);
        if (!reg) errors.push(`clip ${clip.id}: effect "${eff.id}" is not in the registry`);
        else if (reg.version !== eff.version) errors.push(`clip ${clip.id}: effect "${eff.id}" version ${eff.version} != registry ${reg.version}`);
        else if (reg.engine === "hyperframes") errors.push(`clip ${clip.id}: effect "${eff.id}" belongs to HyperFrames, not FFmpeg`);
        if (!SUPPORTED_EFFECTS.has(eff.id)) errors.push(`clip ${clip.id}: effect "${eff.id}" is not implemented by the FFmpeg engine yet`);
      }
      if (clip.sourceIn && clip.sourceOut && r(clip.sourceOut) <= r(clip.sourceIn)) errors.push(`clip ${clip.id}: sourceOut must be greater than sourceIn`);
      const freezes = (clip.effects || []).filter(e => e.id === "freeze");
      if (freezes.length > 1) errors.push(`clip ${clip.id}: at most one freeze effect per clip`);
      if (typeof clip.audioOffsetFrames === "number" && clip.audioOffsetFrames < 0 && clip.sourceIn) {
        const lead = r(clip.sourceIn) + clip.audioOffsetFrames / fps;
        if (lead < 0) errors.push(`clip ${clip.id}: audioOffsetFrames ${clip.audioOffsetFrames} would read audio before the start of the source`);
      }
      if (clip.audioPolicy && !["keep", "mute"].includes(clip.audioPolicy)) {
        errors.push(`clip ${clip.id}: audioPolicy must be keep or mute`);
      }
    }
    if (track.type === "video") {
      const clips = [...(track.clips || [])].sort((a, b) => a.outputStartFrame - b.outputStartFrame);
      for (let i = 1; i < clips.length; i++) {
        const prev = clips[i - 1], cur = clips[i];
        const trans = cur.transitionIn?.durationFrames || 0;
        const expected = prev.outputStartFrame + prev.durationFrames - trans;
        if (cur.outputStartFrame !== expected) {
          errors.push(`track ${track.id}: clip ${cur.id} starts at frame ${cur.outputStartFrame}, expected ${expected} (${trans ? "with" : "without"} transition)`);
        }
        if (trans && (trans >= prev.durationFrames || trans >= cur.durationFrames)) {
          errors.push(`track ${track.id}: transition before ${cur.id} (${trans} frames) must be shorter than both clips`);
        }
      }
    }
  }
  if ((edit.captions?.cues || []).some(c => c.endFrame <= c.startFrame)) errors.push("caption cues must have endFrame > startFrame");
  errors.push(...validateTiming(edit, { contract }));
  return errors;
}

/**
 * Template timing law (V3 upgrade): when the edit names a template whose
 * contract ships `timingConstraints`, the video track's cut points must sit
 * on the contract's beat grid (seconds, tolerance in output frames, default 1).
 * Contract `cutSec`/`beatSec` wins; absent contract = no constraint, never a
 * silent pass dressed as a check.
 */
export function validateTiming(edit, { contract = null, toleranceFrames = 1 } = {}) {
  const tc = contract?.timingConstraints;
  if (!tc) return [];
  const fps = fpsOf(edit);
  const track = (edit.tracks || []).find(t => t.type === "video");
  if (!track) return [];
  const tol = (tc.toleranceFrames ?? toleranceFrames) / fps;
  const clips = [...track.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame);
  const errors = [];
  if (tc.minShotSec || tc.maxShotSec) {
    for (const c of clips) {
      const sec = c.durationFrames / fps;
      if (tc.minShotSec && sec < tc.minShotSec - tol) errors.push(`timing: clip ${c.id} is ${sec.toFixed(2)}s, below the contract minimum ${tc.minShotSec}s`);
      if (tc.maxShotSec && sec > tc.maxShotSec + tol) errors.push(`timing: clip ${c.id} is ${sec.toFixed(2)}s, above the contract maximum ${tc.maxShotSec}s`);
    }
  }
  // Beat grid lives either on the contract or inside timingConstraints (AV-15).
  // Element 0 is the timeline origin, not a cut: only interior boundaries are
  // compared against clip starts.
  const raw = contract.cutSec || tc.cutSec;
  const grid = raw?.length > 2 ? raw.slice(1, -1) : [];
  if (!grid?.length) return errors;
  const cutFrames = clips.slice(1).map(c => c.outputStartFrame);
  const expectedFrames = grid.map(s => Math.round(s * fps));
  const n = Math.min(cutFrames.length, expectedFrames.length);
  for (let i = 0; i < n; i++) {
    const drift = Math.abs(cutFrames[i] - expectedFrames[i]) / fps;
    if (drift > tol) errors.push(`timing: cut ${i + 1} at frame ${cutFrames[i]} (${(cutFrames[i] / fps).toFixed(2)}s) drifts ${drift.toFixed(2)}s from the contract grid (${(expectedFrames[i] / fps).toFixed(2)}s, tolerance ${(tol * 1000).toFixed(0)}ms)`);
  }
  return errors;
}

/* ---------------------------------- expressions ---------------------------------- */

function easeExpr(easing, p) {
  switch (easing) {
    case "easeOut": return `(1-pow(1-(${p}),2))`;
    case "easeIn": return `((${p})*(${p}))`;
    case "easeInOut": return `if(lt(${p},0.5),2*(${p})*(${p}),1-2*(1-(${p}))*(1-(${p})))`;
    case "easeOutCubic": return `(1-pow(1-(${p}),3))`;
    default: return `(${p})`;
  }
}

/** Piecewise interpolation over keyframes as an FFmpeg expression in `t`. */
function piecewise(tVar, keyframes, fps, fallback) {
  const kfs = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (!kfs.length) return String(fallback);
  if (kfs.length === 1) return String(kfs[0].value);
  const fi = `${tVar}*${fps}`;
  let expr = String(kfs[kfs.length - 1].value);
  for (let i = kfs.length - 2; i >= 0; i--) {
    const a = kfs[i], b = kfs[i + 1];
    const span = Math.max(1, b.frame - a.frame);
    const p = `((${fi}-${a.frame})/${span})`;
    const eased = easeExpr(b.easing || a.easing || "linear", p);
    const val = `${a.value}+(${b.value}-${a.value})*${eased}`;
    expr = `if(between(${fi},${a.frame},${b.frame}),${val},${expr})`;
  }
  return expr;
}

const even = (expr) => `floor((${expr})/2)*2`;

/**
 * Piecewise speed curve -> constant-speed segments (V3 §7/§20).
 * Points pin speed at output frames; speed is linearly interpolated between
 * points and held constant outside the point range. Each segment compiles
 * at its average speed. Source consumption is frame-rounded per segment
 * (cumulative) so the map hits the source window exactly; a curve that
 * needs more source than the clip window provides is a validation error,
 * never silent drift. Returns null when no curve is present.
 */
export function speedCurveSegments(clip, fps, srcDurSec) {
  const pts = clip.speedCurve?.points;
  if (!pts?.length) return null;
  if ((clip.effects || []).some(e => e.id === "freeze")) {
    throw Object.assign(new Error(`clip ${clip.id}: speedCurve cannot combine with freeze`), { code: 3 });
  }
  const sorted = [...pts].sort((a, b) => a.frame - b.frame);
  const dur = clip.durationFrames;
  const speedAt = (f) => {
    if (f <= sorted[0].frame) return sorted[0].speed;
    if (f >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1].speed;
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i], b = sorted[i + 1];
      if (f >= a.frame && f <= b.frame) {
        const span = Math.max(1, b.frame - a.frame);
        return a.speed + (b.speed - a.speed) * easeAt(b.easing || a.easing, (f - a.frame) / span);
      }
    }
    return sorted[sorted.length - 1].speed;
  };
  const bounds = [...new Set([0, ...sorted.map(p => p.frame).filter(f => f > 0 && f < dur), dur])].sort((a, b) => a - b);
  const segs = [];
  let srcCum = 0;
  for (let i = 0; i < bounds.length - 1; i++) {
    const f0 = bounds[i], f1 = bounds[i + 1];
    // Average speed over the segment: sample the eased curve, not just its two
    // endpoints, so `easing` actually changes the segment map.
    const SAMPLES = 16;
    let acc = 0;
    for (let s = 0; s <= SAMPLES; s++) acc += speedAt(f0 + ((f1 - f0) * s) / SAMPLES);
    const speed = acc / (SAMPLES + 1);
    const srcFrames = Math.max(1, Math.round((f1 - f0) * speed));
    segs.push({ outStart: f0, outFrames: f1 - f0, srcStartFrame: srcCum, srcEndFrame: srcCum + srcFrames, speed });
    srcCum += srcFrames;
  }
  const windowFrames = Math.round(srcDurSec * fps);
  if (srcCum > windowFrames + 1) {
    throw Object.assign(new Error(`clip ${clip.id}: speedCurve needs ${srcCum} source frames but the clip window has ${windowFrames} (extend sourceOut or soften the curve)`), { code: 3 });
  }
  return segs;
}

/** Scalar easing for speed points: same names the FFmpeg expressions use. */
function easeAt(name, p) {
  const t = Math.max(0, Math.min(1, p));
  switch (name) {
    case "easeIn": return t * t;
    case "easeOut": return 1 - (1 - t) ** 2;
    case "easeInOut": return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
    case "easeOutCubic": return 1 - (1 - t) ** 3;
    default: return t;
  }
}

/* ---------------------------------- compiler ---------------------------------- */

/**
 * @param {object} edit validated edit.json
 * @param {object} opts { workDir, brandTokens, draft, overlayRenders }
 * @returns {object} { argv, filter, durationFrames, ass }
 */
export function compileEdit(edit, opts = {}) {
  const { workDir = "/tmp", brandTokens = {}, draft = false, overlayRenders = {} } = opts;
  const W = edit.output.width, H = edit.output.height;
  const FPS = fpsOf(edit);
  const fpsArg = `${edit.output.fps.n}/${edit.output.fps.d}`;

  const mediaById = new Map((edit.media || []).map(m => [m.id, m]));
  const inputs = []; // { args: [] }
  const chains = [];
  let inputIndex = 0;
  const addInput = (args) => { inputs.push({ args }); return inputIndex++; };

  const hasAudio = (media) => (media.streams || []).some(s => s.kind === "audio");
  const isImage = (media) => media.kind === "image";

  const clipVideoChain = (clip, media, idx) => {
    const srcDur = r(clip.sourceOut) - r(clip.sourceIn);
    const speed = clip.speed ? r(clip.speed) : 1;
    const filters = [
      `fps=${fpsArg}`,
      "setsar=1",
      "format=yuv420p"
    ];
    const crop = clip.transform?.crop;
    if (crop) filters.push(`crop=w=${crop.width}:h=${crop.height}:x=${crop.x}:y=${crop.y}`);
    filters.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`);
    filters.push(`crop=${W}:${H}`);

    // Freeze/hold: collapse the clip to one source frame and clone it for the
    // clip duration. Source audio continues underneath (intentional hold).
    const freeze = (clip.effects || []).find(e => e.id === "freeze");
    if (freeze) {
      const f = Math.max(0, Math.round(freeze.params?.frame ?? 0));
      filters.push(
        `trim=start_frame=${f}:end_frame=${f + 1}`,
        "setpts=PTS-STARTPTS",
        `tpad=stop_mode=clone:stop_duration=${((clip.durationFrames / FPS) + 0.5).toFixed(3)}`
      );
    }

    const kfs = clip.keyframes || [];
    const scaleKfs = kfs.filter(k => k.prop === "transform.scale");
    const xKfs = kfs.filter(k => k.prop === "transform.x");
    const yKfs = kfs.filter(k => k.prop === "transform.y");
    const baseScale = clip.transform?.scale || 1;
    if (scaleKfs.length || xKfs.length || yKfs.length) {
      const sExpr = scaleKfs.length ? `(${baseScale})*(${piecewise("t", scaleKfs, FPS, 1)})` : String(baseScale);
      const cw = even(`${W}/(${sExpr})`);
      const ch = even(`${H}/(${sExpr})`);
      const xBase = xKfs.length ? piecewise("t", xKfs, FPS, 0) : String(clip.transform?.x || 0);
      const yBase = yKfs.length ? piecewise("t", yKfs, FPS, 0) : String(clip.transform?.y || 0);
      const xExpr = `max(0,min(${W}-(${cw}),(${W}-(${cw}))/2+(${xBase})))`;
      const yExpr = `max(0,min(${H}-(${ch}),(${H}-(${ch}))/2+(${yBase})))`;
      filters.push(`crop=w='${cw}':h='${ch}':x='${xExpr}':y='${yExpr}'`);
      filters.push(`scale=${W}:${H}`);
    }
    const rotateKfs = kfs.filter(k => k.prop === "transform.rotate");
    if (rotateKfs.length) {
      // Per-frame angle expression (degrees -> radians); rotate evaluates it per frame.
      const degExpr = piecewise("t", rotateKfs, FPS, clip.transform?.rotate || 0);
      filters.push(`rotate='(${degExpr})*PI/180':ow=rotw(iw):oh=roth(ih):fillcolor=black@0`);
      filters.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`);
    } else if (clip.transform?.rotate) {
      const rad = (clip.transform.rotate * Math.PI) / 180;
      filters.push(`rotate=${rad}:ow=rotw(iw):oh=roth(ih):fillcolor=black@0`);
      filters.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`);
    }

    const handledElsewhere = new Set(["speed", "xfade", "zoompan", "freeze"]); // speed/setpts, transition xfade, zoompan via transform keyframes, freeze via trim+tpad
    const audioOnly = new Set(["volume", "afade", "atempo", "silenceremove", "highpass", "lowpass", "equalizer", "acompressor", "loudnorm"]);
    const dropped = [];
    for (const eff of clip.effects || []) {
      const p = eff.params || {};
      if (handledElsewhere.has(eff.id) || audioOnly.has(eff.id)) continue;
      switch (eff.id) {
        case "eq": filters.push(`eq=brightness=${p.brightness ?? 0}:contrast=${p.contrast ?? 1}:saturation=${p.saturation ?? 1}:gamma=${p.gamma ?? 1}`); break;
        case "hue": filters.push(`hue=h=${p.h ?? 0}:s=${p.s ?? 1}`); break;
        case "lut3d": filters.push(`lut3d=file='${escapeFilterPath(p.file)}'`); break;
        case "fade": {
          const st = (p.startFrame || 0) / FPS, d = Math.max(1, (p.durationFrames || Math.round(FPS / 2))) / FPS;
          filters.push(`fade=t=${p.type || "in"}:st=${st.toFixed(4)}:d=${d.toFixed(4)}`);
          break;
        }
        case "chromakey": filters.push(`chromakey=color=${p.color || "0x00FF00"}:similarity=${p.similarity ?? 0.1}:blend=${p.blend ?? 0.1}`); break;
        case "mask": {
          if (p.shape === "ellipse") {
            const cx = p.x + p.width / 2, cy = p.y + p.height / 2, rx = Math.max(1, p.width / 2), ry = Math.max(1, p.height / 2);
            filters.push(`format=rgba`, `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow((X-${cx})/${rx},2)+pow((Y-${cy})/${ry},2),1),255,0)'`);
          } else {
            filters.push(`format=rgba`, `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(between(X,${p.x},${p.x + p.width})*between(Y,${p.y},${p.y + p.height}),255,0)'`);
          }
          break;
        }
        case "scale": filters.push(`scale=${p.width}:${p.height}`); break;
        case "crop": filters.push(`crop=w=${p.width}:h=${p.height}:x=${p.x}:y=${p.y}`); break;
        case "pad": filters.push(`pad=${p.width}:${p.height}:${p.x}:${p.y}:color=${p.color || "black"}`); break;
        default: dropped.push(eff.id); break;
      }
    }
    if (dropped.length) throw Object.assign(new Error(`clip ${clip.id}: registry effect(s) not compiled by FFmpeg engine: ${dropped.join(", ")}`), { code: 3 });

    // Opacity keyframes (V3 §20: implemented, not schema-only). geq alpha
    // scaled by a clamped piecewise factor in geq's own expression dialect
    // (N = frame number, clip/if/lt; linear interpolation - geq lacks the
    // general evaluator's between/min/max and easing helpers). Correct but
    // per-pixel cost; same-input determinism is unaffected. Applied last so
    // grading operations run on opaque pixels first.
    const opacityKfs = kfs.filter(k => k.prop === "opacity");
    // All-linear ramps compile to the cheap `fade` filter; geq alpha stays for
    // curves (per-pixel cost). Two linear keyframes at clip edges is the
    // common case, so this removes the expensive path from most edits.
    const linearRamp = (() => {
      if (!opacityKfs.length) return null;
      const s = [...opacityKfs].sort((a, b) => a.frame - b.frame);
      // Only a plain linear ramp qualifies; any named easing keeps geq.
      if (s.some(k => k.easing && k.easing !== "linear")) return null;
      const a = s[0], b = s[s.length - 1];
      const rising = b.value > a.value;
      if (a.frame !== 0 && s.length > 2) return null;
      if (rising && a.value !== 0) return null;
      if (!rising && b.value !== 0) return null;
      if (Math.abs(b.value - a.value) < 0.999) return null;
      return { startFrame: a.frame, durationFrames: b.frame - a.frame, type: rising ? "in" : "out" };
    })();
    if (linearRamp) {
      const st = linearRamp.startFrame / FPS, d = Math.max(1, linearRamp.durationFrames) / FPS;
      filters.push(`fade=t=${linearRamp.type}:st=${st.toFixed(4)}:d=${d.toFixed(4)}`);
    } else if (opacityKfs.length) {
      const sorted = [...opacityKfs].sort((a, b) => a.frame - b.frame);
      let factor = String(sorted[sorted.length - 1].value);
      for (let i = sorted.length - 2; i >= 0; i--) {
        const a = sorted[i], b = sorted[i + 1];
        const span = Math.max(1, b.frame - a.frame);
        const val = `(${a.value}+(${b.value}-${a.value})*clip((N-${a.frame})/${span},0,1))`;
        factor = `if(lt(N,${b.frame}),${val},${factor})`;
      }
      // Scale RGB toward black (same semantics as the fade effect): scaling
      // only alpha would be discarded by the yuv420p conversion below.
      filters.push("format=rgba", `geq=r='r(X,Y)*clip(${factor},0,1)':g='g(X,Y)*clip(${factor},0,1)':b='b(X,Y)*clip(${factor},0,1)':a='255'`, "format=yuv420p");
    }

    const vLabel = `v${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
    const curveSegs = speedCurveSegments(clip, FPS, srcDur);
    if (!curveSegs) {
      if (speed !== 1) filters.push(`setpts=PTS/${speed}`);
      // Pad any shortfall (EOF / seek rounding) with cloned last frames so the
      // trim below always yields exactly durationFrames; trim only drops.
      filters.push(`tpad=stop_mode=clone:stop_duration=${(clip.durationFrames / FPS).toFixed(3)}`, `trim=end_frame=${clip.durationFrames}`, "setpts=PTS-STARTPTS", "setsar=1");
      chains.push(`[${idx}:v]${filters.join(",")}[${vLabel}]`);
      return { label: vLabel, srcDur, speed };
    }
    // Piecewise speed: split the graded stream, retime each source segment
    // at its average speed, trim to the segment's exact output frames,
    // concat. Output frame accounting stays exact; source consumption was
    // validated against the clip window in speedCurveSegments. The fps
    // renormalisation per segment is load-bearing: dividing PTS by speed>1
    // creates sub-tick timestamps that collapse to duplicates in concat
    // (verified: 60 intended frames became 36 without it).
    const tag = clip.id.replace(/[^a-zA-Z0-9]/g, "");
    const base = `vb${tag}`;
    chains.push(`[${idx}:v]${filters.join(",")}[${base}]`);
    chains.push(`[${base}]split=${curveSegs.length}${curveSegs.map((_, i) => `[vs${tag}${i}]`).join("")}`);
    curveSegs.forEach((seg, i) => {
      chains.push(`[vs${tag}${i}]trim=start_frame=${seg.srcStartFrame}:end_frame=${seg.srcEndFrame},setpts=(PTS-STARTPTS)/${seg.speed.toFixed(6)},fps=${fpsArg},trim=end_frame=${seg.outFrames},setpts=PTS-STARTPTS[vseg${tag}${i}]`);
    });
    chains.push(`${curveSegs.map((_, i) => `[vseg${tag}${i}]`).join("")}concat=n=${curveSegs.length}:v=1:a=0,tpad=stop_mode=clone:stop_duration=${(clip.durationFrames / FPS).toFixed(3)},trim=end_frame=${clip.durationFrames},setpts=PTS-STARTPTS,setsar=1[${vLabel}]`);
    return { label: vLabel, srcDur, speed };
  };

  // True once any real (non-silent) audio enters the graph. All-silent output
  // must skip loudnorm: on digital silence loudnorm emits NaN and the AAC
  // encoder rejects the stream.
  let anyRealAudio = false;

  const clipAudioChain = (clip, media, idx, offsetFrames = 0) => {
    const label = `a${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
    const speed = clip.speed ? r(clip.speed) : 1;
    const filters = ["asetpts=PTS-STARTPTS", "aformat=sample_rates=48000:channel_layouts=stereo"];
    if (clip.audioPolicy === "mute" || !hasAudio(media)) {
      // Per-clip mute and missing audio both resolve to aligned silence.
      chains.push(`anullsrc=r=48000:cl=stereo,atrim=end=${clip.durationFrames / FPS}[${label}]`);
      return label;
    }
    anyRealAudio = true;
    // Piecewise speed curve (audio mirror of the video segments): split the
    // source window, atempo each segment, concat, then the effect chain.
    // A constant clip.speed is ignored when a curve is present (the curve
    // is the speed map); an explicit atempo *effect* still applies after.
    const curveSegs = speedCurveSegments(clip, FPS, clip.sourceOut ? r(clip.sourceOut) - r(clip.sourceIn) : clip.durationFrames / FPS);
    if (curveSegs) {
      const fx = [];
      for (const eff of clip.effects || []) {
        const p = eff.params || {};
        if (eff.id === "volume") fx.push(`volume=${p.gainDb ?? 0}dB`);
        else if (eff.id === "afade") { const st = (p.startFrame || 0) / FPS, d = Math.max(1, (p.durationFrames || Math.round(FPS / 2))) / FPS; fx.push(`afade=t=${p.type || "in"}:st=${st.toFixed(4)}:d=${d.toFixed(4)}`); }
        else if (eff.id === "atempo") fx.push(...atempoChain(p.factor ?? 1));
        else if (eff.id === "silenceremove") fx.push(`silenceremove=start_periods=1:start_threshold=${p.thresholdDb ?? -50}dB:start_silence=${((p.minSilenceSec ?? 0) * FPS).toFixed(0) / FPS}:stop_threshold=${p.thresholdDb ?? -50}dB:stop_silence=${((p.keepSilenceSec ?? 0.1) * FPS).toFixed(0) / FPS}`);
        else if (eff.id === "highpass") fx.push(`highpass=f=${p.freq ?? 80}`);
        else if (eff.id === "lowpass") fx.push(`lowpass=f=${p.freq ?? 12000}`);
        else if (eff.id === "equalizer") fx.push(`equalizer=f=${p.freq ?? 200}:t=q:w=${p.width ?? 1}:g=${p.gainDb ?? 0}`);
        else if (eff.id === "acompressor") fx.push(`acompressor=threshold=${p.thresholdDb ?? -18}dB:ratio=${p.ratio ?? 3}:attack=${p.attackMs ?? 10}:release=${p.releaseMs ?? 250}`);
        else if (eff.id === "loudnorm") fx.push(`loudnorm=I=${p.targetLufs ?? -16}:TP=${p.truePeakDb ?? -1.5}:LRA=11`);
      }
      const tag = clip.id.replace(/[^a-zA-Z0-9]/g, "");
      const abase = `ab${tag}`;
      chains.push(`[${idx}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[${abase}]`);
      chains.push(`[${abase}]asplit=${curveSegs.length}${curveSegs.map((_, i) => `[as${tag}${i}]`).join("")}`);
      curveSegs.forEach((seg, i) => {
        const s0 = (seg.srcStartFrame / FPS).toFixed(4), s1 = (seg.srcEndFrame / FPS).toFixed(4);
        const outSec = (seg.outFrames / FPS).toFixed(4);
        chains.push(`[as${tag}${i}]atrim=start=${s0}:end=${s1},asetpts=PTS-STARTPTS,${atempoChain(seg.speed).join(",")},atrim=end=${outSec},asetpts=PTS-STARTPTS[aseg${tag}${i}]`);
      });
      const tail = [];
      if (offsetFrames > 0) tail.push(`adelay=${Math.round(offsetFrames / FPS * 1000)}|${Math.round(offsetFrames / FPS * 1000)}`);
      tail.push(...fx, `atrim=end=${clip.durationFrames / FPS}`, "asetpts=PTS-STARTPTS");
      chains.push(`${curveSegs.map((_, i) => `[aseg${tag}${i}]`).join("")}concat=n=${curveSegs.length}:v=0:a=1,${tail.join(",")}[${label}]`);
      return label;
    }
    if (offsetFrames > 0) filters.push(`adelay=${Math.round(offsetFrames / FPS * 1000)}|${Math.round(offsetFrames / FPS * 1000)}`);
    if (speed !== 1) filters.push(...atempoChain(speed));
    for (const eff of clip.effects || []) {
      const p = eff.params || {};
      if (eff.id === "volume") filters.push(`volume=${p.gainDb ?? 0}dB`);
      if (eff.id === "afade") {
        const st = (p.startFrame || 0) / FPS, d = Math.max(1, (p.durationFrames || Math.round(FPS / 2))) / FPS;
        filters.push(`afade=t=${p.type || "in"}:st=${st.toFixed(4)}:d=${d.toFixed(4)}`);
      }
      if (eff.id === "atempo") filters.push(...atempoChain(p.factor ?? 1));
      if (eff.id === "silenceremove") filters.push(`silenceremove=start_periods=1:start_threshold=${p.thresholdDb ?? -50}dB:start_silence=${((p.minSilenceSec ?? 0) * FPS).toFixed(0) / FPS}:stop_threshold=${p.thresholdDb ?? -50}dB:stop_silence=${((p.keepSilenceSec ?? 0.1) * FPS).toFixed(0) / FPS}`);
      if (eff.id === "highpass") filters.push(`highpass=f=${p.freq ?? 80}`);
      if (eff.id === "lowpass") filters.push(`lowpass=f=${p.freq ?? 12000}`);
      if (eff.id === "equalizer") filters.push(`equalizer=f=${p.freq ?? 200}:t=q:w=${p.width ?? 1}:g=${p.gainDb ?? 0}`);
      if (eff.id === "acompressor") filters.push(`acompressor=threshold=${p.thresholdDb ?? -18}dB:ratio=${p.ratio ?? 3}:attack=${p.attackMs ?? 10}:release=${p.releaseMs ?? 250}`);
      if (eff.id === "loudnorm") filters.push(`loudnorm=I=${p.targetLufs ?? -16}:TP=${p.truePeakDb ?? -1.5}:LRA=11`);
    }
    filters.push(`atrim=end=${clip.durationFrames / FPS}`, "asetpts=PTS-STARTPTS");
    chains.push(`[${idx}:a]${filters.join(",")}[${label}]`);
    return label;
  };

  const atempoChain = (factor) => {
    const out = [];
    let f = factor;
    while (f > 2) { out.push("atempo=2"); f /= 2; }
    while (f < 0.5) { out.push("atempo=0.5"); f /= 0.5; }
    out.push(`atempo=${f.toFixed(4)}`);
    return out;
  };

  // ---- main video/audio track ----
  const videoTracks = (edit.tracks || []).filter(t => t.type === "video");
  const overlayTracks = (edit.tracks || []).filter(t => t.type === "overlay");
  const audioTracks = (edit.tracks || []).filter(t => t.type === "audio");
  if (!videoTracks.length) throw Object.assign(new Error("edit.json needs at least one video track"), { code: 3 });

  let baseV = null, baseA = null, baseDur = 0;
  const main = videoTracks[0];
  const mainClips = [...main.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame);
  const audioMode = edit.audioSource || "preserve";
  for (const clip of mainClips) {
    const media = mediaById.get(clip.mediaId);
    if (!media) throw Object.assign(new Error(`clip ${clip.id}: media ${clip.mediaId} missing`), { code: 3 });
    const durSec = clip.sourceOut ? r(clip.sourceOut) - r(clip.sourceIn) : clip.durationFrames / FPS;
    const idx = isImage(media)
      ? addInput(["-loop", "1", "-t", String(clip.durationFrames / FPS), "-i", media.path])
      : addInput(["-ss", String(r(clip.sourceIn)), "-t", String(durSec), "-i", media.path]);
    const v = clipVideoChain(clip, media, idx);
    // J/L-cut primitive: a non-zero audio offset seeks a dedicated audio input
    // so audio can lead (negative) or lag (positive) the video inside the clip.
    const audioOffset = clip.audioOffsetFrames || 0;
    let audioIdx = idx;
    if (audioOffset < 0 && audioMode !== "silent" && clip.audioPolicy !== "mute" && hasAudio(media) && !isImage(media)) {
      // Audio leads: read the audio from earlier in the source on a dedicated input.
      const seek = Math.max(0, r(clip.sourceIn) + audioOffset / FPS);
      audioIdx = addInput(["-ss", String(seek), "-t", String(durSec), "-i", media.path]);
    }
    const a = audioMode === "silent" ? null : clipAudioChain(clip, media, audioIdx, audioOffset);
    const trans = clip.transitionIn?.durationFrames || 0;
    if (baseV === null) {
      baseV = v.label; baseA = a; baseDur = clip.durationFrames;
      continue;
    }
    if (trans) {
      const ts = trans / FPS;
      const offset = (baseDur - trans) / FPS;
      // xfade refuses inputs whose frame-rate metadata was lost downstream of
      // trim/setpts/tpad; re-assert fps and a common timebase on both sides.
      chains.push(`[${baseV}]fps=${fpsArg},settb=AVTB[xb${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
      chains.push(`[${v.label}]fps=${fpsArg},settb=AVTB[xi${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
      chains.push(`[xb${clip.id.replace(/[^a-zA-Z0-9]/g, "")}][xi${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]xfade=transition=${clip.transitionIn.params?.transition || "fade"}:duration=${ts.toFixed(4)}:offset=${offset.toFixed(4)}[x${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
      baseV = `x${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      if (baseA && a) {
        chains.push(`[${baseA}][${a}]acrossfade=d=${ts.toFixed(4)}:c1=tri:c2=tri[ax${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
        baseA = `ax${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      }
      baseDur += clip.durationFrames - trans;
    } else {
      chains.push(`[${baseV}][${v.label}]concat=n=2:v=1:a=0[c${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
      baseV = `c${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      if (baseA && a) {
        chains.push(`[${baseA}][${a}]concat=n=2:v=0:a=1[ac${clip.id.replace(/[^a-zA-Z0-9]/g, "")}]`);
        baseA = `ac${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      } else if (a) {
        baseA = a;
      }
      baseDur += clip.durationFrames;
    }
  }
  const totalFrames = baseDur;

  // ---- additional video tracks are treated as full-frame overlays ----
  for (const track of videoTracks.slice(1)) {
    for (const clip of [...track.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame)) {
      const media = mediaById.get(clip.mediaId);
      const idx = addInput(["-ss", String(r(clip.sourceIn)), "-t", String(r(clip.sourceOut) - r(clip.sourceIn)), "-i", media.path]);
      clipVideoChain(clip, media, idx);
      const ov = `v${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      const ovShift = `ovt${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      const startSec = (clip.outputStartFrame / FPS).toFixed(4);
      chains.push(`[${ov}]setpts=PTS+${startSec}/TB[${ovShift}]`);
      const tag = `ov${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      chains.push(`[${baseV}][${ovShift}]overlay=0:0:eof_action=pass:enable='between(t,${(clip.outputStartFrame / FPS).toFixed(4)},${((clip.outputStartFrame + clip.durationFrames) / FPS).toFixed(4)})'[${tag}]`);
      baseV = tag;
    }
  }

  // ---- overlay tracks (html rendered by HyperFrames, or media) ----
  for (const track of overlayTracks) {
    for (const clip of [...track.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame)) {
      let idx, durSec = clip.durationFrames / FPS;
      if (clip.mediaId) {
        const media = mediaById.get(clip.mediaId);
        idx = addInput(["-i", media.path]);
      } else if (clip.html) {
        const rendered = overlayRenders[clip.id];
        if (!rendered) throw Object.assign(new Error(`overlay ${clip.id}: HyperFrames render missing (run the HyperFrames adapter first)`), { code: 4 });
        idx = addInput(["-i", rendered]);
      } else {
        throw Object.assign(new Error(`overlay ${clip.id}: needs mediaId or html`), { code: 3 });
      }
      const start = clip.outputStartFrame / FPS;
      const label = `ol${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      chains.push(`[${idx}:v]fps=${fpsArg},format=rgba,scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black@0,setpts=PTS-STARTPTS+${start.toFixed(4)}/TB[${label}]`);
      const tag = `o${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      chains.push(`[${baseV}][${label}]overlay=0:0:eof_action=pass:enable='between(t,${start.toFixed(4)},${(start + durSec).toFixed(4)})'[${tag}]`);
      baseV = tag;
    }
  }

  // ---- captions ----
  let ass = null;
  if (edit.captions && edit.captions.cues?.length) {
    ass = buildAss(edit.captions, { width: W, height: H, fps: FPS, brand: { tokens: brandTokens } });
    if (ass) {
      const assFile = path.join(workDir, "captions.ass");
      fs.mkdirSync(workDir, { recursive: true });
      fs.writeFileSync(assFile, ass);
      chains.push(`[${baseV}]ass=filename='${escapeFilterPath(assFile)}'[vcap]`);
      baseV = "vcap";
    }
  }

  // ---- extra audio tracks (music / voiceover) ----
  let musicLabels = [];
  for (const track of audioTracks) {
    for (const clip of [...track.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame)) {
      const media = mediaById.get(clip.mediaId);
      const idx = addInput(["-ss", String(r(clip.sourceIn)), "-t", String(r(clip.sourceOut) - r(clip.sourceIn)), "-i", media.path]);
      const label = `au${clip.id.replace(/[^a-zA-Z0-9]/g, "")}`;
      const start = clip.outputStartFrame / FPS;
      const filters = [
        "aformat=sample_rates=48000:channel_layouts=stereo",
        "asetpts=PTS-STARTPTS",
        `volume=${clip.gainDb ?? 0}dB`,
        `adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)}`,
        // Bounded pad to the timeline length. Bare `apad` + `atrim` corrupts
        // content and truncates early on this ffmpeg build (verified 2026-12-18:
        // a 17.6 s clip padded to 88 s came out 64.3 s with its audio silenced);
        // apad=whole_dur is exact and finite.
        `apad=whole_dur=${(totalFrames / FPS).toFixed(4)}`
      ];
      for (const eff of clip.effects || []) {
        const p = eff.params || {};
        if (eff.id === "volume") filters.push(`volume=${p.gainDb ?? 0}dB`);
        if (eff.id === "highpass") filters.push(`highpass=f=${p.freq ?? 80}`);
        if (eff.id === "lowpass") filters.push(`lowpass=f=${p.freq ?? 12000}`);
        if (eff.id === "equalizer") filters.push(`equalizer=f=${p.freq ?? 200}:t=q:w=${p.width ?? 1}:g=${p.gainDb ?? 0}`);
        if (eff.id === "acompressor") filters.push(`acompressor=threshold=${p.thresholdDb ?? -18}dB:ratio=${p.ratio ?? 3}:attack=${p.attackMs ?? 10}:release=${p.releaseMs ?? 250}`);
        if (eff.id === "atempo") filters.push(...atempoChain(p.factor ?? 1));
        if (eff.id === "afade") {
          const st = (p.startFrame || 0) / FPS, d = Math.max(1, (p.durationFrames || Math.round(FPS / 2))) / FPS;
          filters.push(`afade=t=${p.type || "in"}:st=${st.toFixed(4)}:d=${d.toFixed(4)}`);
        }
        if (eff.id === "silenceremove") filters.push(`silenceremove=start_periods=1:start_threshold=${p.thresholdDb ?? -50}dB:start_silence=${((p.minSilenceSec ?? 0) * FPS).toFixed(0) / FPS}:stop_threshold=${p.thresholdDb ?? -50}dB:stop_silence=${((p.keepSilenceSec ?? 0.1) * FPS).toFixed(0) / FPS}`);
        if (eff.id === "loudnorm") filters.push(`loudnorm=I=${p.targetLufs ?? -16}:TP=${p.truePeakDb ?? -1.5}:LRA=11`);
      }
      chains.push(`[${idx}:a]${filters.join(",")}[${label}]`);
      musicLabels.push(label);
      anyRealAudio = true;
    }
  }

  // ---- master audio ----
  // The video track's own chain is silence whenever every clip is muted (or the
  // sources carry no audio). Mixing narration into that silent stream with
  // duration=first would clamp the whole mix to the silent chain's length, so
  // when the base carries no real audio the narration track becomes the master.
  let master = anyRealAudio || !musicLabels.length ? baseA : null;
  if (musicLabels.length) {
    const musicMix = musicLabels.length > 1
      ? musicLabels.map(l => `[${l}]`).join("") + `amix=inputs=${musicLabels.length}:duration=longest:normalize=0[musicmix]`
      : `[${musicLabels[0]}]anull[musicmix]`;
    if (musicLabels.length > 1) chains.push(musicMix); else chains.push(musicMix);
    if (master && (edit.audio?.music?.some(m => m.duck) ?? false)) {
      chains.push(`[${master}]asplit=2[voiceMain][voiceKey]`);
      chains.push(`[musicmix][voiceKey]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[musicduck]`);
      chains.push(`[voiceMain][musicduck]amix=inputs=2:duration=first:normalize=0[amixed]`);
      master = "amixed";
    } else if (master) {
      chains.push(`[${master}][musicmix]amix=inputs=2:duration=first:normalize=0[amixed]`);
      master = "amixed";
    } else {
      master = "musicmix";
    }
  }
  const totalSec = totalFrames / FPS;
  // Explicit `audioSource: "silent"` with no music/voiceover emits no audio
  // stream at all (and no audio graph); a muted-but-preserved source keeps a
  // silent stream. loudnorm on digital silence would emit NaN, so it is
  // skipped whenever the graph is silence only.
  const audioIsSilent = !anyRealAudio;
  const omitAudio = audioIsSilent && audioMode === "silent";
  const masterChain = [];
  if (!omitAudio) {
    if (!master) {
      chains.push(`anullsrc=r=48000:cl=stereo,atrim=end=${totalSec.toFixed(4)}[asilence]`);
      master = "asilence";
    }
    for (const id of edit.audio?.master?.chain || []) {
      if (id === "denoise") masterChain.push("highpass=f=80", "afftdn=nf=-25");
      else if (id === "eq") masterChain.push("equalizer=f=180:t=q:w=1:g=2");
      else if (id === "compress") masterChain.push("acompressor=threshold=-18dB:ratio=3:attack=10:release=250");
      else if (id === "loudnorm") {
        if (!audioIsSilent) {
          const tpDb = edit.output.loudness?.truePeakDb ?? -1.5;
          masterChain.push(`loudnorm=I=${edit.output.loudness?.targetLufs ?? -16}:TP=${tpDb}:LRA=11`);
          // Dynamic loudnorm can overshoot the declared true peak on
          // transient-heavy material; a limiter after it guarantees the ceiling.
          const tpLinear = Math.pow(10, tpDb / 20).toFixed(4);
          masterChain.push(`alimiter=limit=${tpLinear}:level=false`);
        }
      }
    }
    masterChain.push(`atrim=end=${totalSec.toFixed(4)}`, "asetpts=PTS-STARTPTS");
    chains.push(`[${master}]${masterChain.join(",")}[aout]`);
  }

  // ---- final video trim / draft scale ----
  const vTail = [`trim=end_frame=${totalFrames}`, "setpts=PTS-STARTPTS"];
  if (draft) vTail.push(`scale=-2:${Math.min(H, 720)}`);
  chains.push(`[${baseV}]${vTail.join(",")}[vout]`);

  const filter = chains.join(";\n");
  // Bounded parallelism for modest hardware: every clip opens its own input,
  // so N clips would otherwise start N full-width decoders plus an unbounded
  // filter thread pool (a 14-clip 4K edit OOM-kills a 15 GB machine).
  // Caps default on; set the env var to 0 to restore FFmpeg's auto sizing.
  const inputThreads = Number(process.env.AVS_FFMPEG_INPUT_THREADS ?? 2);
  const filterThreads = Number(process.env.AVS_FFMPEG_FILTER_THREADS ?? 1);
  const inputArgs = inputs.flatMap(i => {
    const args = [...i.args];
    const at = args.indexOf("-i");
    if (inputThreads > 0 && at >= 0) args.splice(at, 0, "-threads", String(inputThreads));
    return args;
  });
  const threadArgs = filterThreads > 0
    ? ["-filter_threads", String(filterThreads), "-filter_complex_threads", String(filterThreads)]
    : [];
  const argv = [
    "-hide_banner", "-y", "-loglevel", "error", "-stats",
    ...inputArgs,
    ...threadArgs,
    "-filter_complex", filter,
    "-map", "[vout]",
    ...(omitAudio ? [] : ["-map", "[aout]"]),
    "-r", fpsArg,
    "-c:v", "libx264",
    "-preset", draft ? "veryfast" : "medium",
    "-crf", draft ? "23" : "18",
    "-pix_fmt", "yuv420p",
    ...(omitAudio ? ["-an"] : ["-c:a", "aac", "-b:a", draft ? "128k" : "192k", "-ar", "48000"]),
    "-t", totalSec.toFixed(4),
    "-movflags", "+faststart"
  ];
  return { argv, filter, durationFrames: totalFrames, ass, audioIsSilent, audioOmitted: omitAudio };
}
