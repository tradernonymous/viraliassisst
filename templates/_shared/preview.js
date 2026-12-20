/**
 * Browser preview only. Never loaded by a renderer: a composition registers a
 * paused timeline, and this plays it on the wall clock so a human can review
 * the layout in a browser. Rendering always seeks the timeline frame by frame,
 * which is why the composition itself carries no clock.
 *
 *   <script src="../../_shared/preview.js" data-timeline="av15"></script>
 *   ...or just load it last and it picks the only registered timeline.
 */
(function () {
  "use strict";
  var self = document.currentScript;
  var key = self && self.dataset ? self.dataset.timeline : null;
  var timelines = window.__timelines || {};
  var tl = key ? timelines[key] : Object.values(timelines)[0];
  if (!tl) return;
  var t0 = Date.now(), span = 30;
  (function tick() {
    tl.time(((Date.now() - t0) / 1000) % span);
    requestAnimationFrame(tick);
  })();
})();
