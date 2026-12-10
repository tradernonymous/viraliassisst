/**
 * ASS caption generation from edit.json caption cues.
 * Word-synced karaoke uses ASS \kf with the accent as the "sung" colour.
 */

const ASS_HEADER = (w, h, style) => `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${style.font},${style.size},${style.primary},${style.secondary},${style.outline},${style.back},${style.bold},0,0,0,100,100,${style.spacing},0,${style.borderStyle},${style.outlineWidth},0,2,${style.marginH},${style.marginH},${style.marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

function assColor(hex, alpha = "00") {
  const m = String(hex).trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return "&H00FFFFFF";
  const [r, g, b] = [m[1].slice(0, 2), m[1].slice(2, 4), m[1].slice(4, 6)];
  return `&H${alpha}${b}${g}${r}`.toUpperCase();
}

function assTime(frame, fps) {
  const totalCs = Math.round((frame / fps) * 100);
  const cs = totalCs % 100;
  const s = Math.floor(totalCs / 100) % 60;
  const m = Math.floor(totalCs / 6000) % 60;
  const h = Math.floor(totalCs / 360000);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAss(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/[{}]/g, "").replace(/\r?\n/g, "\\N");
}

/**
 * @param {object} captions edit.captions
 * @param {object} opts { width, height, fps, brand }
 * @returns {string|null} ASS document, or null when style is none / no cues
 */
export function buildAss(captions, { width, height, fps, brand }) {
  if (!captions || !Array.isArray(captions.cues) || captions.cues.length === 0) return null;
  if (captions.style === "none") return null;
  const tokens = brand?.tokens || {};
  const cap = tokens.captions || {};
  const colors = tokens.colors || {};
  const font = cap.fontFamily || tokens.typography?.headingFamily || "DejaVu Sans";
  const primary = assColor(cap.textColor || colors.foreground || "#FFFFFF");
  const accent = assColor(cap.highlightColor || colors.accent || "#7DD3FC");
  const outline = assColor("#000000");
  const back = "&H80000000";
  const scale = height / 1920;
  const style = {
    font,
    size: Math.round((cap.fontSize || 96) * (height / 1920) * 1.0) || Math.round(height * 0.05),
    primary,
    secondary: accent,
    outline,
    back,
    bold: -1,
    spacing: 0,
    borderStyle: 3,
    outlineWidth: 0,
    marginH: Math.round(width * 0.06),
    marginV: Math.round(height * 0.07)
  };

  const events = [];
  for (const cue of captions.cues) {
    const start = assTime(cue.startFrame, fps);
    const end = assTime(cue.endFrame, fps);
    const words = cue.words || [];
    let text;
    if (captions.style === "karaoke" && words.length) {
      text = words.map(w => {
        const cs = Math.max(1, Math.round(((w.end - w.start) / fps) * 100));
        return `{\\kf${cs}}${escapeAss(w.text)} `;
      }).join("");
    } else if (captions.style === "kinetic" && words.length) {
      text = words.map((w, i) => `{\\fad(70,0)\\alpha&HFF&\\t(0,70,\\alpha&H00&)}${escapeAss(w.text)}${i < words.length - 1 ? " " : ""}`).join("");
    } else {
      text = escapeAss(cue.text || words.map(w => w.text).join(" "));
    }
    if (!text.trim()) continue;
    events.push(`Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`);
  }
  if (!events.length) return null;
  return ASS_HEADER(width, height, style) + events.join("\n") + "\n";
}

/** Escape a path for use inside an FFmpeg filtergraph argument. */
export function escapeFilterPath(p) {
  return String(p).replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
}
