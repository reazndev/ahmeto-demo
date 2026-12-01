# Pebble lab

Pebble, the site mascot, as a self-contained workbench: a 3D river stone rendered live with
three.js and turned into pixel art by a palette and dither pass. Nothing in here imports from the
Angular app in `src/`, and nothing in `src/` imports from here. The brief is
`design/mascot/HANDOFF-3d-agent.md`.

## Run it

```sh
node mascot-lab/serve.mjs          # http://localhost:4300
# detached:
setsid nohup node mascot-lab/serve.mjs > mascot-lab/.serve.log 2>&1 < /dev/null &
```

The server bundles `src/lab.ts` with esbuild on every request, so a reload always shows the
current code. It uses `three`, `esbuild` and `playwright` from the root `node_modules`.

| URL | Shows |
| --- | --- |
| `/` | Every state as a live view, the view cropped at an edge (peeking), a film strip |
| `/?view=hero` | Pebble next to the `<Ahmet/>` wordmark, as in storyboard 01 panel 02 |
| `/?px=8`, `/?px=10` | The coarser densities |
| `/?live=1` | Lets the lab views animate instead of standing on a still |
| `/?view=hero&state=happy&t=0.4` | Debug hook: that state frozen at 0.4 s, for reproducible screenshots |
| `/?view=companion` | The companion on a mock of the page: Pebble follows the scroll (see [Companion](#companion)) |
| `/?view=sections` | Every companion state as a still, and one transition as a film strip |

## Scripts

```sh
node mascot-lab/scripts/pebble-sprites.mjs        # sprites, posters and favicons → mascot-lab/output/
node mascot-lab/scripts/shoot-pebble.mjs final    # contact sheet → design/mascot/build/contact-final.png
node mascot-lab/scripts/companion-sprites.mjs     # companion sprites and posters → mascot-lab/output/sections/
node mascot-lab/scripts/shoot-companion.mjs r01   # contact sheet → design/mascot/build/companion-contact-r01.png
npx tsc -p mascot-lab/tsconfig.json               # type-check
npx vitest run --root mascot-lab                  # unit tests (poses, transitions, section tracking, pixel overlays)
```

Both scripts drive the lab page in headless Chromium on software WebGL (SwiftShader), so they
need the lab server running. `shoot-pebble.mjs` also checks the rendered pixels: only palette
colours, binary alpha, eyes present in every image, density, reduced motion, pause off screen.

`output/` holds `{state}-64.png`, `{state}-48.png`, `{state}-24.png`, `{state}-hero.png` (the
poster shown before WebGL is up and when it is missing) and `favicon-32.png`, `favicon-16.png`.
The 16px favicon is drawn by hand, and the 32px one is patched, in `FAVICON_FIXES` at the top of
`pebble-sprites.mjs`.

## Files

| File | What it is |
| --- | --- |
| `src/pebble-pose.ts` | Palette, frame sizes, and the pose timeline of the five states. Pure, no DOM, no three. |
| `src/pebble-overlay.ts` | The hand-pixelled parts: eyes, sparkles, zzz, cursor. Pure. |
| `src/pebble-geometry.ts` | The body (a lathed profile traced from the reference, with lumps) and the leaf. |
| `src/pebble-shaders.ts` | GLSL: airbrush shading into a small target, then palette + 4×4 Bayer dither. |
| `src/pebble-renderer.ts` | The three.js scene and the two passes. The only module that imports three. |
| `src/pebble-view.ts` | The live view: sizing in whole device pixels, states, pointer, reduced motion, pause off screen, lazy three, sprite fallback. Plain DOM. |
| `src/pebble.css` | Styles for the view, including the loading dots. |
| `src/companion-pose.ts` | The seven section states, the four extra colours, the transition timeline. Pure. |
| `src/companion-overlay.ts` | The hand-pixelled details of the props: cross, glyphs, merge symbol, droplets, glasses. Pure. |
| `src/companion-shaders.ts`, `src/companion-props.ts` | The props: GLSL and low-poly meshes. Reached through the renderer only. |
| `src/companion-tracker.ts` | Which section is active: activation line, debounce, hello → about, modes. Pure. |
| `src/companion-view.ts` | The companion's live 3D stage. Plain DOM. |
| `src/pebble-companion.ts` | `PebbleCompanion`, the controller that ties it to a page. Plain DOM. |
| `src/companion.css` | Styles for the companion: placement, the docked sprite. |
| `src/lab.ts`, `src/companion-lab.ts`, `index.html`, `lab.css`, `companion-lab.css` | The lab pages only. Not needed on the site. |

## Using it

```ts
import { PebbleView } from './pebble-view';

const pebble = new PebbleView(hostElement, { state: 'idle', pixelSize: 5, interactive: true });
pebble.set({ state: 'happy' }); // eases over from the last pose
pebble.destroy();
```

- `state`: `idle` (the logo), `loading`, `happy`, `sleeping`, `thinking`. Peeking is not a state:
  put the view in a container with `overflow: hidden`.
- `pixelSize`: 5 is the default density (the body is 100 art-pixels tall). 8 and 10 are the
  chunkier variants. It can only go coarser.
- `frame`: seconds into the state to freeze at, or `null` to animate.
- `sprites`: folder of the static sprites, default `output`.

The host is square; give it a width (320px shows the default density at 2 screen pixels per
art-pixel). The canvas snaps to a whole number of device pixels per art-pixel.

## Companion

Phase 2 (`design/mascot/HANDOFF-companion.md`, spec in `design/mascot/companion-plan.md`): Pebble
sits in the margin to the right of the content column and changes its prop to match the section
the visitor is reading.

```ts
import { PebbleCompanion } from './pebble-companion';

const companion = new PebbleCompanion(hostElement, {
  sections: [
    { element: intro, state: 'hello', then: 'about' }, // greets, then settles into about
    { element: projects, state: 'projects' },
    { element: skills, state: 'skills' },
    { element: footer, state: 'footer' },
  ],
});
companion.destroy();
```

The host is an empty element outside the content column; `companion.css` fixes it to the viewport
and makes it ignore the pointer.

### States

A state is `{ prop, eyes, leafPose, idleClip }` (`SECTIONS` in `companion-pose.ts`). Each has its
own idle loop on top of the shared base idle: the bob, the blink and the head that follows the
pointer. Pebble has no arms: a prop is held by the leaf or floats beside the body.

| State | Prop | Loop |
| --- | --- | --- |
| `hello` | none | the leaf waves, with a few motion marks |
| `about` | Swiss flag on a stick, in the leaf | the leaf sways it, the cloth ripples |
| `projects` | open laptop, floating; dim green screen with lines of code | the leaf types in bursts |
| `skills` | three cubes `{ }`, `>_`, `#` | they go over an arc; the leaf flicks each one back up |
| `oss` | white sign with git's branch-and-merge symbol, hanging from the leaf | it swings a little |
| `learning` | round glasses, an open book floating in front | the eyes run along the lines, a page turns every 4.4 s |
| `footer` | watering can, floating, pouring to the left | droplets fall; the lab demo adds a bonsai under them |

**Extra colours.** The props use Pebble's ten colours wherever they can. Four were added
(`COMPANION_PALETTE`, indices 10 to 13), and `shoot-companion.mjs` checks that no state uses one
it is not listed for:

| Colour | Value | Used for |
| --- | --- | --- |
| red | `#cf4a43` | the cloth of the Swiss flag |
| white | `#eff0f2` (the site's `--ink`) | the cross on the flag, the board of the merge sign |
| paper | `#d8c9a4` | the pages of the book |
| bark | `#8b6b52` | the cover and the text of the book, the trunk of the lab's bonsai |

### Transition

A section change takes 1.05 s (`transitionPose`, `CompanionTimeline`):

1. **Put away, 0.25 s:** the prop shrinks behind the body; the body crouches.
2. **Spin, 0.45 s:** once around the vertical axis with a small hop. At 180°, with the back to
   the viewer, the prop, the eyes and the glasses are swapped.
3. **Pull out, 0.35 s:** the new prop comes out from behind, from 0 to 1.1 to 1.
4. The idle loop of the new state, which started with the pull-out.

Changes never queue. Until the spin is over a running transition is redirected to the newest
target. During the pull-out the newest target is remembered (one, not a list) and played next.

### Following the page

- The active section is the one crossing a line 40% down the viewport (an `IntersectionObserver`
  with `rootMargin: '-40% 0px -59% 0px'`), once it has stayed there for 250 ms. A fast scroll
  only reports where it ended. At the very bottom of the page the last section counts as active,
  because a short footer never reaches the line.
- `hello` shows on load. After 2.5 s, or on the first scroll inside the intro, it changes to the
  section's `then` state for good. Back at the very top Pebble waves instead of replaying it.
- Window 1420px or wider: live 3D, 288px, 144 art-pixels. 1240 to 1420px: 200px, 100
  art-pixels. Narrower: a 64px sprite docked bottom-right, no 3D and no three.js; tap it to send
  it down, tap the leaf that is left to bring it back.
- `prefers-reduced-motion`: one static image per section, swapped without a spin.
- Rendering stops while the tab is hidden.

### Lab pages and debug hooks

| URL | Shows |
| --- | --- |
| `/?view=companion` | The mock page: an 800px column of placeholder sections. A panel pins states. |
| `/?view=companion&state=skills` | Pinned to one state |
| `/?view=companion&state=skills&t=0.6` | That state frozen 0.6 s into its idle loop |
| `/?view=companion&state=skills&from=projects&t=0.3` | The transition projects → skills, frozen at 0.3 s |
| `/?view=companion&debug=0`, `&bonsai=0` | Without the panel; without the bonsai |

`output/sections/` holds `{state}-64.png`, `{state}-48.png`, `{state}-24.png` (the 64px one is
the docked mode), `{state}-full.png` and `{state}-scaled.png` (the posters shown until WebGL is
up, and all there is with reduced motion).

### Porting the companion

A sketch, not compiled against the app:

```ts
@Component({ selector: 'app-pebble-companion', template: '' })
export class PebbleCompanionHost {
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let companion: PebbleCompanion | undefined;
    afterNextRender(() => {
      const section = (selector: string) => document.querySelector(selector)!;
      companion = new PebbleCompanion(host, {
        sprites: 'pebble/sections',
        sections: [
          { element: section('.intro'), state: 'hello', then: 'about' },
          { element: section('.projects'), state: 'projects' },
          { element: section('.skills'), state: 'skills' },
          { element: section('footer'), state: 'footer' },
        ],
      });
    });
    inject(DestroyRef).onDestroy(() => companion?.destroy());
  }
}
```

- Put `<app-pebble-companion />` next to `.page`, not inside it, so it never shifts the layout.
- Load `companion.css` globally: the children are created by `PebbleCompanion`. It reads
  `--page-width` for the width of the column.
- Copy `output/sections/*.png` to `public/pebble/sections/`.
- Open source and Learning are not on the new page yet. Add `{ state: 'oss' }` and
  `{ state: 'learning' }` entries when their sections exist.
- The sections are looked up once. On a route change, destroy the companion and create it again.
- The bonsai is off by default: on the site the footer has its own, and the can pours towards it.

## Porting into the Angular app

Everything in `src/` except `lab.ts` is framework-free, so a component only has to wrap
`PebbleView`. A sketch, not compiled against the app:

```ts
@Component({ selector: 'app-pebble', template: '', styleUrl: './pebble.css' })
export class Pebble {
  readonly state = input<PebbleState>('idle');
  readonly pixelSize = input(5);
  readonly interactive = input(true);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let view: PebbleView | undefined;
    afterNextRender(() => (view = new PebbleView(host, { sprites: 'pebble' })));
    effect(() => {
      const options = { state: this.state(), pixelSize: this.pixelSize(), interactive: this.interactive() };
      view?.set(options);
    });
    inject(DestroyRef).onDestroy(() => view?.destroy());
  }
}
```

Things to do when porting:

- Copy `output/*.png` to `public/pebble/` and link the favicons in `src/index.html`.
- `pebble.css` is written for global scope (`.pebble`, `.pebble-stage`, …). In a component with
  view encapsulation the children are created by `PebbleView`, so load it globally or use
  `ViewEncapsulation.None`.
- `PebbleView` runs its own `requestAnimationFrame` loop. The app has a shared `Ticker`; swapping
  the loop for it is a few lines in `sync()` and `tick()`.
- `pebble-renderer.ts` is only ever reached through `import('./pebble-renderer')`, which keeps
  three.js in its own lazy chunk.
- No kickers or eyebrow labels around it (CLAUDE.md).
