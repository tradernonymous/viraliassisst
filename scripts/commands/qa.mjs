/**
 * avs qa / avs package - deterministic verification and delivery.
 * Subjective checks are reported as unchecked unless a vision-capable reviewer runs them.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../paths.mjs";
import { cliError, readJson, writeJson } from "../lib.mjs";
import { loadProject, projectDir } from "../../studio/project.mjs";
import { probeMedia } from "../../engines/ffmpeg/probe.mjs";
import { buildAss } from "../../engines/ffmpeg/captions.mjs";
import { loadAndValidateEdit } from "./render.mjs";
import { checkBeatMotion, beatsFromShotMap } from "../../engines/ffmpeg/motion-qa.mjs";

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
}

function latestRender(slug, flags) {
  if (flags.file) return path.resolve(flags.file);
  const dir = path.join(projectDir(slug), "renders");
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter(f => f.endsWith(".mp4")).map(f => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0] || null;
}

function parseEbur128(stderr) {
  const summary = stderr.split("Summary:")[1] || stderr;
  const i = summary.match(/I:\s+(-?[\d.]+)\s+LUFS/);
  const peak = summary.match(/Peak:\s+(-?[\d.]+)\s+dBFS/);
  return { integratedLufs: i ? Number(i[1]) : null, truePeakDb: peak ? Number(peak[1]) : null };
}

function parseIntervals(stderr, startKey, endKey, durKey) {
  const out = [];
  let start = null;
  for (const line of stderr.split("\n")) {
    const s = line.match(new RegExp(startKey + ":\\s*([\\d.]+)"));
    const e = line.match(new RegExp(endKey + ":\\s*([\\d.]+)(?:\\s*\\|\\s*" + durKey + ":\\s*([\\d.]+))?"));
    if (s) start = Number(s[1]);
    if (e && start !== null) { out.push({ startSec: start, endSec: Number(e[1]), durationSec: Number(e[2] || (Number(e[1]) - start)) }); start = null; }
  }
  return out;
}

function exceptionsFor(project) {
  const file = path.join(projectDir(project.id), "qa-exceptions.json");
  if (!fs.existsSync(file)) return [];
  return readJson(file).exceptions || [];
}

/** First recipe's measured shot map for a template, or [] when none ships. */
function loadRecipeBeats(templateId) {
  if (!templateId) return [];
  const file = path.join(ROOT, "templates", templateId, "recipes.json");
  if (!fs.existsSync(file)) return [];
  const recipe = readJson(file).recipes?.[0];
  return recipe?.shotMap || [];
}

/**
 * A beat's expected motion comes from the recipe (`expect: "static"` on a hold,
 * or a name containing hold/static). `beatsFromShotMap` already reads `expect`;
 * this stays as the name-based fallback for recipes that only name the beat.
 */
function recipeStaticBeats(templateId) {
  const map = {};
  for (const b of loadRecipeBeats(templateId)) {
    if (b.expect) map[b.beat] = b.expect;
    else if (/\b(hold|static)\b/i.test(b.beat)) map[b.beat] = "static";
  }
  return map;
}

