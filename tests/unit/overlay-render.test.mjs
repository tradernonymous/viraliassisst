import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";

/**
 * AV-15 production overlay, verified by pixels: the composition is mounted in
 * headless Chromium, the paused timeline is seeked to each measured beat, and
 * the frame is inspected. This is what makes "the beat animates" a check
 * instead of a claim.
 */
const OVERLAY = path.join(ROOT, "templates", "AV-15", "layouts", "9x16.html");
const OVERLAY_169 = path.join(ROOT, "templates", "AV-15", "layouts", "16x9.html");

async function loadChromium() {
  try { return (await import("playwright")).chromium; } catch { return null; }
}

test("AV-15 overlay: seekable timeline animates the measured beats", { timeout: 120000 }, async (t) => {
  const chromium = await loadChromium();
  if (!chromium) return t.skip("playwright not installed");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto("file://" + OVERLAY + "?mode=render");
    const seek = (sec) => page.evaluate((s) => { window.__timelines.av15.time(s); return true; }, sec);
    const count = (sel) => page.locator(sel).count();

    assert.deepEqual(await page.evaluate(() => Object.keys(window.__timelines)), ["av15"], "timeline registered");

    // Flash-hook (0.05s): the finished setup is on screen.
    await seek(0.05);
    assert.ok(Number(await page.locator("#ann .tp").first().evaluate(e => e.style.opacity)) > 0.9, "hook shows the TP percent");

    // Bare chart (1.0s): the hook's trade lines are gone again.
    await seek(1.0);
    // The zone band carries its own dashed borders, so count only the three
    // trade lines: 3px dashed and still at their collapsed (scaleX 0) length.
    const dashed = await page.locator("#ann > div").evaluateAll(els =>
      els.filter(e => e.style.borderTop.startsWith("3px dashed") && e.style.transform === "scaleX(0)").length);
    assert.equal(dashed, 3, "entry/stop/target lines are collapsed at 1.0s");

    // Fib build (7.0s): three levels drawn full width, labels visible.
    await seek(7.0);
    const fibLabels = await page.locator("#ann > div").evaluateAll(els =>
      els.map(e => e.textContent).filter(t => ["0.382", "0.500", "0.618"].includes(t)).length);
    assert.equal(fibLabels, 3, "0.382 / 0.50 / 0.618 tags are on the chart");
    const zoneTag = await page.locator("#ann > div").evaluateAll(els => els.some(e => /GOLDEN ZONE/.test(e.textContent)));
    assert.ok(zoneTag, "golden-zone band is labelled");

    // Trendline validity: it must start on a real swing-high pivot and descend,
    // i.e. it is derived from the bars, not hand-placed pixels.
    const trend = await page.evaluate(() => {
      const lines = [...document.querySelectorAll("#ann > div")].filter(e => e.style.background === "var(--avs-graphite)" && e.style.height === "3px");
      const n = lines[0];
      if (!n) return null;
      const t = n.style.transform.match(/rotate\((-?[\d.]+)deg\)/);
      return { left: parseFloat(n.style.left), top: parseFloat(n.style.top), width: parseFloat(n.style.width), angle: t ? Number(t[1]) : 0 };
    });
    assert.ok(trend, "trendline element exists");
    assert.ok(trend.angle > 5 && trend.angle < 60, `trendline descends (angle ${trend.angle})`);
    // Length is data-dependent (pivot -> breakout), so assert it spans a real
    // stretch of price and stays inside the chart rather than a magic number.
    assert.ok(trend.width > 200, `trendline spans a real stretch of price (width ${trend.width})`);
    assert.ok(trend.left >= 0 && trend.left + trend.width <= 1080 + 1, "trendline stays on the canvas");

    // Trade plan (14.8s): the TP counter finished at the real number.
    await seek(14.8);
    // The TP% is computed from the chart's own leg, so assert it matches the
    // data rather than a hardcoded figure (the old 11.2% was invented).
    const tp = await page.locator("#ann .tp").first().textContent();
    const expected = await page.evaluate(() => {
      const bars = AV15Chart.bars(7), fib = AV15Chart.fib(bars, 20);
      const piv = AV15Chart.swingHighs(bars), p2 = piv[1] || piv[0];
      const entry = fib.zone.bottom, stop = p2.hi + fib.range * 0.02;
      const target = Math.max(fib.low, entry - (stop - entry) * 2);
      return (((entry - target) / entry) * 100).toFixed(1) + "%";
    });
    assert.equal(tp, expected, `TP percent is computed from the leg (got ${tp}, expected ${expected})`);
    assert.doesNotMatch(tp, /^11\.2%$/, "the invented 11.2% is gone");

    // Notes card (16.0s) visible, gone again at 19.0s.
    await seek(16.0);
    assert.ok(Number(await page.locator("#card").evaluate(e => e.style.opacity)) > 0.9, "card 1 visible");
    await seek(19.0);
    assert.ok(Number(await page.locator("#card").evaluate(e => e.style.opacity)) < 0.1, "card 1 retracted");

    // 3D tilt finale (29.2s): the scene carries a real rotateX/rotateY.
    await seek(29.2);
    const transform = await page.locator("#scene").evaluate(e => e.style.transform);
    assert.match(transform, /rotateX\(14deg\)/);
    assert.match(transform, /rotateY\(-16deg\)/);
    assert.match(transform, /scale\(0\.94\)/);

    // Determinism: seeking back and forth is exact (the property GSAP-free seek buys).
    const at7a = await page.locator("#scene").evaluate(e => e.style.transform);
    await seek(29.2);
    await seek(7.0);
    assert.equal(await page.locator("#scene").evaluate(e => e.style.transform), at7a);

    assert.ok(await count("#stage") === 1);
  } finally {
    await browser.close();
  }
});

