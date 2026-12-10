import { spawnSync } from "node:child_process";

export function ffmpegAvailable() {
  return spawnSync("ffmpeg", ["-version"], { encoding: "utf8" }).status === 0
    && spawnSync("ffprobe", ["-version"], { encoding: "utf8" }).status === 0;
}

export function requireFfmpeg() {
  if (!ffmpegAvailable()) {
    throw Object.assign(new Error("FFmpeg/ffprobe not found on PATH (install: sudo apt install ffmpeg)"), { code: 4 });
  }
}

export function runFfprobe(file, args = []) {
  const r = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", ...args, file], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024
  });
  if (r.status !== 0) {
    throw Object.assign(new Error(`ffprobe failed for ${file}: ${(r.stderr || "").trim().slice(0, 800)}`), { code: 5 });
  }
  return JSON.parse(r.stdout);
}

function parseRate(rate) {
  if (!rate) return null;
  const [n, d] = rate.split("/").map(Number);
  if (!n || !d) return null;
  return { n, d };
}

/** Probe a media file into the AVS subset. VFR is flagged and normalized later. */
export async function probeMedia(file) {
  const info = runFfprobe(file, ["-show_format", "-show_streams"]);
  const streams = (info.streams || []).map(s => {
    const base = {
      index: s.index,
      kind: s.codec_type === "video" ? "video" : s.codec_type === "audio" ? "audio" : s.codec_type === "subtitle" ? "subtitle" : s.codec_type,
      codec: s.codec_name,
      durationSec: Number(s.duration || info.format?.duration || 0)
    };
    if (s.codec_type === "video") {
      base.width = s.width;
      base.height = s.height;
      base.fps = parseRate(s.avg_frame_rate && s.avg_frame_rate !== "0/0" ? s.avg_frame_rate : s.r_frame_rate);
      base.rFps = parseRate(s.r_frame_rate);
      base.vfr = !!(base.fps && base.rFps && Math.abs(base.fps.n / base.fps.d - base.rFps.n / base.rFps.d) > 0.01);
      base.rotation = Number(s.tags?.rotate || s.side_data_list?.find(x => x.rotation !== undefined)?.rotation || 0);
      base.pixFmt = s.pix_fmt;
    }
    if (s.codec_type === "audio") {
      base.channels = s.channels;
      base.rate = Number(s.sample_rate);
    }
    return base;
  });
  const kind = streams.some(s => s.kind === "video") ? "video" : streams.some(s => s.kind === "audio") ? "audio" : "image";
  return {
    file,
    kind,
    durationSec: Number(info.format?.duration || 0),
    formatName: info.format?.format_name,
    sizeBytes: Number(info.format?.size || 0),
    streams
  };
}