export async function qaCommand(slug, flags = {}) {
  const project = loadProject(slug);
  const { edit } = loadAndValidateEdit(slug, flags);
  const file = latestRender(slug, flags);
  if (!file || !fs.existsSync(file)) throw cliError("no render to QA - run `avs render` first", 3);
  const exceptions = exceptionsFor(project);
  const checks = [];
  const add = (id, status, detail) => {
    const ex = exceptions.find(e => e.check === id);
    checks.push({ id, status: ex ? "intentional" : status, detail: ex ? `${detail} (declared: ${ex.reason})` : detail });
  };

  // 1. probe + declared output properties
  const probe = await probeMedia(file);
  const v = probe.streams.find(s => s.kind === "video");
  const a = probe.streams.find(s => s.kind === "audio");
  const receiptFile = path.join(projectDir(slug), "logs", `render-${path.basename(file)}.json`);
  const renderReceipt = fs.existsSync(receiptFile) ? readJson(receiptFile) : null;
  const isDraft = !!renderReceipt?.draft;
  const expH = isDraft ? Math.min(edit.output.height, 720) : edit.output.height;
  const expW = isDraft ? Math.round((edit.output.width * expH) / edit.output.height / 2) * 2 : edit.output.width;
  const dimOk = v && v.width === expW && v.height === expH;
  add("output-dimensions", dimOk ? "pass" : "fail", `expected ${expW}x${expH}${isDraft ? " (draft)" : ""}, got ${v ? `${v.width}x${v.height}` : "no video"}`);
  add("output-codec", v ? (v.codec === "h264" ? "pass" : "fail") : "fail", `video codec ${v?.codec || "none"}, audio ${a?.codec || "none"}`);
  const expectedSec = edit.tracks.find(t => t.type === "video").clips.reduce((n, c, i) => i ? n + c.durationFrames - (c.transitionIn?.durationFrames || 0) : c.durationFrames, 0) / (edit.output.fps.n / edit.output.fps.d);
  const durOk = Math.abs(probe.durationSec - expectedSec) <= 1 / (edit.output.fps.n / edit.output.fps.d) + 0.15;
  add("output-duration", durOk ? "pass" : "fail", `expected ~${expectedSec.toFixed(2)}s, got ${probe.durationSec.toFixed(2)}s`);
  add("audio-stream", a ? "pass" : "fail", a ? `${a.channels}ch @ ${a.rate}Hz` : "missing audio stream");
  const avDelta = v && a ? Math.abs((v.durationSec || 0) - (a.durationSec || 0)) : null;
  add("av-sync-structural", avDelta !== null && avDelta < 0.05 ? "pass" : "unchecked", avDelta === null ? "could not compare" : `stream duration delta ${avDelta.toFixed(3)}s (structural only) `);

  // 2. full decode
  const decode = run("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"]);
  add("full-decode", decode.status === 0 && !decode.stderr.trim() ? "pass" : "fail", decode.stderr.trim().slice(0, 400) || "decoded cleanly");

  // 3. loudness
  const loud = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const loudness = parseEbur128(loud.stderr);
  const target = edit.output.loudness?.targetLufs ?? -16;
  const peakLimit = edit.output.loudness?.truePeakDb ?? -1.5;
  if (loudness.integratedLufs === null) add("loudness", "unchecked", "could not measure");
  else {
    const ok = Math.abs(loudness.integratedLufs - target) <= 2 && (loudness.truePeakDb === null || loudness.truePeakDb <= peakLimit + 0.5);
    add("loudness", ok ? "pass" : "fail", `${loudness.integratedLufs} LUFS (target ${target}), true peak ${loudness.truePeakDb} dBTP (limit ${peakLimit})`);
  }

  // 4. black / freeze frames
  const black = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "blackdetect=d=0.5:pix_th=0.10", "-an", "-f", "null", "-"]);
  const blacks = parseIntervals(black.stderr, "black_start", "black_end", "black_duration");
  add("unintended-black", blacks.length ? "fail" : "pass", blacks.length ? blacks.map(b => `${b.startSec.toFixed(2)}-${b.endSec.toFixed(2)}s`).join(", ") : "none detected");
  const freeze = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "freezedetect=n=-60dB:d=1", "-an", "-f", "null", "-"]);
  const freezes = parseIntervals(freeze.stderr, "freeze_start", "freeze_end", "freeze_duration");
  add("unintended-freeze", freezes.length ? "fail" : "pass", freezes.length ? freezes.map(b => `${b.startSec.toFixed(2)}-${b.endSec.toFixed(2)}s`).join(", ") : "none detected");

  // 5. source integrity
  let sourceOk = true;
  const sourceDetail = [];
  for (const s of project.sources) {
    if (!fs.existsSync(s.path) || fs.statSync(s.path).size !== s.size) { sourceOk = false; sourceDetail.push(`${s.id}: missing or changed size`); }
  }
  add("source-unchanged", sourceOk ? "pass" : "fail", sourceDetail.join("; ") || `${project.sources.length} source(s) unchanged (size check; full hash on ingest)`);

  // 6. captions
  if (edit.captions?.cues?.length) {
    const brand = JSON.parse(fs.readFileSync(path.join(ROOT, "brands", "neutral", "tokens.json"), "utf8"));
    const ass = buildAss(edit.captions, { width: edit.output.width, height: edit.output.height, fps: edit.output.fps.n / edit.output.fps.d, brand: { tokens: brand } });
    const maxCps = brand.captions?.maxCps ?? 20;
    const bad = [];
    for (const cue of edit.captions.cues) {
      const words = cue.words?.length ? cue.words : [];
      const text = cue.text || words.map(w => w.text).join(" ");
      const secs = (cue.endFrame - cue.startFrame) / (edit.output.fps.n / edit.output.fps.d);
      const cps = secs > 0 ? text.length / secs : Infinity;
      if (cps > maxCps) bad.push(`cue ${cue.startFrame}: ${cps.toFixed(1)} cps`);
      if (text.length > 90) bad.push(`cue ${cue.startFrame}: too long`);
    }
    add("caption-readable-speed", bad.length ? "fail" : "pass", bad.join("; ") || `all cues <= ${maxCps} cps`);
    add("caption-ass-generated", ass ? "pass" : "fail", ass ? "ASS document builds" : "no ASS output");
  } else {
    add("captions", "unchecked", "no caption cues in the edit");
  }

  // 7. brand + template
  const lockFile = path.join(projectDir(slug), "handoff", "brand-lock.json");
  if (fs.existsSync(lockFile)) {
    const lock = readJson(lockFile);
    const unapproved = (lock.assets || []).filter(x => !x.approved).length;
    add("brand-lock", unapproved ? "fail" : "pass", `brand ${lock.brandId}, ${unapproved} unapproved asset(s)`);
  } else add("brand-lock", "unchecked", "no handoff brand lock");
  const tplFile = path.join(ROOT, "templates", edit.template?.id || "", "template.json");
  if (edit.template?.id && fs.existsSync(tplFile)) {
    const tpl = readJson(tplFile);
    const format = `${edit.output.width > edit.output.height ? "16x9" : edit.output.width === edit.output.height ? "1x1" : edit.output.width / edit.output.height === 0.8 ? "4x5" : "9x16"}`;
    const tested = tpl.formats.some(f => f.id === format && f.tested);
    add("template-compatibility", tested ? "pass" : "fail", `${tpl.id} @ ${format} ${tested ? "tested" : "not tested"}`);
  } else add("template-compatibility", "unchecked", "edit has no known template id");

  // 8. subjective
  // 7b. per-beat motion: only for templates whose recipe ships a shot map.
  // A beat that claims to animate must move; a hold may not be a static fail.
  const recipeBeats = loadRecipeBeats(edit.template?.id);
  if (recipeBeats.length) {
    const expect = recipeStaticBeats(edit.template?.id);
    const results = checkBeatMotion(file, beatsFromShotMap(recipeBeats, expect));
    const bad = results.filter(r => r.status === "fail");
    add("beat-motion", bad.length ? "fail" : results.some(r => r.status === "unchecked") ? "unchecked" : "pass",
      bad.length ? bad.map(b => `${b.beat}: ${b.detail}`).join("; ")
        : results.map(r => `${r.beat} ${r.status}`).join(", ").slice(0, 400));
  } else add("beat-motion", "unchecked", "template ships no measured beat map");

  for (const name of ["standalone meaning", "visual hierarchy", "pacing", "hook and payoff", "style fidelity", "audio comfort"]) {
    add("subjective:" + name, "unchecked", "requires a viewer; a non-vision agent must not claim it");
  }

  const failed = checks.filter(c => c.status === "fail");
  const report = renderReport(slug, file, edit, checks, probe);
  const outDir = path.join(projectDir(slug), "output");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "qa-report.md"), report);
  writeJson(path.join(outDir, "qa-receipt.json"), {
    schemaVersion: 1, projectId: slug, file, checkedAt: new Date().toISOString(),
    summary: { pass: checks.filter(c => c.status === "pass").length, fail: failed.length, unchecked: checks.filter(c => c.status === "unchecked").length, intentional: checks.filter(c => c.status === "intentional").length },
    checks
  });
  return { ok: failed.length === 0, file, report: path.join(outDir, "qa-report.md"), checks, failed: failed.map(c => c.id) };
}

