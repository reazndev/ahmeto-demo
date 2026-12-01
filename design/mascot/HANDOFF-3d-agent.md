# Handoff: 3D Pebble mascot

Build the site's mascot **Pebble**: a small river-stone character that is also the logo. It is a real-time 3D model with a pixel-art post-process, rendered in the browser inside the Angular app. The same renderer also exports the small 2D sprites used elsewhere on the site.

Read first:
- `CLAUDE.md`, the project's hard rules. In particular: **no kickers or eyebrow labels**, no section numbers, no `—`/`--` prefixes above headings.
- `design/design.md` (tokens, colour rules, motion).
- `design/concept/quiet-shell.md` (where and how Pebble appears).

## 1. The target

| | |
| --- | --- |
| **Character + pixel density** | `design/mascot/round-1/08-pebble.jpg` (three-quarter view) and `design/mascot/pebble/poses/01-logo.jpg` (front view, logo) |
| **States** | `design/mascot/pebble/poses/`: `02-loading`, `03-peeking`, `04-sleeping`, `05-happy`, `06-thinking` |
| **Coarser variants (still acceptable)** | `design/mascot/pebble/pixelation/pebble-px08.png`, `pebble-px10.png` |
| **How it's used on the site** | `design/mascot/pebble/storyboards/01-neat-terminal.png` is the chosen direction. `06-bento.png` and `04-animated-scroll.png` show secondary ideas. |

**Character:** a smooth, slightly irregular egg- or river-stone shape, wider at the bottom. Its body is pale grey-blue, with two tiny dark dot eyes set a little high and a single small sage-green leaf on a short stem on top. It has no mouth (the happy state uses `^ ^` eyes instead). It looks calm, soft and friendly.

## 2. Approach (decided)

**Build Pebble procedurally in Three.js.** Don't use Blender or AI 3D generators.
- **Body:** an `IcosahedronGeometry` or `SphereGeometry`, deformed in code into the stone shape (squash, a slightly flat base, gentle asymmetry with low-frequency noise).
- **Leaf:** a small extruded or lathed shape, plus a stem.
- **Eyes:** small dark spheres or decals. They swap to curve geometry for the happy and sleeping states.
- **States:** done with squash and stretch, leaf motion and eye swaps. There's no rigging.
- **Why this approach:** the pixel pass renders Pebble at about 100 art-pixels tall, so silhouette and soft shading are everything and fine geometry is irrelevant.

## 3. Rendering pipeline

1. **Camera and background:** an orthographic camera (or a narrow-FOV perspective camera) and a **transparent** background. The page background `--bg` `#101012` shows through.
2. **Airbrush shading:** matte and soft. Use either `MeshToonMaterial` with a smooth 4–6 step gradient map, or a custom wrapped-diffuse shader with a soft key light from the upper left, a gentle rim light, and a slightly darker, cooler underside. No specular highlights.
3. **Pixelate:** render into a low-resolution `WebGLRenderTarget`, then draw it with `NearestFilter`.
   - In the reference, Pebble is about **100 art-pixels tall** (about 5 px per art-pixel at 1024). Make that the default.
   - Expose `pixelSize`. It can only go coarser, down to the 8px and 10px variants.
   - Each art-pixel must map to an integer number of device pixels: handle `devicePixelRatio`, and use `image-rendering: pixelated`.
4. **Palette quantisation and ordered dithering:** a full-screen pass snaps every pixel to the palette below, with 4×4 Bayer dithering **only on gradients**. Flat areas stay flat, with no stray speckles. Alpha is binary.
5. **Eyes always survive:** they're at least 1–2 art-pixels in `#101012` at every supported `pixelSize`, including sprite sizes.

**Palette** (taken from the reference; snap to exactly these):

| Role | Hex |
| --- | --- |
| Body highlight | `#bcc8da` |
| Body light | `#acb8c9` |
| Body mid | `#91a1ab` |
| Body mid-shadow | `#788692` |
| Body shadow | `#616c7c` |
| Body deep shadow | `#4a5465` |
| Body darkest / contact shadow | `#303847` |
| Eyes | `#101012` |
| Leaf | `#85c08d` (site `--green`) |
| Leaf shadow / stem | `#6a9e72` |

