/**
 * Minimal deterministic seek helper - the subset of the timeline API that
 * AVS overlays use, implemented with no third-party dependency (the popular
 * animation library is under its own standard licence, so nothing
 * third-party ships in-tree).
 *
 *   var tl = AVSTl.create();
 *   tl.to("#scene", { rotationX: 14, duration: 1.2, ease: "power2.out" }, 28.0);
 *   tl.set("#title", { opacity: 0 }, 0.6);
 *   window.__timelines["av15"] = tl;   // HyperFrames seeks tl.time(frame/fps)
 *
 * Semantics match that API on purpose: absolute start times, `duration` in
 * seconds, the common eases, and `fromTo`. Every tween is a pure function of
 * time, so seeking backwards is exact - a property an authoring-only,
 * wall-clock animation cannot guarantee.
 */
(function (global) {
  "use strict";

  var EASES = {
    linear: function (t) { return t; },
    none: function (t) { return t; },
    power1: function (t) { return t * t; },
    "power1.in": function (t) { return t * t; },
    "power1.out": function (t) { return 1 - (1 - t) * (1 - t); },
    "power1.inOut": function (t) { return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); },
    power2: function (t) { return 1 - Math.pow(1 - t, 3); },
    "power2.in": function (t) { return t * t * t; },
    "power2.out": function (t) { return 1 - Math.pow(1 - t, 3); },
    "power2.inOut": function (t) { return t < 0.5 ? 4 * t * t * t : 1 - 4 * Math.pow(1 - t, 3); },
    power3: function (t) { return 1 - Math.pow(1 - t, 4); },
    "power3.out": function (t) { return 1 - Math.pow(1 - t, 4); },
    "power3.in": function (t) { return t * t * t * t; },
    "back.out(2)": function (t) { var c = 2, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    back: function (t) { var c = 1.7, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  };

  function ease(name) {
    if (typeof name === "function") return name;
    return EASES[name] || EASES.linear;
  }

  /** Resolve a target spec (selector, element, array) to elements. */
  function targets(t) {
    if (!t) return [];
    if (Array.isArray(t)) return t.flatMap(targets);
    if (typeof t === "string") return Array.from(document.querySelectorAll(t));
    // A plain object (a tween's own state, e.g. {v:0}) is a data target: it is
    // mutated through callbacks, never styled.
    return [t.nodeType ? t : { __data: t }];
  }

  function applyProp(el, key, value, state) {
    if (el.__data) {
      // Data tween: write the value back onto the object and let onUpdate read it.
      state.obj = state.obj || el.__data;
      state.obj[key] = value;
      return;
    }
    // Transform props compose; everything else is a plain style write.
    var T = ["x", "y", "scale", "scaleX", "scaleY", "rotation", "rotationX", "rotationY"];
    if (T.indexOf(key) >= 0) {
      state.transform = state.transform || {};
      state.transform[key] = value;
      var tr = state.transform;
      el.style.transform =
        "translate(" + (tr.x || 0) + "px," + (tr.y || 0) + "px)" +
        " scale(" + (tr.scale == null ? 1 : tr.scale) + ")" +
        " scaleX(" + (tr.scaleX == null ? 1 : tr.scaleX) + ")" +
        " scaleY(" + (tr.scaleY == null ? 1 : tr.scaleY) + ")" +
        " rotate(" + (tr.rotation || 0) + "deg)" +
        " rotateX(" + (tr.rotationX || 0) + "deg)" +
        " rotateY(" + (tr.rotationY || 0) + "deg)";
      return;
    }
    if (key === "opacity") el.style.opacity = value;
    else if (key === "clipPath") el.style.clipPath = value;
    else if (key === "strokeDashoffset") el.style.strokeDashoffset = value;
    else if (key === "strokeDasharray") el.style.strokeDasharray = value;
    else el.style[key] = value;
  }

  function startValue(el, key, state) {
    if (el.__data) return state.obj ? state.obj[key] : el.__data[key];
    if (key === "opacity") return Number(el.style.opacity === "" ? 1 : el.style.opacity);
    if (key === "x" || key === "y" || key === "rotation" || key === "rotationX" || key === "rotationY" || key === "scaleX" || key === "scaleY") {
      // Elements may declare their start inline (e.g. `transform: scaleX(0)`).
      var inline = el.style.transform && el.style.transform.match(new RegExp(key + "\\((-?[\\d.]+)\\)"));
      var fromState = state.transform && state.transform[key];
      if (fromState != null) return fromState;
      if (inline) return Number(inline[1]);
      return key === "scaleX" || key === "scaleY" ? 1 : 0;
    }
    if (key === "scale") return (state.transform && state.transform.scale) || 1;
    if (key === "clipPath") return el.style.clipPath || "inset(0 0 0 0)";
    return undefined; // non-numeric props interpolate only from an explicit `from`
  }

  function interpolate(a, b, p) {
    if (typeof a === "number" && typeof b === "number") return a + (b - a) * p;
    // inset(...) with equal structure: interpolate the numeric parts.
    if (typeof a === "string" && typeof b === "string") {
      var na = a.match(/-?[\d.]+/g), nb = b.match(/-?[\d.]+/g);
      if (na && nb && na.length === nb.length) {
        var i = 0;
        return a.replace(/-?[\d.]+/g, function () { var v = Number(na[i]) + (Number(nb[i]) - Number(na[i])) * p; i++; return String(v); });
      }
    }
    return p < 1 ? a : b;
  }

  function Timeline(opts) {
    this.paused = !opts || opts.paused !== false;
    this._tweens = [];
    this._t = 0;
  }
  Timeline.prototype._add = function (kind, target, props, at) {
    var els = targets(target).map(function (el) { return { el: el, state: {} }; });
    var tween = { kind: kind, els: els, props: props, at: at || 0, duration: props && props.duration != null ? props.duration : 0 };
    this._tweens.push(tween);
    return this;
  };
  Timeline.prototype.to = function (target, props, at) { return this._add("to", target, props, at); };
  Timeline.prototype.fromTo = function (target, from, to, at) { return this._add("fromTo", target, Object.assign({}, to, { __from: from }), at); };
  Timeline.prototype.set = function (target, props, at) { return this._add("set", target, props, at); };
  Timeline.prototype.time = function (t) {
    if (t !== undefined) { this._t = t; this._render(); return this; }
    return this._t;
  };
  // Renderer hooks. HyperFrames drives a registered timeline through
  // totalTime()/totalDuration() when they exist, and .seek() otherwise; expose
  // all three so a renderer can seek without knowing the implementation.
  Timeline.prototype.totalTime = function (t) {
    if (t !== undefined) { this._t = t; this._render(); }
    return this._t;
  };
  Timeline.prototype.seek = function (t) { this._t = t; this._render(); return this; };
  Timeline.prototype.totalDuration = function () {
    var end = 0;
    for (var i = 0; i < this._tweens.length; i++) end = Math.max(end, this._tweens[i].at + this._tweens[i].duration);
    return end;
  };
  Timeline.prototype.duration = Timeline.prototype.totalDuration;
  Timeline.prototype.progress = function () { return this._t / Math.max(1e-6, this.totalDuration()); };
  Timeline.prototype._render = function () {
    var now = this._t;
    for (var i = 0; i < this._tweens.length; i++) {
      var tw = this._tweens[i];
      if (now < tw.at) continue;
      var p = tw.duration ? Math.min(1, (now - tw.at) / tw.duration) : 1;
      var e = ease(tw.props.ease)(p);
      for (var k = 0; k < tw.els.length; k++) {
        var s = tw.els[k], el = s.el;
        var from = tw.kind === "fromTo" ? tw.props.__from : {};
        for (var key in tw.props) {
          if (key === "duration" || key === "ease" || key === "__from") continue;
          if (key === "onUpdate") continue;
          var toV = tw.props[key];
          var fromV = tw.kind === "fromTo" && from[key] != null ? from[key] : startValue(el, key, s);
          // Data tweens must snapshot their start value, or the first render
          // would read the live (already target) value and jump.
          if (el.__data) {
            s.dataStart = s.dataStart || {};
            if (s.dataStart[key] === undefined) s.dataStart[key] = fromV;
            fromV = s.dataStart[key];
          }
          if (tw.kind === "set" || p >= 1) { applyProp(el, key, toV, s); continue; }
          applyProp(el, key, fromV === undefined ? toV : interpolate(fromV, toV, e), s);
        }
        // onUpdate runs on every render so data tweens can paint.
        if (tw.props.onUpdate) tw.props.onUpdate.call(el.__data || {}, now);
      }
    }
  };

  global.AVSTl = { create: function (o) { return new Timeline(o); }, EASES: EASES };
})(typeof window !== "undefined" ? window : globalThis);
