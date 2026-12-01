import {
  PEBBLE_PALETTE,
  PEBBLE_STATES,
  PebbleFrame,
  PebbleState,
  STATIC_TIME,
  heroFrame,
  iconFrame,
  pebblePose,
  spriteFrame,
} from './pebble-pose';
import { PebbleView } from './pebble-view';
import { mountCompanionLab } from './companion-lab';

// The lab page: a workbench for Pebble, and the page the sprite and screenshot scripts drive.
//
//   /                 every state as a live view, the view cropped at an edge (peeking), film strip
//   /?view=hero       Pebble next to the <Ahmet/> wordmark, as in storyboard 01 panel 02
//
// Debug hook, for reproducible screenshots: ?state=happy&t=0.4&px=8 shows that state frozen at
// 0.4 s at pixelSize 8. `?live=1` lets the lab views animate instead of standing still.

/** What the lab exposes on `window.pebbleLab` for scripts/pebble-sprites.mjs and shoot-pebble.mjs. */
export interface PebbleLabApi {
  /** A PNG data URL of one frame. `size` is the pixelSize for `hero`, else the sprite size. */
  still(state: PebbleState, t: number | null, kind: 'hero' | 'sprite' | 'icon', size: number): string;
  /** Average milliseconds per frame of the hero render, over `frames` frames. */
  bench(frames: number): number;
  /** The live views on the page, in document order. */
  views: PebbleView[];
  palette: readonly string[];
}

// Moments worth looking at in every state: the bob and a blink, the propeller, the whole jump,
// the zzz building up, the cursor on and off.
const MOMENTS: Record<PebbleState, number[]> = {
  idle: [0, 0.75, 2.25, 3.35, 3.6],
  loading: [0.07, 0.15, 0.24, 0.33, 0.42],
  happy: [0.1, 0.22, 0.48, 0.8, 1.0],
  sleeping: [0.4, 1.2, 2.0, 2.5, 3.0],
  thinking: [0.1, 0.6, 1.7, 2.6, 3.4],
};

const query = new URLSearchParams(location.search);
const pixelSize = Number(query.get('px')) || 5;
const animate = query.has('live');
const time = query.has('t') ? Number(query.get('t')) : null;
const views: PebbleView[] = [];

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const section = (id: string, title: string, children: Node[]) =>
  el('section', { id }, [el('h2', { textContent: title }), ...children]);

function pebble(state: PebbleState, frame: number | null, interactive = true): HTMLElement {
  const host = el('div');
  views.push(new PebbleView(host, { state, pixelSize, frame, interactive }));
  return host;
}

const app = document.querySelector<HTMLElement>('#app')!;

if (mountCompanionLab(app, query)) {
  // ?view=companion and ?view=sections build themselves (companion-lab.ts).
} else if (query.get('view') === 'hero') {
  // The hero as in the storyboard: Pebble on the left, the wordmark next to it.
  const state = PEBBLE_STATES.find((s) => s === query.get('state')) ?? 'idle';
  const mascot = pebble(state, time);
  mascot.classList.add('mascot');
  document.body.classList.add('hero-view');
  app.append(
    el('section', { className: 'hero' }, [
      mascot,
      el('div', { className: 'words' }, [
        el('h1', { ariaLabel: 'Ahmet' }, [
          el('span', { className: 'bracket', textContent: '<' }),
          'Ahmet',
          el('span', { className: 'bracket', textContent: '/>' }),
          el('span', { className: 'cursor', ariaHidden: 'true' }),
        ]),
        el('p', {
          className: 'lead',
          textContent:
            'IMS student focused on backend development. I like building things that simply run reliably, with Python, C# and JavaScript.',
        }),
      ]),
    ]),
  );
} else {
  const frozen = (state: PebbleState) => (animate ? null : (time ?? STATIC_TIME[state]));
  const figure = (content: Node, caption: string) =>
    el('figure', {}, [content, el('figcaption', { textContent: caption })]);

  const strips = el('div');
  app.append(
    section('live', 'Live view', [
      el(
        'div',
        { className: 'row' },
        PEBBLE_STATES.map((state) =>
          figure(pebble(state, frozen(state)), `${state} · pixelSize ${pixelSize}`),
        ),
      ),
    ]),
    section('peek', 'Peeking', [
      el('div', { className: 'edge' }, [pebble('idle', frozen('idle'), false)]),
      el('p', { textContent: 'The same view, cropped by its container.' }),
    ]),
    section('frames', 'Frames', [strips]),
  );

  // The film strip is rendered once the lab API (below) exists.
  addEventListener('pebble-lab-ready', () => {
    const grid = heroFrame(pixelSize).grid;
    for (const state of PEBBLE_STATES) {
      strips.append(
        el(
          'div',
          { className: 'row' },
          MOMENTS[state].map((t) =>
            figure(
              el('img', {
                src: window.pebbleLab.still(state, t, 'hero', pixelSize),
                width: grid * 2,
                height: grid * 2,
                alt: '',
              }),
              `${state} · ${t}s`,
            ),
          ),
        ),
      );
    }
  });
}

// One off-screen renderer for stills: sprites, favicons, the film strip, the benchmark.
declare global {
  interface Window {
    pebbleLab: PebbleLabApi;
  }
}

void (async () => {
  const { PebbleRenderer, PEBBLE_CONTEXT } = await import('./pebble-renderer');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', PEBBLE_CONTEXT);
  if (!context) return;
  const renderer = new PebbleRenderer(canvas, context);

  const frameOf = (kind: 'hero' | 'sprite' | 'icon', size: number): PebbleFrame =>
    kind === 'hero' ? heroFrame(size) : kind === 'sprite' ? spriteFrame(size) : iconFrame(size);

  window.pebbleLab = {
    still: (state, t, kind, size) => {
      renderer.setFrame(frameOf(kind, size));
      renderer.render(pebblePose(state, t ?? STATIC_TIME[state]));
      return canvas.toDataURL('image/png');
    },
    bench: (frames) => {
      renderer.setFrame(heroFrame(5));
      const pixel = new Uint8Array(4);
      const start = performance.now();
      for (let i = 0; i < frames; i++) {
        renderer.render(pebblePose('happy', i / 30));
        // Reading a pixel back forces the GPU (or the software rasteriser) to actually finish.
        context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
      }
      return (performance.now() - start) / frames;
    },
    views,
    palette: PEBBLE_PALETTE,
  };
  dispatchEvent(new Event('pebble-lab-ready'));
})();
