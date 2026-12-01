# App structure

```
app/
  core/        App-wide singletons with no UI: services, tokens, interceptors, guards.
               Provided in root, never imported by a template. (e.g. core/animation/ticker.ts)
  layout/      The app shell: pieces rendered once around every route (footer, later nav).
  pages/       One folder per route. A page composes components; it holds little logic itself.
  components/  Components used by a single page or layout, grouped by feature
               (components/projects/project-row/...). Promote to shared/ once a second place uses it.
  shared/      Reusable, feature-agnostic building blocks:
    components/  Presentational components (pixel-canvas, later tag, link-row, ...)
    directives/  (create when needed)
    pipes/       (create when needed)
    pixel-assembly/  The page-load / page-switch transition: samples the page into pixels and
                 flies them in (see assembly.ts). Opt out with data-assemble="off".
    pixel/       The pixel-grid engine: framework-free TypeScript (grid, palette, rng, noise,
                 dither, PixelScene). Generators for specific graphics live next to where they
                 are used (e.g. layout/footer/bonsai/).
```

Rules of thumb:

- Dependencies point downwards: `pages` / `layout` → `components` → `shared` → `core`.
  `shared` never imports from `pages`, `layout` or `components`.
- Import across folders with the aliases `@core/*`, `@layout/*`, `@pages/*`, `@components/*`,
  `@shared/*`; use relative imports inside a feature folder.
- One component per folder, files named after it without suffixes (`footer.ts`, `footer.html`,
  `footer.scss`), as in the Angular style guide.
- Don't create empty folders; add `directives/`, `pipes/` and so on when the first one appears.

## Pixel graphics

Every pixel graphic is a `PixelScene` (see `shared/pixel/scene.ts`) rendered by
`<app-pixel-canvas [scene]="..." [rows]="...">`.

- The grid is global: one cell is `--px-cell` (4px) with a `--px-dot` (3px) dot, set in
  `styles/_theme.scss`. Size graphics in cells, never in pixels.
- Colours are palette indices pointing at CSS tokens (`--sakura-2`), so graphics follow the theme.
- All animation runs on one shared `Ticker` (requestAnimationFrame). A canvas only subscribes while
  it is on screen, and never with `prefers-reduced-motion` (it calls `scene.finish()` instead).
- Separators are `<app-pixel-divider />` (a row of grid dots), never a 1px border.
- Generate expensive things once (on resize), and per frame only reveal or move cells.
