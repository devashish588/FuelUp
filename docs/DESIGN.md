# FuelUp design

**Idea:** a fuel pump, not a gym. The day's calories are a tank of juice; numbers
are the mechanical counter on a pump face. Colour comes from pomegranate: deep wine,
glowing coral liquid, cool blush white. It reads as food and as muscle.

**Colour roles** (`src/app/globals.css`, light and dark)

| Token | Use |
|---|---|
| `ground`, `panel`, `sunk` | page, raised surface, inset surface |
| `ink`, `ink-2` | text, secondary text (both pass 4.5:1) |
| `brand` | brand surface: hero, selected states |
| `hi` | the one action colour, and the liquid. Never text on a light surface |
| `flare` | over target, destructive |
| `protein`, `carbs`, `fat` | the three grades. Always shown with a label |

**Type:** Archivo variable. Wide and heavy for titles, condensed for counters,
normal for reading. Nothing below 12px. Sentence case, no letter-spaced capitals.

**Structure:** lists are ledgers with hairlines, not stacks of cards. A panel is
used only where something is a physical object (the pump face, a workout card).

**Motion** explains a change; it never decorates.

| Moment | Motion |
|---|---|
| A number changes | `Counter` rolls, carrying like a real odometer |
| Food is logged | `Tank` level rises; the juice splashes, fizzes, settles and rests. Scrolling tips it |
| Portion | hold the pour button and the amount runs up |
| Set done | the row stamps, the rest bar drains |
| Weight changes | plates slide on and the bar whips |
| A record is set | one burst of juice |
| A screen opens | its title opens letter by letter; sections settle in on scroll |
| First visit | the landing page is driven by scroll: it pours, loads the bar and turns the body |
| Muscles | the body turns with inertia and trained muscles light up |

Loops stop when settled or off screen. With reduced motion on, every value jumps
straight to its final state.

**Liquid:** `liquid-gl.ts` is a hand-written shader (no library). Spring physics runs on the
CPU; the shader adds depth, the top surface, folds of light and bubbles. It lowers its
resolution if a phone can't keep up, and falls back to flat colour without WebGL.

**3D body:** `public/models/body.bin.gz`, built by `scripts/body` from BodyParts3D,
© The Database Center for Life Science, CC BY 4.0. Credit is shown in Settings.
