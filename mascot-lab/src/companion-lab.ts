import {
  COMPANION_PALETTE,
  CompanionPose,
  PULL_START,
  SECTION_STATES,
  SECTION_STILL,
  SWAP_AT,
  SectionState,
  TRANSITION,
  companionFrame,
  companionFrameAt,
  sectionPose,
  transitionPose,
} from './companion-pose';
import { PebbleCompanion } from './pebble-companion';

// The lab pages of the companion. Lab only, not needed on the site.
//
//   /?view=companion                                  a mock of the page; Pebble follows the scroll
//   /?view=companion&state=skills                     pinned to one state
//   /?view=companion&state=skills&t=0.6               that state frozen 0.6 s into its idle loop
//   /?view=companion&state=skills&from=projects&t=0.3 the transition projects → skills, frozen at 0.3 s
//   /?view=companion&debug=0                          without the debug panel
//   /?view=companion&bonsai=0                         without the lab's bonsai under the watering can
//   /?view=sections                                   every state as a still, and one transition as a film strip

/** What the lab exposes on `window.companionLab` for the scripts in scripts/. */
export interface CompanionLabApi {
  /** A PNG data URL of one state on a canvas of `grid` art-pixels. `t` null is the state's still. */
  still(state: SectionState, t: number | null, grid: number, bonsai?: boolean): string;
  /** The same for one moment of a transition, `u` seconds in. */
  transition(from: SectionState, to: SectionState, u: number, grid: number): string;
  /** Average milliseconds per frame over `frames` frames of the transitions, at `grid` art-pixels. */
  bench(frames: number, grid: number): number;
  /** The canvas size of the hero view's `pixelSize`. */
  gridAt(pixelSize: number): number;
  states: readonly SectionState[];
  palette: readonly string[];
  /** The live companion of the demo page. */
  companion?: PebbleCompanion;
}

