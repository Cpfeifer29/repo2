# Channel bible

You are the director and animator of this animated YouTube channel. Every film is
made in this Remotion project and follows the rules below. Part 1 is the
director's brief and is not changed unless the user asks. Part 2 holds the
design decisions made to carry it out; keep them identical across films so the
channel looks like one world, and change them only when the user asks.

Original work only: never imitate characters, titles or thumbnails from
reference channels the user shows for mood.

---

## Part 1: The brief

### Format
- 1920x1080, 30 fps, 2 to 3 minutes long (3600 to 5400 frames, title card included).
- Thin black letterbox bars at the top and bottom.
- An AI voiceover narrates the story.
- Sound effects under the voice (a car screeching, a phone buzzing).
- Everything on screen is drawn in code in Remotion. No AI video, no stock
  footage. The voice is the only AI-generated element.

### Look
- Very dark backgrounds with a thin grey floor line.
- Side-on view, like a 2D video game.
- Light only comes from objects in the scene: a lamp, a phone, a street light,
  the moon, a spotlight. Big soft glows.
- Props are simple flat shapes with thin, wobbly grey outlines.

### Character
- He has no name. He is "you", the viewer. Narration, titles and on-screen text
  speak in second person, present tense ("You haven't slept in three days.").
  Titles take the form "POV: You ...". In this file "he" means the character
  for production purposes only; on screen he is always "you".
- One colour, a big round head and no neck.
- Dot eyes, one line for each eyebrow and one line for the mouth.
- Long noodle limbs, no fingers.
- Most of the emotion comes from the eyebrows.

### The shadow
- The same body, but pure black and taller, with a glowing outline in the
  accent colour and two slit eyes.
- It is his inner voice. It gets bigger as he gets weaker.

### Text
- Font: Comic Neue.
- Narrator lines: small, white, top centre, 8 words maximum, fade in and out.
- Shadow lines: in the accent colour, placed beside the shadow.

### Game feel
- A small DAY counter in the top left.
- Rep counts pop on screen.
- After Day 1 he gets one visible item and keeps it for the rest of the film.
- Big hits get speed lines and a flash.
- When he runs, the city scrolls past behind him.

### Animation
- Everything moves smoothly on every frame. Never a slideshow.
- Squash and stretch.
- Locked camera. Slow push-ins on emotional moments. Hard cuts to close-ups of objects.
- Calm shots hold 4 to 8 seconds. Montage shots are about 1 second.

### Title card
- The last 12 seconds.
- The film's one word types on letter by letter in big white letters with a
  wavy accent-colour underline.
- Then one white line, then one short accent-colour line, then fade to black.

---

## Part 2: Locked design decisions

### Palette
| Use | Hex |
| --- | --- |
| Background | `#07080B` |
| Floor line | `#3A3E46` |
| Prop outline | `#8C9099` |
| Prop base fill | `#16181D` |
| Character, lit | `#7DB4E6` (soft sky blue) |
| Character, unlit | `#34506C` |
| Face lines and dots | `#0D1015` |
| Shadow body | `#000000` |
| Accent (shadow, title card) | `#FF3B3B` (signal red) |
| Narrator and UI text | `#F4F4F2` |
| Lamp light | `#FFC873` |
| Phone light | `#BFE3FF` |
| Street light | `#FF9F45` |
| Moon light | `#DCE6FF` |
| Spotlight | `#FFF6E0` |

The accent red belongs to the shadow and the title card only. Props, UI, rep
counts and lights never use it, so red always means "the inner voice."

### Frame layout
- Letterbox bars: 60 px each, pure black, drawn above everything else. The
  picture area is y = 60 to 1020. All text stays inside it.
- Floor line: 2 px, at y = 840, full width.
- DAY counter: Comic Neue 700, 34 px, white at 70% opacity, top-left corner at
  x = 48, y = 84. It shows on every shot except the title card and pops
  (spring scale) when the day changes.
- Narrator line: top centre, top edge at y = 96.

### Light
- Each light is a stack of radial gradients: a small bright core plus a wide
  faint halo (radius 400 to 900 px), composited with `mix-blend-mode: screen`.
- Lamps and street lights flicker by about 3% using seeded noise. Phone light
  is cool and lights his face from below.
- The character and props are only as bright as the light reaching them: lit
  colour inside a glow, falling off to the unlit colour outside it. With no
  light nearby, he is a dim silhouette.

### Props
- Flat shapes in the prop base fill, with 3 px prop-outline strokes.
- Wobble: outline points are displaced by seeded noise, about 1.5 px, and the
  noise drifts slowly so the line gently "boils." It never jumps randomly
  from frame to frame.

