# AV-01 StoryShort — Humorous Vlog Style Specification

## Overview

AV-01 is a 90-second vertical storyshort template for humorous, vlog-style storytelling. Based on a reference study of @edghazaliefendi's TikTok content (416s documentary-style farm tour), this template condenses narrative into a tight 4-act structure with heavy kinetic captions and a casual, humorous tone.

**Reference:** TikTok video 7689392619620715797
**Adaptation:** Documentary tour → condensed humorous storyshort
**Duration:** 90 seconds
**Aspect:** 9:16 vertical (1080x1920)
**Tone:** Casual, humorous, with emotional undertones

---

## Narrative Structure (4 Acts)

### Act 1: The Hook (0-15s)
**Purpose:** Grab attention, establish stakes

- **0-3s:** Black screen + dramatic text "I lost by $100..."
- **3-8s:** Quick cuts of trading screens, charts, NFP announcement
- **8-12s:** Medium shot of host reaction, "vs [opponent]"
- **12-15s:** Text card reveal "...and it cost me my car"

**Editing:**
- Fast cuts: 1-2s per shot
- High energy, quick transitions
- Text animations: Slide-in, typewriter effect
- Music: Tense, building (casual vlog style, not cinematic)

**Captions:**
- Heavy kinetic: Every word animated
- Position: Lower third
- Style: Bold, high contrast

### Act 2: The Story (15-45s)
**Purpose:** Build emotional connection, explain stakes

- **15-25s:** B-roll of the car (glamour shots), text "My first $10K trading achievement"
- **25-35s:** Flashback style, challenge footage, "The promise: loser gives their car"
- **35-45s:** Tension building, close calls, reactions

**Editing:**
- Medium pace: 3-5s per shot
- Mix of host-centered and subject shots
- Smooth transitions between locations
- Music: Emotional, reflective (still casual)

**Captions:**
- Key phrases emphasized
- Emotional beats get full-screen text moments
- Maintain readability over varied footage

### Act 3: The Loss (45-65s)
**Purpose:** Dramatic reveal, emotional peak

- **45-50s:** Results screen reveal, "$100 difference"
- **50-60s:** Host reactions (both parties)
- **60-65s:** Text emphasis "$100 = $10,000 car"

**Editing:**
- Dramatic pause before reveal
- Reaction shots: 2-3s each
- Text overlays: Oversized numbers, dramatic entrance
- Music: Brief dramatic hit, then back to casual

**Captions:**
- "$100" oversized, dramatic animation
- "$10,000 car" contrast emphasis
- Slower caption pace for emotional weight

### Act 4: The Handover (65-90s)
**Purpose:** Resolution, emotional payoff

- **65-75s:** Car wrapping modification process
- **75-85s:** Name reveal on car, emotional moment
- **85-90s:** Closing shot, "A promise is a promise"

**Editing:**
- Slower pace for emotional beats: 4-6s per shot
- Close-ups of details (wrapping, name)
- Final shot: Host with car, direct to camera
- Music: Bittersweet resolution

**Captions:**
- "A promise is a promise" — final text card
- Minimal captions in closing (let moment breathe)

---

## Visual Grammar

### Framing
- **Primary:** Host-centered, rule of thirds
- **Secondary:** Environmental context (wide shots)
- **Detail:** Close-ups of key objects (car, trading screens, wrapping)
- **Vertical composition:** 9:16, subject in upper/middle third

### Camera Movement
- **Handheld:** Documentary/vlog aesthetic
- **Following:** Camera follows host movement
- **Static:** For text cards and dramatic moments
- **Avoid:** Smooth gimbal shots (too polished for vlog style)

### Transitions
- **Primary:** Hard cuts (90% of transitions)
- **Secondary:** Quick crossfades (0.3-0.5s) for emotional beats
- **Text transitions:** Slide-in, fade-in for overlays
- **Avoid:** Fancy transitions (spins, zooms, wipes)