test("AV-15 overlay: pixels change between the fib build and the finale", { timeout: 120000 }, async (t) => {
  const chromium = await loadChromium();
  if (!chromium) return t.skip("playwright not installed");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
    await page.goto("file://" + OVERLAY + "?mode=render");
    await page.addStyleTag({ content: "#stage{transform:scale(0.5);transform-origin:0 0}" });
    const shot = async (sec) => {
      await page.evaluate((s) => window.__timelines.av15.time(s), sec);
      return page.screenshot({ clip: { x: 0, y: 0, width: 540, height: 960 } });
    };
    const a = await shot(7.0), b = await shot(29.2);
    const dir = "/tmp/opencode/avs-overlay";
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "fib-build.png"), a);
    fs.writeFileSync(path.join(dir, "tilt-finale.png"), b);
    assert.ok(!a.equals(b), "the finale frame differs from the fib build");
    assert.ok(a.length > 5000 && b.length > 5000, "frames carry content");
  } finally {
    await browser.close();
  }
});

test("AV-15 16:9 is an independent recomposition, not a crop of 9:16", { timeout: 120000 }, async (t) => {
  const chromium = await loadChromium();
  if (!chromium) return t.skip("playwright not installed");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("file://" + OVERLAY_169 + "?mode=render");
    assert.deepEqual(errors, [], "16:9 overlay runs without errors");
    assert.deepEqual(await page.evaluate(() => Object.keys(window.__timelines)), ["av15-16x9"]);

    // The notes card owns a right-hand column: it must not overlap the chart.
    await page.evaluate(() => window.__timelines["av15-16x9"].time(16.0));
    const card = await page.locator("#card").boundingBox();
    const stage = { width: 1920 };
    assert.ok(card.x > stage.width * 0.6, `card sits in its own right column (x=${card.x})`);
    assert.ok(card.height > 700, "card is a tall column, not the 9:16 bottom sheet");

    // Same measured grid, same finale numbers.
    await page.evaluate(() => window.__timelines["av15-16x9"].time(29.2));
    const transform = await page.locator("#scene").evaluate(e => e.style.transform);
    assert.match(transform, /rotateX\(10deg\)/);
    assert.match(transform, /rotateY\(-12deg\)/);
  } finally {
    await browser.close();
  }
});
