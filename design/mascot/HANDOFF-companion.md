# Handoff: Pebble companion (props, transitions, scroll awareness)

This is phase 2. Phase 1 built Pebble itself: a procedural Three.js model with a pixel/palette/dither pass in `mascot-lab/` (read `mascot-lab/README.md` and the renderer in `mascot-lab/src/`). Now make Pebble a section-aware companion.

**Read first:**
- `design/mascot/companion-plan.md`, the spec: placement, responsive behaviour, section detection, the transition timeline, and the **Selection** table.
- `CLAUDE.md` and `design/design.md`.
- The 7 selected reference images listed in the Selection table, under `design/mascot/sections/`.

## Hard boundaries

These are non-negotiable.
- **Work only inside `mascot-lab/`** (plus screenshots and contact sheets in `design/mascot/build/`).
- **Never touch the website:**
  - no edits under `src/`, `public/`, `angular.json`, `package.json` or `package-lock.json`
  - no requests to `localhost:4200`
  - don't start, stop or restart the dev server on port 4200
- Other people are editing this repo live. Edit pre-existing files **surgically** (exact-string edits). Never rewrite a whole file you didn't create in this run. Never use `git checkout`, `git restore` or `git stash`.
- Don't commit, push, publish, or use FLORA or any image/3D generation.
- Serve the lab on **port 4300** (`setsid nohup node mascot-lab/serve.mjs > mascot-lab/.serve.log 2>&1 < /dev/null &`). If it's already up, leave it running.

## What to build

1. **Props:** 7 small low-poly procedural meshes, one per selected state, in the same palette, pixel pass and dither as Pebble. Add colours only where unavoidable, and then sparingly: the red/white for the Swiss flag, and a muted warm tone for the book and the bonsai trunk. Document each one you add.

   | Section | Prop |
   | --- | --- |
   | hello | no prop; the leaf waves (a leaf-wave pose and clip) |
   | about | tiny Swiss flag on a stick, held by the leaf |
   | projects | tiny open laptop. The screen is a soft green but **dim**: the face must stay readable, which was the flaw in the reference image. Leaf typing motion. |
   | skills | three floating glyph cubes showing `{ }`, `>_`, `#`, juggled in an arc above the leaf |
   | oss | small square sign with a git branch-and-merge symbol, held up by the leaf |
   | learning | round glasses on the face, plus an open book floating in front with slowly turning pages |
   | footer | floating watering can pouring pixel droplets to the left. Optionally a small bonsai prop in the lab demo only. |

   - Props attach to a **leaf-hand anchor** or a **float anchor** beside the body. **Pebble has no arms.**
   - The eyes and other pixel-overlay details always survive, as in phase 1.

2. **State model:** each state is `{ prop, eyes, leafPose, idleClip }`, and every section has its own idle loop on top of the shared base idle (bob, blink, eyes following the pointer).

3. **Transition timeline,** as specified in the plan:
   1. Put the old prop away (0.25 s).
   2. Spin 360° on Y with a small hop (0.45 s), swapping the prop at 180° when the back faces the camera.
   3. Pull the new prop out with an overshoot (0.35 s).
   4. Settle into the new idle loop.

   If the target changes mid-transition, finish the spin and go straight to the newest target. Never queue more than one change.

4. **Companion controller (framework-free):** `PebbleCompanion` takes a list of `{ element, state }` sections and does the following:
   - an `IntersectionObserver` with an activation line about 40% down the viewport
   - a 250 ms debounce
   - the **hello → about rule**: hello on load, then about after about 2.5 s or on the first scroll inside the intro; a short wave when the visitor returns to the top
   - responsive modes: full ≥ 1360 px, scaled 1180–1360 px, below 1180 px a docked bottom-right 64 px sprite (no 3D transitions; tap to hide)
   - reduced motion: static sprites only
   - pause when the tab is hidden

   Keep it framework-free so it can be ported into the Angular app later. Include a short wrapper sketch in the README, as phase 1 did.

5. **Lab demo page** at `http://localhost:4300/?view=companion`: a **mock** of the real page layout, made of plain placeholder blocks sized like the real sections (an 800 px centred column with intro, projects, skills, open source, learning and footer). Pebble lives in the right margin and reacts while scrolling. Also add a debug overlay or query param that forces a state, and a way to trigger each transition deterministically for screenshots, e.g. `?view=companion&state=skills&from=projects&t=0.3`.

6. **Sprites:** export each section state at 64, 48 and 24 px into `mascot-lab/output/sections/`, for the docked mobile mode.

## Verify by looking

- Extend `mascot-lab/scripts/shoot-pebble.mjs`, or add a script, to capture the following:
  - each section state at hero size, at `px` 5 and at `px` 12
  - a filmstrip of one full transition (projects → skills) with about 8 frames
  - the companion demo at 1440, 1280 and 390 px wide
- Put it all in **one contact sheet per round**, placed next to the 7 selected reference images, at `design/mascot/build/companion-contact-rNN.png`.
- Keep the rounds tight: change one thing per round, and stop when the checks pass.

## Acceptance

- [ ] All 7 states read clearly and match their reference images: the prop is recognisable at `px` 5 and still reads at `px` 12; the eyes are always visible; only palette colours appear, plus the documented extras.
- [ ] Transitions follow the timeline, with no popping. Rapid section changes don't stack.
- [ ] The companion demo reacts correctly while scrolling, including the hello → about rule.
- [ ] Responsive modes and reduced motion work, and rendering pauses when hidden.
- [ ] Lab `tsc` is clean and the lab `vitest` passes, with new tests for the controller logic (activation, debounce, hello → about, transition coalescing).
- [ ] The final report lists:
  - the files created or changed (all inside `mascot-lab/`)
  - the contact sheet path
  - the demo URL
  - a frame-time estimate
  - anything that still looks off
