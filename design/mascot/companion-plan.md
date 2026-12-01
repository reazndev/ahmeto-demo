# Pebble companion: plan

Pebble stays in the right-hand margin next to the content column and reacts to whichever section the visitor is reading. **Nothing inside the main content column changes.**

Ideas sheet: `design/mascot/sections-sheet.png`. Source images: `design/mascot/sections/`.

## Sections

| Section | On the new page? | Source |
| --- | --- | --- |
| Hello (`Hi, I'm Ahmet`) | yes, `.intro` | |
| About (the two paragraphs) | yes, same `.intro` section | |
| Projects | yes, `.projects` | |
| What I work with | yes, `.skills` | old: skills |
| Open source (5 merged PRs) | **not yet** | old site |
| Learning (Boot.dev: 6 courses, 3 projects) | **not yet** | old site |
| Footer / contact (links, bonsai) | yes, `footer` | |

The old site also has a GitHub activity widget and a feedback form. Both could get a Pebble reaction later.

## Placement and responsive behaviour

The content column is 800 px wide and centred, so the space to its right shrinks as the window narrows.

| Window width | Space to the right | Pebble |
| --- | --- | --- |
| ≥ 1420 | ≥ 310 px | Full companion: 288 px stage, centred in the margin and drifting a little towards the active section (0.35 of the way; the footer follows the bonsai at 0.9), live 3D, ground shadow |
| 1240 – 1420 | 220 – 310 px | Same, 200 px stage |
| < 1240 (tablet, phone) | none | Docked bottom-right as a small 64 px sprite that peeks up from the bottom edge. It swaps sprites per section, with no 3D and no prop transitions. Tap it to hide. |

- It's a `position: fixed` element outside `.page`, so it never shifts the layout.
- It ignores pointer events except its own hit area.
- With `prefers-reduced-motion`: a static sprite per section, no spinning.
- Below 1240 px it never sits on top of text. It goes in the corner, under any cookie bar or toast.

## Knowing where the visitor is

- An `IntersectionObserver` watches the sections. The **active section is the one crossing a line about 40% down the viewport** (`rootMargin: '-40% 0px -59% 0px'`).
- **Hello vs About,** which share one section: show *hello* on first load. After about 2.5 s, or once the visitor starts scrolling within the intro, switch to *about*. Scrolling back to the very top doesn't replay *hello*. Instead Pebble waves again, briefly.
- **Debounce:** the active section has to stay put for 250 ms before Pebble reacts. Fast scrolls jump straight to the latest section; Pebble doesn't play through every section it passed.

## States and transitions

- **One idle loop per section**, plus a shared base idle: bob, blink, and eyes following the cursor.
- **Section change, about 1.1 s in total:**
  1. **Put away (0.25 s):** the current prop shrinks behind the body, or drops.
  2. **Spin (0.45 s):** Pebble spins 360° on the vertical axis with a little hop. At 180°, when its back faces the viewer, the prop is swapped invisibly.
  3. **Pull out (0.35 s):** the new prop pops out from behind the body with an overshoot, scaling from 0 to 1.1 to 1, and the leaf "grabs" it.
  4. **Settle:** the section's idle loop starts.
- If the section changes mid-transition, finish the current spin, then go straight to the newest target. Never queue more than one change.
- The spin runs at full speed in 3D, and the pixel pass makes it look stepped and retro by itself.
- **Implementation:** props are small separate low-poly meshes parented to a "leaf hand" anchor or a float anchor beside the body. A state is `{ prop, eyes, leafPose, idleClip }`, and a transition is a fixed timeline. Everything is still built procedurally in `mascot-lab/` (see `HANDOFF-3d-agent.md`).
- **Pebble has no arms.** It holds things with its leaf, or things float next to it. All the generated ideas follow this rule.

## Three ideas per section

| Section | a | b | c |
| --- | --- | --- | --- |
| Hello | waves its leaf | pops up with a "hi!" bubble | happy hop + sparkles |
| About | tiny Swiss flag 🇨🇭 (Aargau) | student backpack + pencil (IMS) | cosy with a coffee mug |
| Projects | typing on a glowing laptop | patting a mini server rack (homelab) | hard hat + wrench, stacking blocks |
| Skills | juggling code cubes `{ }` `>_` `#` | tool belt + hammer | lifting a dumbbell (training) |
| Open source | holding a git merge sign | handing over a gift box (contribution) | leaf high-five with a pebble friend |
| Learning | graduation cap + diploma (certs) | reading with round glasses | watering its own leaf, new sprout |
| Footer / contact | holding an envelope ("write me") | watering the footer bonsai | falls asleep, zzz |

### Selection (decided)

| Section | Pick | Image |
| --- | --- | --- |
| Hello | a: waves its leaf | `sections/hello-a-wave.jpg` |
| About | a: tiny Swiss flag | `sections/about-a-swiss-flag.jpg` |
| Projects | a: typing on a laptop (dim the glow so the face stays readable) | `sections/projects-a-laptop.jpg` |
| Skills | a: juggling code cubes `{ }` `>_` `#` | `sections/skills-a-juggling.jpg` |
| Open source | a: git merge sign | `sections/oss-a-merge-sign.jpg` |
| Learning | b: reading with round glasses | `sections/learning-b-reading.jpg` |
| Footer | b: watering the bonsai | `sections/footer-b-bonsai.jpg` |

**Footer note:** on the real page the bonsai lives in the footer content and Pebble sits in the margin. Pebble therefore only needs a floating watering can that pours toward the left, towards the page. The lab demo may show a small bonsai prop next to it, so the action reads in isolation.

Notes from the first images:
- **Projects a:** the screen glow washes out the face; dim it in 3D.
- **Hello a:** the wave is barely visible as a still, but fine once animated.
- **Footer b:** ties in nicely with the footer's existing bonsai and its regrow button. Pebble could water it whenever the visitor clicks regrow.