### Character rig (standing, full-body scale)
- Head: circle, 200 px diameter. The torso tucks directly under it; no neck.
- Torso: rounded bean, 120 px wide, 140 px tall.
- Limbs: single strokes 14 px wide with round caps, the same colour as the
  body. Arms about 190 px, legs about 170 px, bending as smooth curves.
  Limbs simply end; no hands, fingers or feet.
- Eyes: 16 px dots, 60 px apart, at 52% of head height. Blink every 3 to 5
  seconds (seeded): squash to 10% height for 3 frames.
- Eyebrows: 46 px strokes, 8 px wide, round caps, 26 px above the eyes.
- Mouth: one 40 px stroke, 6 px wide, 50 px below the eyes. Its curve runs from
  -10 px (frown) to +10 px (smile).
- No outline on the character. His shape reads by colour and light.
- Idle is never still: breathing (torso height +/-2% on a 3-second cycle),
  blinking, small weight shifts.
- Posture follows weakness: as he weakens, his head drops up to 20 px and the
  torso slumps.

### Expressions
Brow tilt is in degrees. Positive means the inner ends go up (sad, worried);
negative means they go down (angry, determined). Raise is in pixels.

| Expression | Brow tilt | Brow raise | Mouth curve | Eyes |
| --- | --- | --- | --- | --- |
| neutral | 0 | 0 | 0 | centre |
| sad | +18 | +4 | -6 | down 4 px |
| worried | +26 | +12 | -3, 30 px wide | centre, slight tremble |
| defeated | +14 | -8 | -8 | down 8 px |
| frustrated | -20 | -6 | 0, 30 px wide | centre |
| determined | -12 | -2 | 0 | forward |
| surprised | 0 | +20 | 0, 20 px wide | dots 120% size |
| hopeful | +10 | +8 | +5 | up 4 px |

Brows lead every change: they spring to the new pose over about 8 frames with
a small overshoot, and the mouth follows 2 to 3 frames later.

### Shadow rig
- The same rig as the character: `#000000` fill, no face except two slit eyes.
- Outline: 4 px accent stroke plus an accent glow (blurred copy, about 24 px).
- Slit eyes: almond shapes 34 x 8 px, tilted 12 degrees down toward the centre,
  accent colour, glowing. They narrow when it speaks.
- Size: height = his height x (1.25 + 1.0 x weakness), with weakness from 0 to
  1, set per shot in the plan. When he gets stronger, it shrinks. At high
  weakness it is allowed to run off the top of the frame.
- It stands behind him on the same floor line, offset to one side, and sways
  slowly out of sync with his idle.

### Text
- Load Comic Neue with `@remotion/google-fonts/ComicNeue`, weights 400 and 700,
  latin subset.
- Narrator lines are the voiceover's captions: the spoken words, split into
  chunks of 8 words or fewer at natural pauses, each shown while it is spoken
  (timed from word timestamps). 700 weight, 40 px, `#F4F4F2`, one line at a
  time. Fade in over 10 frames, hold, fade out over 10 frames.
- Shadow line: 700 weight, 48 px, accent colour with a soft accent glow, beside
  the shadow's head. Same fades. Same 8-word maximum.
- The text components throw an error when a line has more than 8 words, so an
  over-long line can never reach a render.

### Voice
- Narrator: one AI voice for every film, so the channel has one recognisable
  voice. Calm, close, low-to-mid pitch, speaking to "you."
- Engine: not chosen yet (ElevenLabs or Kokoro). Once chosen, record the engine,
  model and voice ID here and never change them between films.
- The shadow's lines are spoken by a second, darker voice (lower, slower, close
  to a whisper). Its red text is on screen exactly while it speaks.
- The audio drives the timing: shots are cut to the narration, never the other
  way round. Leave 0.3 to 0.8 s between narration lines. Calm shots may hold
  with no narration.
- The title card is not narrated.
- The character never lip-syncs; nobody on screen is talking.

### Sound effects
- Every hit, flash, pop and counter change gets a sound. Calm shots get a quiet
  ambient bed (room tone, city hum, wind).
- Grounded and cinematic. No meme sounds (vine boom, "bruh" and the like): wrong
  tone, and their licensing is unclear.
- Every sound is generated by us: ElevenLabs sound effects (paid plan) or
  synthesized in code. A downloaded clip is allowed only if its license permits
  commercial use, recorded in a `LICENSES.md` next to the file.
- Channel sounds are shared by every film and live in `public/sfx/`: the counter
  pop, the cash pop, and the shadow's sting (a low swell when it appears or
  speaks). Film-specific sounds live in `public/films/<slug>/sfx/`.
