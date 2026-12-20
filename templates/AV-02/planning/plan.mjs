/**
 * AV-02 planning layer - preset -> beat plan -> validated plan.
 *
 * The plan is the artifact between "the user picked a style" and "the agent
 * authors overlays": a deterministic beat sheet (hook window, pattern
 * interrupt, body beats, CTA) where every beat names the element and effect
 * that draws it. It is data, like the presets: no color, font or duration is
 * invented here - beat lengths come from the preset's pacing and from
 * contract.json timingConstraints, and hook formulas come from the short-form
 * hook vocabulary the template already plans with.
 *
 * Pure functions, no filesystem writes: the CLI (scripts/av02.mjs) persists.
 */

/**
 * Hook formulas, one per opening shape. `onScreen` is what the muted viewer
 * reads in frame one, `spoken` is the voice line that differs from it, and
 * `visual` is what has to be true of the first frames.
 */
export const HOOK_FORMULAS = {
  T1: { name: "Cold-open result", goal: "completion",
    onScreen: "{result} in {timeframe}",
    spoken: "this took {number} tries. here is the one that worked.",
    visual: "the finished result in frame one, no intro, no greeting" },
  T2: { name: "Pattern interrupt", goal: "completion",
    onScreen: "you are doing {thing} wrong",
    spoken: "stop {thing you are doing}. you are doing it backwards.",
    visual: "one frame that does not match the niche, then snap back" },
  T3: { name: "Specific-number reveal", goal: "saves",
    onScreen: "{odd number} {unit}",
    spoken: "{odd number} {unit}. most people guess way off.",
    visual: "the number big, then the proof it came from" },
  T4: { name: "Open loop question", goal: "comments",
    onScreen: "why does {thing} {weird behavior}?",
    spoken: "why does {thing} {weird behavior}? the answer is not what you think.",
    visual: "the thing misbehaving, question held, no answer yet" },
  T5: { name: "Relatable call-out", goal: "shares",
    onScreen: "pov: {hyper-specific situation}",
    spoken: "if you {hyper-specific situation}, this is for you.",
    visual: "the exact situation, recognizable, no setup" },
  T6: { name: "Bold claim, no hedge", goal: "comments",
    onScreen: "{claim}, flat",
    spoken: "{claim}. no maybe, no depends.",
    visual: "the claim as the only thing on screen" },
  T7: { name: "Listicle promise", goal: "saves",
    onScreen: "{N} {things} for {payoff}",
    spoken: "{N} {things} that {payoff}. number {X} surprised me.",
    visual: "counter 1 / {N} in the corner from the first second" },
  T8: { name: "Story in medias res", goal: "completion",
    onScreen: "{the tense moment}, already happening",
    spoken: "start at the tension, not at the beginning.",
    visual: "the middle of the story, no who/what warm-up" },
  T9: { name: "Tutorial cold start", goal: "saves",
    onScreen: "how to {result} (save this)",
    spoken: "here is how to {result} in {timeframe}. step one, right now.",
    visual: "one second of the finished result, then step one" },
  T10: { name: "Trend-ride with a twist", goal: "shares",
    onScreen: "{trend} but for {niche}",
    spoken: "{trend}, except for {niche}.",
    visual: "the recognizable trend shape, bent to this niche" }
};

/** Content pillars a plan can belong to (one video, not a week mix). */
export const PILLARS = ["Teach", "Story", "Trend", "Promotion"];

/** Which registered element draws a preset effect (manifest ids). */
export const EFFECT_ELEMENTS = {
  "word-highlight": "animated-caption",
  "scale-pop": "kinetic-text",
  "letter-bounce": "kinetic-text",
  "scale-pop-overshoot": "kinetic-text",
  "badge-pop": "sticker-badge",
  "chart-draw": "bar-chart",
  "count-up": "counter",
  "highlight-number": "ticker-strip",
  "rgb-split": "kinetic-text",
  "shake": "shape-wipe",
  "flash": "shape-wipe",
  "parallax": "background-gradient",
  "subtle-glow": "background-gradient",
  "progress-bar": "progress-bar",
  "timer": "counter",
  "hook-text": "kinetic-text",
  "pattern-interrupt": "shape-wipe",
  "cta-card": "lower-third"
};

/**
 * Gates a plan unlocks, named by the runbook state they lead to
 * (skills/avs-master-editor/SKILL.md state machine), so a plan never invents a
 * second process.
 */
export const PLAN_GATES = [
  { state: "confirmed", ask: "duration, format and style preset fixed" },
  { state: "treatment_locked", ask: "hook formula and beat sheet approved" },
  { state: "brand_locked", ask: "one brand resolved, tokens only" },
  { state: "draft", ask: "draft sample reviewed before the full render" },
  { state: "qa", ask: "hard checks pass on the export" }
];

const DEFAULT_TIMING = { hookMaxSec: 3, fastCutSec: [1, 3], ctaMinSec: 1.5 };

const round = Math.round;

