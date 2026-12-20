import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../scripts/paths.mjs";

/**
 * AV-15 chart invariants. These are trading facts, not pixel tests: a chart that
 * teaches a Fibonacci short setup must actually contain a valid one. Every
 * assertion below failed at some point during development.
 */
const file = path.join(ROOT, "templates", "AV-15", "layouts", "chart-data.js");
const src = fs.readFileSync(file, "utf8");
// The module assigns `global.AV15Chart`, where global is globalThis when there
// is no window - so run it with the real global and read the export back.
new Function(src)();
const AV15Chart = globalThis.AV15Chart;
test("chart-data.js exports its API", () => {
  assert.ok(AV15Chart && typeof AV15Chart.bars === "function", "AV15Chart.bars exported");
});

test("the chart contains the taught setup: impulse leg, retracement into the zone, rejection", () => {
  const bars = AV15Chart.bars(7);
  const fib = AV15Chart.fib(bars, 20);
  // The leg is a real impulse: high above low, range positive.
  assert.ok(fib.high > fib.low, "impulse leg has a high above its low");
  assert.ok(fib.range > 0.2, `leg range is meaningful (${fib.range.toFixed(3)})`);
  // Fib levels are prices ON the leg. The retracement is measured from the LOW
  // upward, so the deeper ratio sits higher: 0.618 > 0.50 > 0.382 in price.
  const [l382, l50, l618] = fib.levels;
  assert.ok(l618.price > l50.price && l50.price > l382.price, "0.618 > 0.50 > 0.382 in price");
  assert.equal(l382.price, fib.at(0.382), "level is exactly low + range * ratio");
  for (const lv of fib.levels) {
    assert.ok(lv.price >= fib.low && lv.price <= fib.high, `${lv.ratio} level lies inside the leg`);
  }
  // The retracement actually reaches the golden zone (this was the trendline bug's root cause).
  const zoneBars = bars.slice(20, 42);
  const zoneTop = Math.max(...zoneBars.map(b => b.hi));
  assert.ok(zoneTop >= fib.zone.bottom - 1e-9, `retracement reaches the zone (${zoneTop.toFixed(3)} >= ${fib.zone.bottom.toFixed(3)})`);
});

test("the trendline is drawn on real pivots and the trade is a valid short", () => {
  const bars = AV15Chart.bars(7);
  const fib = AV15Chart.fib(bars, 20);
  const pivots = AV15Chart.swingHighs(bars);
  assert.ok(pivots.length >= 2, `at least two swing highs to anchor a line (${pivots.length})`);
  const [p1, p2] = pivots;
  assert.ok(p1.i < p2.i, "anchors are in time order");
  assert.ok(p2.hi < p1.hi, "the second anchor is a LOWER high (a descending trendline)");
  assert.ok(p2.hi > fib.low && p1.hi <= fib.high + 1e-9, "both anchors sit on the printed price");

  // Short setup: stop above entry, target below, R:R positive and the target on-chart.
  const entry = fib.zone.bottom, stop = p2.hi + fib.range * 0.02, risk = stop - entry;
  assert.ok(risk > 0, `risk is positive for a short (${risk.toFixed(4)})`);
  const target = Math.max(fib.low, entry - risk * 2);
  assert.ok(target < entry, "target is below entry");
  const minLow = Math.min(...bars.map(b => b.lo));
  assert.ok(target >= minLow, "target stays on the printed price range");
  const tpPercent = ((entry - target) / entry) * 100;
  assert.ok(tpPercent > 1 && tpPercent < 25, `TP% is plausible, not the whole leg (${tpPercent.toFixed(1)}%)`);
});

test("both layouts share one chart source and derive every level from it", () => {
  for (const f of ["9x16.html", "16x9.html"]) {
    const html = fs.readFileSync(path.join(ROOT, "templates", "AV-15", "layouts", f), "utf8");
    assert.ok(html.includes("AV15Chart.bars("), `${f} uses the shared bar series`);
    assert.ok(html.includes("AV15Chart.fib("), `${f} derives fib levels from the leg`);
    assert.ok(html.includes("AV15Chart.swingHighs("), `${f} derives the trendline from pivots`);
    // No hand-placed price geometry left: a fib level must not be a pixel fraction.
    assert.ok(!/top \+ 0\.(382|5|618) \* height/.test(html), `${f} has no pixel-fraction fib levels`);
    assert.ok(!/performance\.now|requestAnimationFrame/.test(html), `${f} composition is wall-clock free`);
  }
});