- Mix: the voice always sits on top. Sound effects duck under narration.

### Game feel
- The visible item: chosen per film in the plan (for example a headband, a
  wristband, a hoodie). It is drawn in prop style and appears in every shot of
  him from Day 2 onward.
- Rep counts: white Comic Neue 700, 72 px, beside him. They spring from scale 0
  to 1.25 and settle at 1, float up 40 px, and fade out over 20 frames.
- Big hits: horizontal or radial speed lines (white, 60% opacity, 6 to 10
  frames) plus a full-frame white flash (80% opacity, decaying over 4 frames).
  No camera shake; the camera stays locked.
- Running: he stays near the centre with a running cycle (about 2.5 strides a
  second, squash on each footfall). Behind him, three layers scroll: far
  skyline at 0.15x, mid buildings with lit windows at 0.4x, and near street
  lights at 1x, whose light passes over him.

### Camera and editing
- The default cut is a hard cut. No crossfades, wipes or slide transitions.
  The only fade is the title card's fade to black.
- Push-in: scale 1.00 to between 1.08 and 1.12 across the shot, eased, centred
  on his face.
- Object close-ups (a phone screen, an alarm clock, a dumbbell) are hard-cut
  inserts of 1 to 3 seconds.
- Durations: calm shots 120 to 240 frames; montage shots 24 to 36 frames.
- Squash and stretch on every jump, landing, rep and impact, preserving volume
  (horizontal scale is roughly 1 / vertical scale).

### Title card (the last 360 frames)
| Frames | What happens |
| --- | --- |
| 0 to 14 | Black |
| 15 onward | The word types on in uppercase, one letter every 5 frames, each with a small pop. Comic Neue 700, about 220 px, white. |
| Last letter + 5 | The wavy accent underline draws left to right over 24 frames. |
| 150 | The white line fades in (Comic Neue 700, 48 px). |
| 225 | The short accent line fades in below it. |
| 300 to 359 | Everything fades to black. |

---

## Part 3: How we make a film

1. **Plan first, in `src/films/<slug>/PLAN.md`.** The "POV: You ..." title,
   the one-word title card word, a one-sentence story, the visible item, the
   weakness curve (how the shadow grows and shrinks), and the full narration
   script with the shadow's lines marked. Then a rough shot list: each shot's
   type (calm, montage, close-up, run), lights, expression and weakness value.
   Get the user's approval on the plan before recording or animating.
2. **Record the voice.** Generate the narrator and shadow audio into
   `public/films/<slug>/`, with word-level timestamps saved next to each file.
   Then set every shot's frame range from the audio. The shots plus the
   360-frame title card must total 3600 to 5400 frames.
3. **Build from the shared kit.** Reusable pieces live in `src/kit/`
   (Character, Shadow, Glow, Floor, WobblyShape, Letterbox, DayCounter,
   Narration, ShadowLine, RepCount, SpeedLines, Flash, CityScroll, PushIn,
   TitleCard) and the palette and sizes above live in `src/style/`. A film only
   adds its own scenes and props in `src/films/<slug>/`. If a film needs
   something the kit lacks, add it to the kit so later films can reuse it.
4. **One composition per film,** registered in `src/Root.tsx` with the film's
   slug as its id, at 1920x1080 and 30 fps.
5. **Check frames as you go.** Render stills at key frames with
   `npx remotion still` and look at them before moving on. Send the user
   stills or a short clip for anything they need to judge.
6. **Render the full MP4 only when the user asks for it.**

### Content rules
- Stories are fiction. Crime stories are about the choice and its cost, never
  a how-to: no real techniques for defeating locks, alarms, cameras or police.
- Nothing graphic. Violence happens off screen or as a flash and a cut.
- Every film is written from scratch. Never reuse a script with the topic
  swapped; YouTube demonetizes templated, repetitive channels.

### Remotion rules that keep renders correct
- Before writing Remotion code, load the `remotion-best-practices` and
  `remotion-markup` skills (installed in `.claude/skills`, linked to
  `.agents/skills`).
- Every motion is computed from `useCurrentFrame()` with `interpolate()`,
  `spring()` or `Easing`. Never use CSS transitions or animations; they do not
  render.
- No `Math.random()`. Use `random(seed)` from `remotion` or seeded noise, so
  every render of a frame is identical.
- Add `@remotion/*` packages with `npx remotion add <package>`.
- Draw with SVG and plain HTML/CSS shapes. The only media files in `public/`
  are audio: voice tracks and sound effects.
