/**
 * AV-15 chart data: the taught setup, authored deterministically.
 *
 * The chart must CONTAIN the setup the narration teaches, or the drawings are
 * fiction. Structure (scripted, noise is seeded jitter only):
 *   impulse down -> retracement leg 1 -> pull back -> retracement leg 2
 *   (two consecutive swing highs = the descending trendline anchors)
 *   -> price falls into the golden zone -> entry -> measured move to target.
 *
 * Exposed on window.AV15Chart. Shared by the 9:16 and 16:9 overlays so the two
 * layouts can never disagree about the market they depict.
 */
(function (global) {
  "use strict";

  /** Build the bar series. `seed` changes only the jitter, never the structure. */
  function bars(seed) {
    var out = [], price = 0.62, s = seed || 7;
    var rnd = function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    // [barCount, totalPriceDelta] - the structural skeleton.
    // The retracement must reach the 0.5-0.618 zone of the impulse leg: that is
    // the setup being taught (price returns to the golden zone and gets rejected
    // at the descending trendline). A shallow retracement would put the lower
    // highs BELOW the entry, which is not a short setup at all.
    //   impulse -0.30 over 20 bars -> leg range 0.30
    //   retracement +0.165 (~0.55 of the leg) = inside the 0.5-0.618 zone
    var legs = [
      [20, -0.30], // impulse down (swing high -> swing low)
      [10, 0.165], // retracement into the golden zone -> first swing high
      [5, -0.05],  // shallow pull back (higher low)
      [7, 0.03],   // second push -> lower swing high, at the trendline
      [6, -0.10],  // rejection, back down through the zone -> entry
      [12, 0.16]   // measured move to target
    ];
    legs.forEach(function (leg) {
      var step = leg[1] / leg[0];
      for (var j = 0; j < leg[0]; j++) {
        var open = price;
        price += step + (rnd() - 0.5) * 0.006;
        out.push({ o: open, c: price, hi: Math.max(open, price) + rnd() * 0.004, lo: Math.min(open, price) - rnd() * 0.004 });
      }
    });
    return out;
  }

  /** Fractal swing highs (2 bars each side) - the trendline anchors. */
  function swingHighs(series) {
    var pivots = [];
    for (var i = 2; i < series.length - 2; i++) {
      var h = series[i].hi;
      if (h > series[i - 1].hi && h > series[i - 2].hi && h > series[i + 1].hi && h > series[i + 2].hi) pivots.push({ i: i, hi: h });
    }
    return pivots;
  }

  /**
   * The impulse leg (swing high -> swing low) and the Fibonacci retracement
   * levels computed ON IT. A fib level is a price: low + (high - low) * ratio.
   * Levels are never fixed pixel fractions - they must sit on the real leg or
   * the zone is decoration rather than analysis.
   *
   * PRICE ORDER (easy to get backwards): the retracement is measured from the
   * LOW upward, so the deeper ratio is HIGHER in price:
   *     0.618 > 0.50 > 0.382
   * On screen (y grows downward) that is 0.618 drawn lowest-to-highest pixel
   * order reversed: 0.618 at the top of the zone, 0.382 at the bottom.
   */
  function fib(series, legBars) {
    var n = legBars || 20;
    var high = -Infinity, low = Infinity, hiBar = 0, loBar = 0;
    for (var i = 0; i < Math.min(n, series.length); i++) {
      if (series[i].hi > high) { high = series[i].hi; hiBar = i; }
      if (series[i].lo < low) { low = series[i].lo; loBar = i; }
    }
    var at = function (ratio) { return low + (high - low) * ratio; };
    return {
      high: high, low: low, highBar: hiBar, lowBar: loBar, range: high - low,
      levels: [0.382, 0.5, 0.618].map(function (r) { return { ratio: r, price: at(r) }; }),
      // Retracement upward from the low: the golden zone is 0.5-0.618 of the leg.
      zone: { top: at(0.618), bottom: at(0.5) },
      at: at
    };
  }

  global.AV15Chart = { bars: bars, swingHighs: swingHighs, fib: fib };
})(typeof window !== "undefined" ? window : globalThis);
