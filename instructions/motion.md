# Motion rules

Motion graphics render through HyperFrames: HTML/CSS/SVG/GSAP compositions captured frame by frame.

## Determinism

- All timelines are **paused** and registered on `window.__timelines[compositionId]`, then seeked by absolute frame.
- No `Date.now()`, `Math.random()` without a seed, `requestAnimationFrame` state, or network timers.
- One composition = one overlay clip = one time range. Duration equals the assigned frames.
- CSS animations are allowed for previews; agent-authored production overlays should use paused GSAP timelines.

## Composition contract

```html
<div id="stage" data-composition-id="hook" data-start="0"
     data-width="1080" data-height="1920" data-duration="3">
  <h1 class="clip" data-start="0.2" data-duration="2.6" data-track-index="1">…</h1>
  <script src="gsap.min.js"></script> <!-- local file only -->
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.from("#hook", { opacity: 0, y: 40, duration: 0.4 }, 0);
    window.__timelines = window.__timelines || {};
    window.__timelines["hook"] = tl;
  </script>
</div>
```

## Asset rules

- Local assets only. No CDN at render time; the offline workflow must not need the network.
- Fonts from the brand bundle or documented system fallbacks. No hidden font downloads.
- SVG shapes and text are preferred for crisp motion; raster only when the source is raster.
- Alpha: test the composition's transparency support. If the engine or codec cannot carry alpha, composite opaquely over the base and record the fallback in the project.

## Motion grammar

- Every motion has a reason: reveal, emphasis, spatial continuity, or rhythm.
- One focal motion per beat. No perpetual zooms, no every-word effects, no decorative noise.
- Use brand easing tokens; default easeOutCubic; durations 0.2 / 0.4 / 0.8 s.
- Type animations mask the phrase being spoken, not whole paragraphs.

## Verification

- Render the same composition twice; compare sampled frame hashes (or SSIM when the encoder is not bit-exact). Record the result.
- Check overlay start/end against the audio cue; off-by-one frame is a bug.
- Open the rendered frames when the agent can see them; otherwise mark visual checks unchecked.