Prior art: Three.js `RenderPixelatedPass` (https://threejs.org/docs/pages/RenderPixelatedPass.html), Maxime Heckel on dithering (https://blog.maximeheckel.com/posts/the-art-of-dithering-and-retro-shading-web), and Codrops on real-time dithering, which snaps UVs to the grid before dithering (https://tympanus.net/codrops/2025/06/04/building-a-real-time-dithering-shader/). Writing your own pass (about 60 lines of GLSL) is recommended.

## 4. States and motion

Expose `state: 'idle' | 'loading' | 'happy' | 'sleeping' | 'thinking'`. Peeking isn't a state: it's the component cropped at a container edge, so make sure that crops cleanly.

| State | Motion |
| --- | --- |
| `idle` (= logo) | Slow bob (about 3 s), blinks every 3–6 s, the head turns slightly toward the pointer |
| `loading` | The leaf spins like a propeller and the eyes close in concentration. The three dots `▪ ▪ ▪` are HTML/CSS under the canvas, not part of the 3D. |
| `happy` | Squash, then a jump with stretch, then a soft landing. Eyes become `^ ^`, the leaf perks up, and a few green pixel sparkles appear (2D overlay or tiny quads). |
| `sleeping` | Tipped slightly, slow breathing scale, eyes as closed curves, leaf drooping. The `zzz` is a small 2D pixel overlay. |
| `thinking` | Three-quarter turn and looking to the side. Optionally a small green block cursor `▌` blinks beside it with `steps()` timing. |

- Animate the scene smoothly and let the pixel grid create the shimmer.
- **`prefers-reduced-motion`:** render one static frame per state.
- Pause rendering when the canvas is off-screen (`IntersectionObserver`) or the tab is hidden.

## 5. Integration (Angular 22, SCSS)

- Tokens are in `src/styles/_palette.scss` and `src/styles/_theme.scss`. Pages render inside `.page` (`--page-width: 45%`). Read `src/app/README.md` for the app structure, if it exists.
- Create a standalone component `app-pebble`, for example in `src/app/pebble/`, with inputs `state`, `pixelSize` and `interactive`. Lazy-load `three` with dynamic `import()`. Dispose everything on destroy. Resize from a `ResizeObserver` on the host element.
- Put it in the home hero next to the `<Ahmet/>` wordmark, as in storyboard `01-neat-terminal.png` panel 02. Only build what's needed to show it off. **Don't build the rest of the site.** Follow CLAUDE.md: no kickers.
- **Sprite export:** write a script, e.g. `scripts/pebble-sprites.mjs`, that drives the same renderer headlessly and exports transparent PNGs of every state at **64, 48 and 24 px**, plus a **32 and 16 px favicon** of the idle front view, into `public/pebble/`. Then check the 16 and 32 px favicons by eye. If they don't read clearly (eyes and leaf visible, clean outline), hand-correct them pixel by pixel in code. That's expected.
- **Fallback:** when WebGL isn't available, show the static idle PNG.
- **Dependencies:** `three` and `@types/three` (dev). Add nothing else unless it clearly pays off.

## 6. Environment and verification

- **Machine:** Ubuntu 26.04, 56 cores, **no GPU**, headless. Playwright's Chromium and its system libraries are installed and verified: WebGL 2 works on SwiftShader with these launch args:
  `chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })`
  Playwright isn't a project dependency yet. Add it as a devDependency with `npm i -D playwright`; the browser is already installed. If you screenshot a raw WebGL canvas, render inside a rAF loop or set `preserveDrawingBuffer: true`, otherwise the capture comes out blank.
- **Dev server:** one is already running on `http://localhost:4200` with hot reload (the user views it over LAN). Don't start a second one, and don't kill it. If it's down, start it detached with `setsid nohup npx ng serve --host 0.0.0.0 --port 4200 > .ng-serve.log 2>&1 < /dev/null &`.
- **You must look at what you build.** Write `scripts/shoot-pebble.mjs`. It takes screenshots of every state at hero size, at a coarser `pixelSize`, and the exported sprites and favicons, and combines them into **one contact sheet per round** that you compare against the references. Add a debug hook (for example `?state=happy&t=0.4`) so the screenshots are deterministic.
- Keep the review loop tight. Render-review cycles are the main cost, so change one thing per round and stop when the acceptance criteria pass. Software WebGL is slow: judge the look from screenshots, and only estimate performance.

## 7. Acceptance criteria

- [ ] The silhouette and shading read as the reference Pebble (soft, matte, dithered). The leaf is green, and the eyes are visible in every frame and at every size.
- [ ] Default density is about 100 art-pixels tall, and `pixelSize` can only go coarser (8px and 10px variants).
- [ ] Only palette colours appear. Flat areas are flat, dithering appears only in gradients, and the background is transparent.
- [ ] All 5 states work and animate. Reduced motion shows static frames. Rendering pauses off-screen.
- [ ] `three` is lazy-loaded, and `ng build` and `ng test` pass.
- [ ] Deliverables:
  - [ ] the `app-pebble` component, shown in the home hero
  - [ ] `public/pebble/` sprites and favicons, with the favicon wired into `src/index.html`
  - [ ] `scripts/shoot-pebble.mjs` and `scripts/pebble-sprites.mjs`
  - [ ] the final contact sheet in `design/mascot/build/`
- [ ] A short final report: what you built, the contact sheet path, anything that still looks off, and a frame-time estimate.

**Don't:**
- commit or push
- publish anything
- use FLORA or any image or 3D generation
- change the palette or design tokens
- delete files you didn't create
- add kickers or eyebrow labels