/** Spread `total` over `n` beats, first beats taking the remainder. */
function spread(total, n) {
  const base = Math.floor(total / n), rem = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Preset -> beat plan.
 *
 * @param {object} preset one entry of styles/presets.json
 * @param {object} [opts] { durationSec, fps, format, timing (contract timingConstraints) }
 */
export function beatPlan(preset, opts = {}) {
  const fps = opts.fps ?? 30;
  const durationSec = opts.durationSec ?? 30;
  const timing = { ...DEFAULT_TIMING, ...(opts.timing || {}) };
  const totalFrames = round(durationSec * fps);

  const formulaId = preset.planning?.hookFormula;
  const formula = HOOK_FORMULAS[formulaId];
  if (!formula) throw Object.assign(new Error(`preset "${preset.id}" has no known hook formula (${formulaId || "missing"})`), { code: 3 });
  const pillar = preset.planning?.pillar;
  if (!PILLARS.includes(pillar)) throw Object.assign(new Error(`preset "${preset.id}" has unknown pillar "${pillar}"`), { code: 3 });

  // Hook window: the contract's max, never more than a fifth of the piece.
  const hookFrames = Math.max(1, Math.min(round(timing.hookMaxSec * fps), round(totalFrames * 0.2)));
  // The preset's own pacing narrows the cut range; the contract's fast-cut
  // bounds are the floor it may not go under.
  const own = preset.pacing?.cutSec || timing.fastCutSec;
  const cutMin = Math.max(own[0], timing.fastCutSec[0]);
  const cutMax = Math.max(own[1], cutMin);
  const minCut = Math.max(1, round(cutMin * fps));
  const targetCut = round(((cutMin + cutMax) / 2) * fps);
  const ctaFrames = Math.min(totalFrames - hookFrames, Math.max(round(timing.ctaMinSec * fps), round(totalFrames * 0.08)));
  const bodyFrames = totalFrames - hookFrames - ctaFrames;

  let bodyBeats = Math.max(1, round(bodyFrames / targetCut));
  while (bodyBeats > 1 && bodyFrames / bodyBeats < minCut) bodyBeats--;

  const effects = preset.effects?.length ? preset.effects : ["hook-text"];
  const hookEffect = effects.includes("hook-text") ? "hook-text" : effects[0];

  const beats = [];
  const push = (kind, from, frames, effect) => {
    const el = EFFECT_ELEMENTS[effect] || "kinetic-text";
    beats.push({
      index: beats.length,
      kind,
      fromFrame: from,
      toFrame: from + frames,
      frames,
      sec: Number((frames / fps).toFixed(3)),
      heroElement: el,
      effect,
      entryFrames: Math.min(8, Math.floor(frames / 3)),
      holdFrames: 0
    });
  };

  push("hook", 0, hookFrames, hookEffect);
  // Body effects: the preset's effects minus the hook and CTA ones, so the CTA
  // card is not spent before the CTA.
  const bodyEffects = effects.filter(e => e !== hookEffect && e !== "cta-card");
  const bodyPool = bodyEffects.length > 1 ? bodyEffects
    : bodyEffects.length === 1 ? [bodyEffects[0], "word-highlight"] // one accent: alternate it with the caption carrier
    : effects;
  const bodySizes = spread(bodyFrames, bodyBeats);
  let cursor = hookFrames;
  bodySizes.forEach((frames, i) => {
    const kind = bodyBeats === 1 ? "payoff" : i === 0 ? "context" : i === bodyBeats - 1 ? "payoff" : "escalation";
    push(kind, cursor, frames, bodyPool[i % bodyPool.length]);
    cursor += frames;
  });
  push("cta", hookFrames + bodyFrames, ctaFrames, effects.includes("cta-card") ? "cta-card" : effects[effects.length - 1]);

  // End hold: the final beat's motion finishes early enough to rest, 30-45 frames.
  const last = beats[beats.length - 1];
  last.holdFrames = Math.min(45, Math.max(30, round(last.frames * 0.5)));
  if (last.holdFrames >= last.frames) last.holdFrames = Math.max(0, last.frames - 1);

  const plan = {
    schemaVersion: 1,
    templateId: "AV-02",
    preset: preset.id,
    presetName: preset.name,
    format: opts.format || "9x16",
    fps,
    durationSec,
    totalFrames,
    hook: {
      formula: formulaId,
      name: formula.name,
      goal: formula.goal,
      pillar,
      windowFrames: [0, hookFrames],
      windowSec: Number((hookFrames / fps).toFixed(3)),
      onScreen: formula.onScreen,
      spoken: formula.spoken,
      visual: formula.visual
    },
    patternInterruptFrame: hookFrames,
    beatToleranceFrames: 3,
    cutRangeSec: [cutMin, cutMax],
    cta: { fromFrame: last.fromFrame, toFrame: last.toFrame, minFrames: round(timing.ctaMinSec * fps) },
    timing,
    beats,
    gates: PLAN_GATES
  };
  return { ...plan, checks: validatePlan(plan) };
}

/**
 * Plan -> list of { field, message }. Empty means the plan is producible.
 * @param {object} plan
 * @param {object} [opts] { timing } overrides the plan's own timing block
 */
export function validatePlan(plan, opts = {}) {
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  const timing = { ...DEFAULT_TIMING, ...(plan.timing || {}), ...(opts.timing || {}) };
  const fps = plan.fps ?? 30;
  const beats = plan.beats || [];

  if (!HOOK_FORMULAS[plan.hook?.formula]) err("hook.formula", `unknown hook formula "${plan.hook?.formula}"`);
  if (!PILLARS.includes(plan.hook?.pillar)) err("hook.pillar", `unknown pillar "${plan.hook?.pillar}"`);
  if (plan.totalFrames !== round((plan.durationSec ?? 0) * fps)) err("totalFrames", "totalFrames is not durationSec x fps");
  if (!beats.length) { err("beats", "plan has no beats"); return errors; }

  if (beats[0].kind !== "hook") err("beats[0].kind", "first beat must be the hook");
  if (beats[0].fromFrame !== 0) err("beats[0].fromFrame", "hook must start at frame 0");
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (i > 0 && b.fromFrame !== beats[i - 1].toFrame) err(`beats[${i}].fromFrame`, `beat ${i} does not start where beat ${i - 1} ends`);
    if (b.toFrame - b.fromFrame !== b.frames) err(`beats[${i}].frames`, "frames does not match toFrame - fromFrame");
    if (!b.heroElement) err(`beats[${i}].heroElement`, "beat names no element to draw it");
    if (!b.effect) err(`beats[${i}].effect`, "beat names no effect");
    if (!(b.entryFrames >= 1 && b.entryFrames < b.frames)) err(`beats[${i}].entryFrames`, "entry budget must be at least 1 frame and shorter than the beat");
  }
  if (beats[beats.length - 1].toFrame !== plan.totalFrames) err("beats", "beats do not cover the whole duration");

  const hookFrames = beats[0].frames;
  if (hookFrames > round(timing.hookMaxSec * fps)) err("beats[0].frames", `hook is ${hookFrames} frames, over the ${round(timing.hookMaxSec * fps)} frame max`);
  if (plan.patternInterruptFrame !== beats[0].toFrame) err("patternInterruptFrame", "pattern interrupt must land on the hook's last frame");
  if (!beats.some(b => b.fromFrame === plan.patternInterruptFrame)) err("patternInterruptFrame", "pattern interrupt is not a beat boundary");

  const minCut = round((plan.cutRangeSec?.[0] ?? timing.fastCutSec[0]) * fps);
  for (const b of beats.slice(1, -1)) {
    if (b.frames < minCut) err(`beats[${b.index}].frames`, `${b.frames} frames is under the ${minCut} frame minimum cut`);
  }

  const last = beats[beats.length - 1];
  if (last.kind !== "cta") err("beats", "last beat must be the CTA");
  if (last.frames < round(timing.ctaMinSec * fps)) err("cta", `CTA is ${last.frames} frames, under the ${round(timing.ctaMinSec * fps)} frame minimum`);
  if (!(last.holdFrames >= 30 && last.holdFrames <= 45)) err("beats[-1].holdFrames", "the end hold must be 30-45 frames");
  if (last.holdFrames >= last.frames) err("beats[-1].holdFrames", "the end hold does not fit inside the CTA");

  return errors;
}

