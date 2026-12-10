/**
 * One-shot generator for each template's template.json, contract.json and qa.json.
 * The emitted JSON is the source of truth; this script only creates missing files
 * so it can never clobber a hand-edited contract.
 * Usage: node scripts/gen-templates.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.mjs";

const T = [
  {
    id: "AV-01", name: "High-Retention Talking Head", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: false },
    defaults: { mode: "A", format: "9x16", durationSec: 30, captions: "kinetic", intensity: "moderate", freedom: "balanced" },
    tags: ["talking-head", "education", "shorts"],
    required: ["speech-led hook in the first 2 s", "word-synced bold captions", "selective emphasis (punch-in or caption highlight), not every word", "dead air cut without damaging speech", "supporting proof or B-roll where available"],
    prohibited: ["perpetual zoom", "an effect on every word", "captions covering the speaker's face", "fabricated B-roll or claims"],
    roles: ["primary-speaker", "broll", "proof-image", "screen-capture"],
    timing: { hookMaxSec: 2, captionMaxCps: 20, maxPunchInsPerMinute: 12, deadAirMinSec: 0.35 },
    qa: ["captions mapped to words", "no double captions over burned-in subtitles", "speaker face not occluded"]
  },
  {
    id: "AV-02", name: "Premium Podcast", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true },
    defaults: { mode: "A", format: "9x16", durationSec: 45, captions: "karaoke", intensity: "moderate", freedom: "balanced" },
    tags: ["podcast", "interview", "multi-camera"],
    required: ["speaker-aware framing", "turn and reaction timing", "complete context (no mid-thought starts)", "clean subtitles", "speaker labels only when grounded", "split screen when it helps"],
    prohibited: ["arbitrary speaker cuts", "invented speaker identities", "cutting a question from its answer"],
    roles: ["speaker-a", "speaker-b", "camera-wide", "reaction-shot", "audio-master"],
    timing: { minTurnSec: 1.2, maxSpeakerCutsPerMinute: 24, captionMaxCps: 18 },
    qa: ["speaker labels grounded or absent", "turns not cut mid-sentence", "audio sync across cameras"]
  },
  {
    id: "AV-03", name: "Premium Motion Explainer", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: false, motion: true, compositing: true, selective3d: true },
    defaults: { mode: "B", format: "16x9", durationSec: 60, captions: "minimal", intensity: "high", freedom: "balanced" },
    tags: ["explainer", "motion-graphics", "education"],
    required: ["kinetic type", "animated UI or chart proof", "shared-element transitions", "motion synchronized to narration", "one focal message per beat"],
    prohibited: ["decorative motion with no meaning", "unsourced chart numbers", "competing focal points"],
    roles: ["narration", "screen-capture", "chart-data", "diagram", "illustration"],
    timing: { beatMinSec: 2.5, textHoldMinSec: 1.2, transitionMaxSec: 0.6 },
    qa: ["narration/text sync", "chart values traced to data", "readable at 720p"]
  },
  {
    id: "AV-04", name: "High-Energy Entertainment", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true },
    defaults: { mode: "A", format: "9x16", durationSec: 30, captions: "kinetic", intensity: "high", freedom: "balanced" },
    tags: ["entertainment", "challenge", "youtube"],
    required: ["escalation and payoff", "event/reaction cuts", "counters or progress", "motivated impact SFX", "readable action"],
    prohibited: ["arbitrary stimulus", "false stakes", "effects hiding the decisive action"],
    roles: ["event", "reaction", "host", "scoreboard", "sfx"],
    timing: { maxCutSec: 3.5, impactMinGapSec: 0.8, payoffHoldSec: 1 },
    qa: ["stakes stated match footage", "action readable through motion", "SFX motivated"]
  },
  {
    id: "AV-05", name: "Gameplay & Event Highlights", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true },
    defaults: { mode: "A", format: "9x16", durationSec: 30, captions: "minimal", intensity: "high", freedom: "balanced" },
    tags: ["gaming", "sports", "live"],
    required: ["event-centered highlights", "HUD-aware crop", "replay with labels where useful", "reaction sync", "selective speed effects", "decisive action retained"],
    prohibited: ["unsupported event assumptions", "cropping the HUD or scoreboard", "speed-ramping the decisive moment"],
    roles: ["gameplay", "hud", "reaction-cam", "scoreboard", "commentary"],
    timing: { preEventSec: 2, postEventSec: 2, minHighlightSec: 4, maxSlowMoSec: 1.5 },
    qa: ["HUD/scoreboard inside frame", "event boundaries verified from markers or OCR", "no invented events"]
  },
  {
    id: "AV-06", name: "Cinematic Lifestyle", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: false },
    defaults: { mode: "B", format: "16x9", durationSec: 45, captions: "minimal", intensity: "cinematic", freedom: "balanced" },
    tags: ["lifestyle", "travel", "vlog"],
    required: ["chronology or coherent visual arc", "natural or filmic grading", "motivated transitions", "beat-matched montage", "ambient audio", "restrained typography"],
    prohibited: ["random shot order", "heavy captions covering the scene", "stock-looking fabricated moments"],
    roles: ["b-roll", "establishing", "detail", "ambient-audio", "music"],
    timing: { minShotSec: 0.8, maxShotSec: 6, titleHoldSec: 2 },
    qa: ["visual arc coherent", "grade consistent", "ambient bed not clipped"]
  },
  {
    id: "AV-07", name: "Viral UGC & Direct Response", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true },
    defaults: { mode: "A", format: "9x16", durationSec: 30, captions: "kinetic", intensity: "moderate", freedom: "balanced" },
    tags: ["ugc", "marketing", "product"],
    required: ["hook / problem / demo / proof / CTA when approved", "natural source footage", "product details or cutouts", "credible claims and disclosures"],
    prohibited: ["fabricated results or testimonials", "unapproved CTA wording", "fake before/after"],
    roles: ["product", "presenter", "demo", "proof", "cta"],
    timing: { hookMaxSec: 3, ctaMinSec: 2, proofMaxSec: 10 },
    qa: ["claims supported by footage", "CTA matches approved text", "disclosures present"]
  },
  {
    id: "AV-08", name: "Premium Product Cinematic", modes: ["B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true, selective3d: true },
    defaults: { mode: "B", format: "16x9", durationSec: 30, captions: "minimal", intensity: "cinematic", freedom: "balanced" },
    tags: ["product", "premium", "launch"],
    required: ["product hero", "macro details", "controlled pacing", "elegant type", "precise sound design", "facts preserved"],
    prohibited: ["inventing product features", "distorting product appearance", "busy overlays"],
    roles: ["hero", "macro", "detail", "logo", "music", "sfx"],
    timing: { heroHoldSec: 2, shotMinSec: 1.2, titleHoldSec: 1.5 },
    qa: ["product appearance unaltered", "claims factual", "logo clear space respected"]
  },
  {
    id: "AV-09", name: "Product & UI Demonstration", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true },
    defaults: { mode: "B", format: "16x9", durationSec: 45, captions: "minimal", intensity: "moderate", freedom: "balanced" },
    tags: ["saas", "demo", "tutorial", "screen"],
    required: ["actual UI state", "cursor cues", "tracked annotations", "focused zoom", "readable interface", "before/after task result"],
    prohibited: ["fabricated functionality", "unreadable UI after zoom", "annotations drifting off target"],
    roles: ["screen-capture", "cursor", "annotation", "voiceover", "result-state"],
    timing: { cursorLeadSec: 0.4, annotationHoldSec: 1.5, maxZoomSec: 6 },
    qa: ["UI text legible", "annotations track the target", "no invented features"]
  },
  {
    id: "AV-10", name: "Documentary Storytelling", modes: ["A", "B", "C"],
    caps: { captions: true, reframing: true, motion: true, compositing: true, selective3d: true },
    defaults: { mode: "B", format: "16x9", durationSec: 60, captions: "editorial", intensity: "cinematic", freedom: "balanced" },
    tags: ["documentary", "explainer", "narrative"],
    required: ["evidence-led narrative", "archives/maps/collage", "2.5D depth where useful", "sourced facts", "motivated camera and cuts", "evidence differentiated from illustration"],
    prohibited: ["unsourced facts", "AI-invented archives presented as real", "sensational editing that distorts meaning"],
    roles: ["evidence", "archive", "map", "illustration", "narration", "ambient-audio"],
    timing: { evidenceMinHoldSec: 2, narrationGapSec: 0.3, titleHoldSec: 2.5 },
    qa: ["sources recorded per fact", "illustration labeled", "archive rights recorded"]
  },
  {
    id: "AV-11", name: "Minimalist Conceptual", modes: ["B", "C"],
    caps: { captions: true, reframing: false, motion: true, compositing: true },
    defaults: { mode: "B", format: "16x9", durationSec: 30, captions: "editorial", intensity: "minimal", freedom: "balanced" },
    tags: ["minimal", "conceptual", "essay"],
    required: ["sparse type", "generous negative space", "semantic geometric metaphors", "reflective pacing", "restrained audio and camera"],
    prohibited: ["needless effects", "dense captions", "decoration without meaning"],
    roles: ["type", "geometric-shape", "texture", "ambient-audio"],
    timing: { minHoldSec: 2, maxElementsPerFrame: 2, fadeSec: 0.6 },
    qa: ["one idea per beat", "contrast within bounds", "no crowded frame"]
  }
];

const FORMATS = [
  { id: "9x16", tested: true },
  { id: "16x9", tested: true },
  { id: "1x1", tested: false },
  { id: "4x5", tested: false }
];

for (const t of T) {
  const dir = path.join(ROOT, "templates", t.id);
  fs.mkdirSync(path.join(dir, "layouts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "previews"), { recursive: true });

  const templateFile = path.join(dir, "template.json");
  if (!fs.existsSync(templateFile)) {
    fs.writeFileSync(templateFile, JSON.stringify({
      schemaVersion: 1,
      id: t.id,
      name: t.name,
      revision: 1,
      modes: t.modes,
      formats: FORMATS,
      capabilities: t.caps,
      defaults: t.defaults,
      primaryFormat: t.defaults.format,
      tags: t.tags
    }, null, 2) + "\n");
  }

  const contractFile = path.join(dir, "contract.json");
  if (!fs.existsSync(contractFile)) {
    fs.writeFileSync(contractFile, JSON.stringify({
      schemaVersion: 1,
      templateId: t.id,
      modes: t.modes,
      requiredTreatments: t.required,
      prohibitedTreatments: t.prohibited,
      assetRoles: t.roles,
      timingConstraints: t.timing,
      brandConstraints: [
        "semantic brand roles are mandatory; do not hardcode a brand palette",
        "unapproved brand assets must not render"
      ],
      references: { styleEvidence: [], note: "Reference studies require recorded provenance; no reference assets are stored in this repository." }
    }, null, 2) + "\n");
  }

  const qaFile = path.join(dir, "qa.json");
  if (!fs.existsSync(qaFile)) {
    fs.writeFileSync(qaFile, JSON.stringify({
      schemaVersion: 1,
      templateId: t.id,
      hardChecks: t.qa,
      forbiddenTreatments: t.prohibited,
      subjectiveChecks: ["pacing", "visual hierarchy", "hook and payoff", "style fidelity"],
      previews: { required: ["9x16", "16x9"], optional: ["1x1", "4x5"] }
    }, null, 2) + "\n");
  }
  console.log("ok", t.id);
}
