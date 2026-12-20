/**
 * Shared chart-annotation components for template overlays.
 *
 * One file, no build step, loaded with a plain <script src>. Every component is
 * a small element factory plus a frame-based tween helper, so an overlay's
 * timeline stays authoritative and deterministic (frames -> seconds, no clock,
 * no randomness). Components emit DOM only; geometry comes from the caller's
 * data so nothing here is template-specific.
 *
 * Usage in an overlay composition:
 *   <script src="../../_shared/annotations.js"></script>
 *   const A = AVSAnn; const tl = AVSTl.create({paused:true});
 *   const line = A.hline(parent, {top: 640, left: 70, width: 920, color: "#D4AF37"});
 *   A.drawLine(tl, line, { at: 3.4, frames: 17, fps: 30 });
 *   const pct = A.counter(parent, { left: 655, top: 1225, cls: "tp-big" });
 *   A.countUp(tl, pct, { at: 26.5, frames: 20, fps: 30, to: 11.2, decimals: 1, suffix: "%" });
 */
(function (global) {
  "use strict";

  /** Create (or reuse) a positioned element under parent. */
  function el(parent, tag, cls, style) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (style) Object.assign(node.style, style);
    parent.appendChild(node);
    return node;
  }

  function box(parent, cls, o) {
    return el(parent, "div", cls, {
      position: "absolute",
      left: (o.left ?? 0) + "px",
      top: (o.top ?? 0) + "px",
      width: o.width != null ? o.width + "px" : undefined,
      height: o.height != null ? o.height + "px" : undefined,
      background: o.fill
    });
  }

  /** Horizontal rule at a chart level (fib line, entry/stop/target line). */
  function hline(parent, o) {
    var n = box(parent, o.cls || "", { left: o.left, top: o.top, width: o.width, height: o.height ?? 3, fill: o.color });
    n.style.transformOrigin = "0% 50%";
    n.style.transform = "scaleX(0)";
    if (o.dashed) n.style.borderTop = "3px dashed " + o.color;
    return n;
  }

  /** Shaded zone band between two chart levels. */
  function band(parent, o) {
    var n = box(parent, o.cls || "", { left: o.left, top: o.top, width: o.width, height: o.height, fill: o.fill });
    if (o.strokeTop) n.style.borderTop = "2px dashed " + o.strokeTop;
    if (o.strokeBottom) n.style.borderBottom = "2px dashed " + o.strokeBottom;
    n.style.opacity = "0";
    return n;
  }

  /** Rotated straight line from (x1,y1) to (x2,y2) - trendlines, swing paths. */
  function segment(parent, o) {
    var dx = o.x2 - o.x1, dy = o.y2 - o.y1;
    var len = Math.sqrt(dx * dx + dy * dy), ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    var n = el(parent, "div", o.cls || "", {
      position: "absolute",
      left: o.x1 + "px",
      top: o.y1 + "px",
      width: len + "px",
      height: (o.height ?? 3) + "px",
      background: o.color,
      transform: "rotate(" + ang + "deg)",
      transformOrigin: "0% 50%"
    });
    return n;
  }

  /** Pill label (ENTRY / STOP / TARGET). */
  function pill(parent, text, o) {
    var n = el(parent, "div", o.cls || "", {
      position: "absolute",
      left: (o.left ?? 0) + "px",
      top: (o.top ?? 0) + "px",
      padding: (o.padding ?? "9px 16px"),
      background: o.bg,
      color: o.color,
      whiteSpace: "nowrap"
    });
    n.textContent = text;
    n.style.opacity = "0";
    return n;
  }

  /** Marker dot at a chart point. */
  function marker(parent, o) {
    var n = box(parent, o.cls || "", { left: o.left, top: o.top, width: o.size ?? 18, height: o.size ?? 18, fill: o.color });
    n.style.borderRadius = "50%";
    n.style.opacity = "0";
    return n;
  }

  /** Plain text label. */
  function label(parent, text, o) {
    var n = el(parent, "div", o.cls || "", {
      position: "absolute",
      left: (o.left ?? 0) + "px",
      top: (o.top ?? 0) + "px",
      color: o.color,
      whiteSpace: "nowrap"
    });
    n.textContent = text;
    n.style.opacity = "0";
    return n;
  }

  /** Number that animates from 0 (or `from`) to `to`. */
  function counter(parent, o) {
    var n = el(parent, "div", o.cls || "", {
      position: "absolute",
      left: (o.left ?? 0) + "px",
      top: (o.top ?? 0) + "px",
      color: o.color
    });
    n.textContent = (o.decimals ? (0).toFixed(o.decimals) : "0") + (o.suffix || "");
    n.style.opacity = "0";
    return n;
  }

  /* ---------- tweens (paused timeline, absolute start) ---------- */
  // `at` is in SECONDS (beat grid times); `frames` are durations.
  var sec = function (frames, fps) { return (frames || 0) / (fps || 30); };
  var atSec = function (o) { return o.at || 0; };

  function drawLine(tl, node, o) {
    var d = sec(o.frames ?? 15, o.fps ?? 30);
    tl.fromTo(node, { scaleX: 0 }, { scaleX: 1, duration: d, ease: o.ease || "power2.out" }, atSec(o));
  }

  function reveal(tl, node, o) {
    var d = sec(o.frames ?? 12, o.fps ?? 30);
    tl.fromTo(node, { opacity: 0 }, { opacity: 1, duration: d, ease: o.ease || "power2.out" }, atSec(o));
  }

  function pop(tl, node, o) {
    var f = o.fps ?? 30;
    tl.set(node, { opacity: 1, scale: 0.5 }, atSec(o));
    tl.to(node, { scale: 1, duration: sec(o.frames ?? 10, f), ease: o.ease || "back.out(2)" }, atSec(o));
  }

  function countUp(tl, node, o) {
    var f = o.fps ?? 30, state = { v: o.from ?? 0 };
    var dec = o.decimals || 0, suf = o.suffix || "";
    tl.set(node, { opacity: 1 }, atSec(o));
    tl.to(state, {
      v: o.to,
      duration: sec(o.frames ?? 20, f),
      ease: o.ease || "power2.out",
      onUpdate: function () { node.textContent = state.v.toFixed(dec) + suf; }
    }, atSec(o));
  }

  /** Flash emphasis (TP hit): scale bump, yoyo back to 1. */
  function flash(tl, node, o) {
    var f = o.fps ?? 30;
    // Explicit up-then-back (yoyo) so seeking backwards stays exact.
    var d = sec(o.frames ?? 9, f), s = o.scale ?? 1.1, at = atSec(o);
    tl.to(node, { scale: s, duration: d / 2, ease: "power2.inOut" }, at);
    tl.to(node, { scale: 1, duration: d / 2, ease: "power2.inOut" }, at + d / 2);
  }

  var api = { el: el, box: box, hline: hline, band: band, segment: segment, pill: pill, marker: marker, label: label, counter: counter, drawLine: drawLine, reveal: reveal, pop: pop, countUp: countUp, flash: flash };
  global.AVSAnn = api;
  // Explicitly on window too: a composition script may run in a context where
  // `globalThis` is not the window the overlay reads from.
  if (typeof window !== "undefined") window.AVSAnn = api;
})(typeof window !== "undefined" ? window : globalThis);