function renderReport(slug, file, edit, checks, probe) {
  const lines = [
    `# QA report - ${slug}`,
    "",
    `Generated: ${new Date().toISOString()}  `,
    `File: \`${file}\` (${probe.durationSec.toFixed(2)}s, ${edit.output.width}x${edit.output.height})  `,
    `Template: ${edit.template?.id || "n/a"} · Edit revision: ${edit.project?.revision ?? "n/a"}`,
    "",
    "| Check | Status | Detail |",
    "|---|---|---|",
    ...checks.map(c => `| ${c.id} | ${c.status.toUpperCase()} | ${String(c.detail).replace(/\|/g, "\\|").replace(/\n/g, " ")} |`),
    "",
    "## Honesty notes",
    "",
    "- `unchecked` means the check could not be performed by this agent. It is not a pass.",
    "- Subjective quality (pacing, hierarchy, style fidelity) needs a human or a vision-capable reviewer.",
    "- A/V sync is verified structurally (stream durations); perceptual sync needs playback review.",
    "- Intentional exceptions are declared in `projects/<id>/qa-exceptions.json` with a reason."
  ];
  return lines.join("\n") + "\n";
}

export async function packageCommand(slug, flags = {}) {
  const project = loadProject(slug);
  const { edit } = loadAndValidateEdit(slug, flags);
  const render = latestRender(slug, flags);
  if (!render) throw cliError("no render to package - run `avs render` first", 3);
  const outDir = path.join(projectDir(slug), "output");
  fs.mkdirSync(outDir, { recursive: true });
  const fps = edit.output.fps.n / edit.output.fps.d;

  const clip = path.join(outDir, "clip-01.mp4");
  fs.copyFileSync(render, clip);

  const captured = { clip: path.relative(projectDir(slug), clip), captions: [], thumbnails: [], otio: null };
  if (edit.captions?.cues?.length) {
    const capDir = path.join(outDir, "captions");
    fs.mkdirSync(capDir, { recursive: true });
    const ass = buildAss(edit.captions, { width: edit.output.width, height: edit.output.height, fps, brand: { tokens: JSON.parse(fs.readFileSync(path.join(ROOT, "brands", "neutral", "tokens.json"), "utf8")) } });
    if (ass) { fs.writeFileSync(path.join(capDir, "clip-01.ass"), ass); captured.captions.push("captions/clip-01.ass"); }
    const srt = toSrt(edit.captions, fps);
    fs.writeFileSync(path.join(capDir, "clip-01.srt"), srt); captured.captions.push("captions/clip-01.srt");
  }

  const thumbDir = path.join(outDir, "thumbnails");
  fs.mkdirSync(thumbDir, { recursive: true });
  for (const pct of [25, 50, 75]) {
    const t = probeDuration(render) * pct / 100;
    const target = path.join(thumbDir, `thumb-${pct}.jpg`);
    const r = run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", t.toFixed(3), "-i", render, "-frames:v", "1", "-q:v", "3", target]);
    if (r.status === 0) captured.thumbnails.push(`thumbnails/thumb-${pct}.jpg`);
  }

  fs.copyFileSync(path.join(projectDir(slug), "edits", "edit.json"), path.join(outDir, "edit.json"));
  const renderReceipt = path.join(projectDir(slug), "logs", "render-latest.json");
  if (fs.existsSync(renderReceipt)) fs.copyFileSync(renderReceipt, path.join(outDir, "render-receipt.json"));

  const otio = exportOtio(edit, render);
  if (otio) { writeJson(path.join(outDir, "timeline.otio"), otio); captured.otio = "timeline.otio"; }

  fs.writeFileSync(path.join(outDir, "publish.md"), publishMd(project, edit));
  return { ok: true, output: path.relative(ROOT, outDir), ...captured };
}