### Color & Grade
- **Base:** Natural, slightly desaturated
- **Emphasis:** Brand accent colors for key moments only
- **Text:** High contrast (white/black with accent outline)
- **Avoid:** Heavy LUTs or stylized grades

---

## Caption System

### Style: Heavy Kinetic
- **Animation:** Word-by-word or phrase-by-phrase reveal
- **Entrance:** Slide up + fade (0.2-0.3s)
- **Exit:** Fade out (0.2s)
- **Duration:** 0.3-0.5s per word minimum
- **Position:** Lower 20% of frame, avoiding face

### Typography
- **Font:** Bold sans-serif (from brand system)
- **Size:** Large enough for mobile readability
- **Color:** White with black outline (or brand accent for emphasis)
- **Emphasis:** Oversized for key numbers ($100, $10,000)

### Timing
- **CPS (characters per second):** Max 22
- **Min duration:** 0.3s per caption
- **Key text hold:** 2s for important numbers/phrases
- **Sync:** Match caption to speech rhythm

---

## Audio Strategy

### Music
- **Style:** Casual vlog background music
- **Level:** -18dB (low, not overpowering dialogue)
- **Tone:** Matches act mood (tense → emotional → dramatic → bittersweet)
- **Avoid:** Cinematic orchestral, overly dramatic

### Sound Design
- **Trading sounds:** Keyboard clicks, notifications (Act 1)
- **Car sounds:** Engine, ambient (Act 2, 4)
- **Transitions:** Subtle whooshes (optional)
- **Emphasis:** Impact hits for key reveals

### Dialogue
- **Priority:** -6dB (always above music)
- **Style:** Natural, conversational
- **Processing:** Light compression, noise reduction
- **Preserve:** Ambient sound for authenticity

---

## Motion Graphics

### Text Overlays
- **Key numbers:** Oversized, animated entrance
- **Act titles:** Minimal, only if needed
- **Emphasis:** Brand accent color
- **Duration:** 2s hold for important text

### Animations
- **Text:** Slide-in, typewriter, scale-up
- **Graphics:** Minimal, functional only
- **Avoid:** Decorative animations without meaning

---

## Technical Specifications

### Output
- **Resolution:** 1080x1920 (9:16)
- **Frame Rate:** 30fps
- **Codec:** H.264
- **Audio:** AAC, 48kHz
- **Loudness:** -16 LUFS target, -1.5 dBTP true peak

### Rendering
- **Engine:** FFmpeg primary
- **Overlays:** HyperFrames for text/animations
- **Captions:** ASS subtitle burn-in
- **Grade:** FFmpeg color filters

---

## Brand Integration

### Authorized Fields
- **Grade:** Brand LUT applied to footage (if approved)
- **Assets:** Brand logos, approved graphics only
- **Outro:** Brand bookend (if approved)

### Constraints
- Brand colors only for emphasis moments
- Typography must remain readable
- No brand intro without explicit request
- Reference typography protected (if reference mode)

---

## Quality Checks

### Hard Checks
- [ ] Duration within 85-95s range
- [ ] All 4 acts present with correct timing
- [ ] Captions do not occlude face
- [ ] Key numbers ($100, $10,000) emphasized
- [ ] Music level below dialogue
- [ ] Output decodes fully, no frozen frames
- [ ] Loudness within -16 ±1 LUFS

### Subjective Checks
- [ ] Humorous tone maintained
- [ ] Emotional beats land
- [ ] Pacing feels right (fast opening, slower closing)
- [ ] Captions readable and well-timed
- [ ] Brand integration feels natural

---

## Reference Notes

**Original Reference:**
- Creator: @edghazaliefendi
- Duration: 416.867s
- Resolution: 720x1280
- Style: Documentary farm tour
- Language: Malay
- Scenes: 118 detected (avg 3.5s)
- Text overlays: None in original

**Template Adaptation:**
- Condensed 416s → 90s
- Added 4-act narrative structure
- Added heavy kinetic captions
- Shifted tone to humorous
- Maintained vlog aesthetic
- Vertical 9:16 format