/** Plan -> a beat sheet an agent or a human can work from. */
export function planToMarkdown(plan) {
  const errors = plan.checks?.length ?? 0;
  const lines = [
    `# AV-02 beat plan - ${plan.presetName} (${plan.format}, ${plan.durationSec} s, ${plan.totalFrames} frames @ ${plan.fps} fps)`,
    "",
    `Hook **${plan.hook.formula} ${plan.hook.name}** - goal ${plan.hook.goal}, pillar ${plan.hook.pillar}`,
    `Hook window 0-${plan.hook.windowFrames[1]} (${plan.hook.windowSec} s) - pattern interrupt at frame ${plan.patternInterruptFrame} - CTA ${plan.cta.fromFrame}-${plan.cta.toFrame}`,
    "",
    `- on screen: \`${plan.hook.onScreen}\``,
    `- spoken: \`${plan.hook.spoken}\``,
    `- visual: ${plan.hook.visual}`,
    "",
    "| # | kind | frames | sec | element | effect | entry | hold |",
    "|---|---|---|---|---|---|---|---|",
    ...plan.beats.map(b => `| ${b.index} | ${b.kind} | ${b.fromFrame}-${b.toFrame} | ${b.sec} | ${b.heroElement} | ${b.effect} | ${b.entryFrames} | ${b.holdFrames} |`),
    "",
    `Cuts land on beat onsets within +/-${plan.beatToleranceFrames} frames; verify against the audio map before the fine cut.`,
    "",
    "## Gates",
    ...plan.gates.map(g => `- \`${g.state}\`: ${g.ask}`),
    "",
    errors ? `Plan has ${errors} blocking check(s); see \`checks\`.` : "Plan passes its checks."
  ];
  return lines.join("\n") + "\n";
}