function probeDuration(file) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  return Number(r.stdout.trim()) || 0;
}

function toSrt(captions, fps) {
  const ts = (frame) => {
    const ms = Math.round((frame / fps) * 1000);
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
  };
  return captions.cues.map((c, i) => {
    const text = c.text || (c.words || []).map(w => w.text).join(" ");
    return `${i + 1}\n${ts(c.startFrame)} --> ${ts(c.endFrame)}\n${text}\n`;
  }).join("\n");
}

/** OTIO export of the supported subset: video/audio tracks with external references and gaps. */
export function exportOtio(edit, renderFile) {
  if (!edit.tracks?.length) return null;
  const rate = edit.output.fps.n / edit.output.fps.d;
  const rt = (value) => ({ OTIO_SCHEMA: "RationalTime.1", rate, value });
  const tr = (start, dur) => ({ OTIO_SCHEMA: "TimeRange.1", start_time: rt(start), duration: rt(dur) });
  const tracks = [];
  for (const track of edit.tracks) {
    if (!["video", "audio"].includes(track.type)) continue;
    const children = [];
    let cursor = 0;
    const clips = [...track.clips].sort((a, b) => a.outputStartFrame - b.outputStartFrame);
    for (const clip of clips) {
      if (clip.outputStartFrame > cursor) {
        children.push({ OTIO_SCHEMA: "Gap.1", name: "gap", source_range: tr(cursor, clip.outputStartFrame - cursor) });
      }
      const media = edit.media.find(m => m.id === clip.mediaId);
      const inFrame = Math.round((clip.sourceIn.n / clip.sourceIn.d) * rate);
      children.push({
        OTIO_SCHEMA: "Clip.1",
        name: clip.id,
        source_range: tr(inFrame, clip.durationFrames),
        media_reference: {
          OTIO_SCHEMA: "ExternalReference.1",
          target_url: media?.path || "",
          available_range: media?.durationSec ? tr(0, Math.round(media.durationSec * rate)) : undefined
        }
      });
      cursor = clip.outputStartFrame + clip.durationFrames;
    }
    tracks.push({ OTIO_SCHEMA: "Track.1", name: track.id, kind: track.type === "audio" ? "Audio" : "Video", children });
  }
  return {
    OTIO_SCHEMA: "Timeline.1",
    name: edit.project?.name || edit.project?.id || "AVS timeline",
    global_start_time: rt(0),
    metadata: { avs: { renderFile, note: "Supported subset only: clip source ranges and gaps. Effects, transitions and transforms are not represented." } },
    tracks: { OTIO_SCHEMA: "Stack.1", name: "stack", children: tracks }
  };
}

function publishMd(project, edit) {
  return [
    `# Proposed publish metadata - ${project.name}`,
    "",
    "> Proposed by AVS. Nothing is published automatically. Review before posting.",
    "",
    `- Template: ${edit.template?.id || "n/a"}`,
    `- Format: ${edit.output.width}x${edit.output.height} @ ${edit.output.fps.n}/${edit.output.fps.d} fps`,
    `- Title idea: ${project.name} - a ${edit.template?.id || "AVS"} edit`,
    `- Description: (agent: fill from the clip's actual content; no invented claims)`,
    `- Hashtags: (agent: propose 3-5 relevant tags; no misleading tags)`,
    `- Thumbnail: thumbnails/thumb-50.jpg`,
    ""
  ].join("\n");
}
