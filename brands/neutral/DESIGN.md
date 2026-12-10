# AVS Neutral

The default brand. Deliberately quiet, video-first and semantic: it describes roles, not a fixed look, so templates can compose dark or light treatments from the same tokens.

## Color

- Background: #101014
- Surface: #1C1C22
- Foreground: #F5F5F7
- Primary: #E8E8EA
- Accent: #7DD3FC
- Muted: #8A8A93
- Success: #4ADE80
- Warning: #FBBF24
- Danger: #F87171
- Caption background: rgba(0, 0, 0, 0.55)
- Caption text: #FFFFFF
- Caption highlight: #7DD3FC

Semantic roles are preserved: a brand maps its own meaning onto `background`, `foreground`, `primary`, `accent`, `muted`, `surface`, and status colors. Templates never assume a specific hue.

## Typography

- Heading and body: Inter (not bundled; libass falls back to DejaVu Sans)
- Mono: DejaVu Sans Mono
- Weights: 400 / 500 / 700 / 900

## Motion

- Standard easing: easeOutCubic
- Enter: easeOut · Exit: easeIn
- Durations: 0.2 s quick, 0.4 s standard, 0.8 s slow
- Motion must be motivated; no perpetual zooms or every-word effects.

## Captions

White text on a translucent black plate, accent highlight, max 32 characters per line, max 20 characters per second.
