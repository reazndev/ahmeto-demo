import { Component, computed, input } from '@angular/core';

export type BannerKind = 'code' | 'timeline' | 'binary';

const W = 144; // banner width in --px-ui pixels (288px card)
const H = 24; // banner height (48px)
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const on = (x: number, y: number, density: number) => (BAYER[y % 4][x % 4] + 0.5) / 16 < density;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Px = { x: number; y: number; w?: number; o: number; cls?: string };

/** Editor minimap: indented lines of code tokens, fading out downwards, a cursor on one line. */
function code(): Px[] {
  const r = rng(11);
  const out: Px[] = [];
  let indent = 0;
  let line = 0;
  for (let y = 2; y < H - 1; y += 3, line++) {
    const fade = 1 - y / H;
    indent = Math.max(0, Math.min(3, indent + (r() < 0.4 ? 1 : r() < 0.4 ? -1 : 0)));
    let x = 6 + indent * 6;
    const end = x + 30 + Math.floor(r() * 80);
    while (x < end && x < W - 6) {
      const w = 3 + Math.floor(r() * 12);
      const o = [1, 0.65, 0.4][Math.floor(r() * 3)] * (0.3 + 0.7 * fade);
      out.push({ x, y, w, o }, { x, y: y + 1, w, o });
      x += w + 2;
    }
    if (line === 2) out.push({ x: x, y, w: 2, o: 1, cls: 'cursor' }, { x, y: y + 1, w: 2, o: 1, cls: 'cursor' });
  }
  return out;
}

/** The four IMS years as dithered blocks: done dense, current half way, future faint. */
function timeline(progress = 2.35): Px[] {
  const out: Px[] = [];
  const gap = 3;
  const seg = (W - 12 - gap * 3) / 4;
  for (let i = 0; i < 4; i++) {
    const x0 = Math.round(6 + i * (seg + gap));
    const x1 = Math.round(x0 + seg);
    for (let x = x0; x < x1; x++) {
      const t = i + (x - x0) / (x1 - x0);
      const d = t < progress ? 0.85 : 0.18;
      for (let y = 6; y < 14; y++) if (on(x, y, d)) out.push({ x, y, o: 1 });
    }
  }
  // "you are here": a little pixel arrow over the current position.
  const mx = Math.round(6 + progress * (seg + gap));
  [
    [mx - 2, 1, 5],
    [mx - 1, 2, 3],
    [mx, 3, 1],
  ].forEach(([x, y, w]) => out.push({ x, y, w, o: 1, cls: 'marker' }));
  return out;
}

/** Rows of 3×5 pixel 0s and 1s, dimming downwards. */
function binary(): Px[] {
  const r = rng(3);
  const zero = ['###', '#.#', '#.#', '#.#', '###'];
  const one = ['.#.', '##.', '.#.', '.#.', '###'];
  const out: Px[] = [];
  for (let row = 0; row < 3; row++) {
    const y0 = 1 + row * 7;
    const fade = 1 - row / 3;
    for (let col = 0; col < 34; col++) {
      if (r() < 0.15) continue;
      const g = r() < 0.5 ? zero : one;
      const o = (r() < 0.2 ? 1 : 0.45) * fade;
      g.forEach((line, dy) =>
        [...line].forEach((c, dx) => c === '#' && out.push({ x: 2 + col * 4 + dx, y: y0 + dy, o })),
      );
    }
  }
  return out;
}

/** Lab-only: candidate pixel art for the hover card banner. */
@Component({
  selector: 'lab-banner-art',
  template: `
    <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" preserveAspectRatio="none" shape-rendering="crispEdges">
      @for (p of pixels(); track $index) {
        <rect [attr.x]="p.x" [attr.y]="p.y" [attr.width]="p.w ?? 1" height="1"
              [attr.fill-opacity]="p.o" [attr.class]="p.cls" />
      }
    </svg>
  `,
  styles: `
    :host, svg { display: block; width: 100%; height: 100%; }
    rect { fill: currentColor; }
    .cursor { fill: var(--ink); animation: blink 1s steps(1) infinite; }
    .marker { fill: var(--ink); }
    @keyframes blink { 50% { opacity: 0; } }
  `,
})
export class BannerArt {
  readonly kind = input.required<BannerKind>();
  protected readonly w = W;
  protected readonly h = H;
  protected readonly pixels = computed(() =>
    this.kind() === 'code' ? code() : this.kind() === 'timeline' ? timeline() : binary(),
  );
}