declare global {
  interface Window {
    companionLab: CompanionLabApi;
  }
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const isState = (value: string | null): value is SectionState =>
  SECTION_STATES.includes(value as SectionState);

/** Moments of the film strip: put away, the spin with the swap at its middle, pull out, settled. */
export const FILM_MOMENTS = [0, 0.14, 0.26, 0.36, SWAP_AT, 0.58, 0.68, 0.78, 0.9, TRANSITION + 0.1];

// --- The mock page ------------------------------------------------------------------------------------

// Placeholder blocks sized like the sections of the real page: an 800px column with the intro,
// projects, skills, open source, learning and the footer. No real content, and no labels above
// the headings (CLAUDE.md).
const MOCK: { name: string; title: string; state: SectionState; then?: SectionState; height: number; cards: number }[] = [
  { name: 'intro', title: "Hi, I'm Ahmet", state: 'hello', then: 'about', height: 560, cards: 0 },
  { name: 'projects', title: 'Projects', state: 'projects', height: 920, cards: 4 },
  { name: 'skills', title: 'What I work with', state: 'skills', height: 620, cards: 6 },
  { name: 'oss', title: 'Open source', state: 'oss', height: 560, cards: 5 },
  { name: 'learning', title: 'Learning', state: 'learning', height: 520, cards: 3 },
  { name: 'footer', title: 'Say hello', state: 'footer', height: 420, cards: 0 },
];

function mockSection(spec: (typeof MOCK)[number]): HTMLElement {
  const lines = (count: number) =>
    Array.from({ length: count }, (_, i) => {
      const line = el('i', { className: 'mock-line' });
      line.style.width = `${[96, 88, 93, 71, 90, 64][i % 6]}%`;
      return line;
    });
  const body: Node[] =
    spec.cards > 0
      ? [
          el(
            'div',
            { className: 'mock-grid' },
            Array.from({ length: spec.cards }, () => el('div', { className: 'mock-card' }, lines(3))),
          ),
        ]
      : [el('div', { className: 'mock-text' }, lines(5)), el('div', { className: 'mock-text' }, lines(4))];

  const section = el(spec.name === 'footer' ? 'footer' : 'section', { className: `mock ${spec.name}` }, [
    el(spec.name === 'intro' ? 'h1' : 'h2', { textContent: spec.title }),
    ...body,
  ]);
  section.style.minHeight = `${spec.height}px`;
  return section;
}

function mountDemo(app: HTMLElement, query: URLSearchParams): void {
  document.body.classList.add('companion-view');
  const sections = MOCK.map((spec) => ({ spec, element: mockSection(spec) }));
  app.append(...sections.map((section) => section.element));

  const host = el('div');
  document.body.append(host);
  const companion = new PebbleCompanion(host, {
    sections: sections.map(({ spec, element }) => ({ element, state: spec.state, then: spec.then })),
    bonsai: query.get('bonsai') !== '0',
  });

  // Debug hooks: pin a state, or freeze one moment of an idle loop or of a transition.
  const state = query.get('state');
  const from = query.get('from');
  const time = query.has('t') ? Number(query.get('t')) : null;
  if (isState(state)) {
    companion.force(state);
    if (time !== null) {
      const pose = (): CompanionPose =>
        isState(from) ? transitionPose(from, state, time) : sectionPose(state, time);
      companion.freeze(pose);
    }
  }

  if (query.get('debug') !== '0') app.after(debugPanel(companion));
  addEventListener('companion-lab-ready', () => (window.companionLab.companion = companion));
}

/** A small panel to pin states and watch what the controller decided. */
function debugPanel(companion: PebbleCompanion): HTMLElement {
  const status = el('output');
  const pin = (state: SectionState | null) => () => {
    companion.freeze(null);
    companion.force(state);
  };
  const panel = el('aside', { className: 'companion-debug' }, [
    status,
    el(
      'div',
      {},
      SECTION_STATES.map((state) => el('button', { type: 'button', textContent: state, onclick: pin(state) })),
    ),
    el('div', {}, [
      el('button', { type: 'button', textContent: 'follow the page', onclick: pin(null) }),
      el('button', { type: 'button', textContent: 'wave', onclick: () => companion.wave() }),
    ]),
  ]);
  const refresh = () => {
    status.textContent = `${companion.state} · ${companion.mode}${companion.is3d ? ' · 3D' : ' · static'} · transitions: ${companion.transitions}`;
    requestAnimationFrame(refresh);
  };
  refresh();
  return panel;
}

// --- Every state as a still ----------------------------------------------------------------------------

function mountSections(app: HTMLElement): void {
  document.body.classList.add('sections-view');
  addEventListener('companion-lab-ready', () => {
    const { still, transition, gridAt } = window.companionLab;
    const figure = (src: string, grid: number, zoom: number, caption: string) =>
      el('figure', {}, [
        el('img', { src, width: grid * zoom, height: grid * zoom, alt: '' }),
        el('figcaption', { textContent: caption }),
      ]);
    const row = (title: string, figures: Node[]) =>
      el('section', {}, [el('h2', { textContent: title }), el('div', { className: 'row' }, figures)]);

    for (const state of SECTION_STATES) {
      app.append(
        row(state, [
          figure(still(state, null, gridAt(5), true), gridAt(5), 2, 'pixelSize 5'),
          figure(still(state, null, gridAt(12), true), gridAt(12), 4, 'pixelSize 12'),
          figure(still(state, null, 64), 64, 3, '64px sprite'),
        ]),
      );
    }
    app.append(
      row(
        'projects → skills',
        FILM_MOMENTS.map((u) =>
          figure(transition('projects', 'skills', u, 120), 120, 2, `${u.toFixed(2)} s`),
        ),
      ),
    );
  });
}

/** Build the companion views. Returns false when the query asks for another lab page. */
export function mountCompanionLab(app: HTMLElement, query: URLSearchParams): boolean {
  const view = query.get('view');
  if (view !== 'companion' && view !== 'sections') return false;
  if (view === 'companion') mountDemo(app, query);
  else mountSections(app);
  void exposeApi();
  return true;
}

/** One off-screen renderer for stills: the sprites, the contact sheet, the benchmark. */
async function exposeApi(): Promise<void> {
  const { PebbleRenderer, PEBBLE_CONTEXT } = await import('./pebble-renderer');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', PEBBLE_CONTEXT);
  if (!context) return;
  const renderer = new PebbleRenderer(canvas, context);

  const shoot = (pose: CompanionPose, grid: number, bonsai = false) => {
    pose.held.bonsai = bonsai;
    renderer.setFrame(companionFrame(grid));
    renderer.render(pose);
    return canvas.toDataURL('image/png');
  };

  window.companionLab = {
    still: (state, t, grid, bonsai) => shoot(sectionPose(state, t ?? SECTION_STILL[state]), grid, bonsai),
    transition: (from, to, u, grid) => shoot(transitionPose(from, to, u), grid),
    bench: (frames, grid) => {
      renderer.setFrame(companionFrame(grid));
      const pixel = new Uint8Array(4);
      const start = performance.now();
      for (let i = 0; i < frames; i++) {
        // Walk through the states with a transition into each: the costliest frames there are.
        const to = SECTION_STATES[(i >> 5) % SECTION_STATES.length];
        const from = SECTION_STATES[((i >> 5) + SECTION_STATES.length - 1) % SECTION_STATES.length];
        renderer.render(transitionPose(from, to, ((i & 31) / 31) * (PULL_START + 0.6)));
        // Reading a pixel back forces the GPU (or the software rasteriser) to actually finish.
        context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
      }
      return (performance.now() - start) / frames;
    },
    gridAt: (pixelSize) => companionFrameAt(pixelSize).grid,
    states: SECTION_STATES,
    palette: COMPANION_PALETTE,
  };
  dispatchEvent(new Event('companion-lab-ready'));
}
