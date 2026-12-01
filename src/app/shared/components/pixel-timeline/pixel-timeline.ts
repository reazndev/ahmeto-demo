import { Component, computed, input } from '@angular/core';

const W = 144; // in --px-ui pixels: fills a 288px hover card banner
const H = 20; // 40px: the gap above, the keys and the marker. The caption sits outside it.
const GAP = 3;
const PAD = 6;
const TOP = 8; // rows of the keys: 16px above them, the card's padding
const BOTTOM = 18;

type SlotPart = 'face' | 'shadow' | 'shadowSoft' | 'light';
type KeyPart = 'face' | 'sheen' | 'hl' | 'shadeSoft' | 'shade';

const rect = (x: number, y: number, w: number, h = 1) =>
  w > 0 ? `M${x} ${y}h${w}v${h}h-${w}z` : '';

/**
 * Rows of a key from x0 to x1 (exclusive) with stepped corners, like .px-btn: the first and last
 * rows lose two pixels at each end, the second and second-to-last lose one.
 */
function keyRows(x0: number, x1: number): { y: number; x: number; w: number }[] {
  const rows = [];
  for (let y = TOP; y < BOTTOM; y++) {
    const inset = y === TOP || y === BOTTOM - 1 ? 2 : y === TOP + 1 || y === BOTTOM - 2 ? 1 : 0;
    rows.push({ y, x: x0 + inset, w: x1 - x0 - inset * 2 });
  }
  return rows;
}

/**
 * Progress through `max` steps (school years, phases…) as a row of pixel keys for a hover card
 * banner, in the same style as .px-btn: finished steps are raised keys in the card's tone (light
 * top row, dark bottom bevel, dithered sheen), the steps left are sunken slots, and the current
 * step is a slot filled part of the way. A small marker under "now" carries a caption
 * (`year 3/4`).
 *
 * Motion: the raised part grows in from the left one pixel column at a time, then the marker and
 * caption drop in.
 *
 *   <app-pixel-timeline hcBanner [value]="2.3" [max]="4" unit="year" />
 */
@Component({
  selector: 'app-pixel-timeline',
  host: {
    role: 'img',
    '[attr.aria-label]': 'label() ?? caption()',
    '[style.--cols]': 'art().cols',
    '[style.--fill]': 'art().cols * 3 + "ms"',
  },
  template: `
    <svg [attr.viewBox]="viewBox" preserveAspectRatio="none" shape-rendering="crispEdges">
      <g class="slots">
        <path class="slot-face" [attr.d]="art().slot.face" />
        <path class="slot-shadow" [attr.d]="art().slot.shadow" />
        <path class="slot-shadow-soft" [attr.d]="art().slot.shadowSoft" />
        <path class="slot-light" [attr.d]="art().slot.light" />
      </g>
      <g class="keys">
        <path class="key-face" [attr.d]="art().key.face" />
        <path class="key-sheen" [attr.d]="art().key.sheen" />
        <path class="key-hl" [attr.d]="art().key.hl" />
        <path class="key-shade-soft" [attr.d]="art().key.shadeSoft" />
        <path class="key-shade" [attr.d]="art().key.shade" />
      </g>
      <path class="marker" [attr.d]="art().marker" />
    </svg>
    <span class="caption" [style.--x.%]="art().nowPct" aria-hidden="true">{{ caption() }}</span>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      // The art, then the title 16px under the keys (the same gap as above them). The caption
      // floats in that gap and doesn't count towards the layout.
      height: calc(var(--px-ui) * 26);
    }

    svg {
      display: block;
      width: 100%;
      height: calc(var(--px-ui) * 20);
    }

    // Centred under the marker, but kept inside the banner.
    .caption {
      position: absolute;
      top: calc(var(--px-ui) * 20 + 1px);
      left: clamp(calc(var(--px-cell) * 6), var(--x), calc(100% - var(--px-cell) * 6));
      translate: -50% 0;
      font-size: 11px;
      line-height: 11px;
      white-space: nowrap;
      color: var(--ink);
      animation: drop 80ms var(--fill) steps(2) both;
    }

    // Raised keys: the .px-btn--accent recipe, on a face a step darker than the tone
    // (currentColor) so the keys don't glare on the dark card.
    .keys {
      --face: color-mix(in oklch, currentColor 70%, var(--bg));
    }
    .key-face {
      fill: var(--face);
    }
    .key-hl {
      fill: color-mix(in oklch, var(--face) 70%, white);
    }
    .key-sheen {
      fill: color-mix(in oklch, var(--face) 88%, white);
    }
    .key-shade-soft {
      fill: color-mix(in oklch, var(--face) 75%, var(--bg));
    }
    .key-shade {
      fill: color-mix(in oklch, var(--face) 50%, var(--bg));
    }

    // Sunken slots: dark inside, shadow along the top, a lit lip along the bottom.
    .slot-face {
      fill: var(--bg);
    }
    .slot-shadow {
      fill: color-mix(in oklab, var(--bg) 55%, black);
    }
    .slot-shadow-soft {
      fill: color-mix(in oklab, var(--bg) 80%, black);
    }
    .slot-light {
      fill: color-mix(in oklab, var(--surface) 60%, var(--muted));
    }

    // One step per pixel column, so the keys grow pixel by pixel. Both ends are inset() shapes:
    // inset() → none can't interpolate and would just flip at the halfway point.
    .keys {
      animation: grow var(--fill) steps(var(--cols)) both;
    }

    .marker {
      fill: var(--ink);
      animation: drop 80ms var(--fill) steps(2) both;
    }

    @keyframes grow {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0 0 0 0);
      }
    }

    @keyframes drop {
      from {
        opacity: 0;
        transform: translateY(2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .keys,
      .marker,
      .caption {
        animation: none;
      }
    }
  `,
})
export class PixelTimeline {
  /** Steps done so far; 2.3 = two done, 30% into the third. */
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  /** Word before the count in the caption: `year` → `year 3/4`. */
  readonly unit = input('');
  /** Screen reader text; defaults to the caption. */
  readonly label = input<string>();

  protected readonly caption = computed(() => {
    const current = Math.min(this.max(), Math.floor(Math.max(0, this.value())) + 1);
    return `${this.unit()} ${current}/${this.max()}`.trim();
  });

  protected readonly viewBox = `0 0 ${W} ${H}`;

  protected readonly art = computed(() => {
    const max = this.max();
    const value = Math.max(0, Math.min(max, this.value()));
    const seg = (W - PAD * 2 - GAP * (max - 1)) / max;
    const slot: Record<SlotPart, string> = { face: '', shadow: '', shadowSoft: '', light: '' };
    const key: Record<KeyPart, string> = { face: '', sheen: '', hl: '', shadeSoft: '', shade: '' };
    let nowX = PAD;

    for (let i = 0; i < max; i++) {
      const x0 = Math.round(PAD + i * (seg + GAP));
      const x1 = Math.round(PAD + i * (seg + GAP) + seg);

      // Every step gets a sunken slot.
      for (const r of keyRows(x0, x1)) {
        const part: SlotPart =
          r.y === TOP ? 'shadow' : r.y === TOP + 1 ? 'shadowSoft' : r.y === BOTTOM - 1 ? 'light' : 'face';
        slot[part] += rect(r.x, r.y, r.w);
      }

      // The finished part of it is a raised key (at least 5 pixels, so the corners still fit).
      const done = Math.max(0, Math.min(1, value - i));
      if (done <= 0) continue;
      const kx1 = Math.max(x0 + 5, Math.round(x0 + (x1 - x0) * done));
      nowX = kx1;
      for (const r of keyRows(x0, kx1)) {
        const part: KeyPart =
          r.y === TOP ? 'hl' : r.y === BOTTOM - 2 ? 'shadeSoft' : r.y === BOTTOM - 1 ? 'shade' : 'face';
        key[part] += rect(r.x, r.y, r.w);
        // Dithered sheen under the highlight, fading out over three rows (50%, 25%, 12.5%).
        const k = r.y - TOP;
        if (k >= 1 && k <= 3) {
          const every = [2, 4, 8][k - 1];
          for (let x = r.x + (k % 2); x < r.x + r.w; x += every) key.sheen += rect(x, r.y, 1);
        }
      }
    }

    // A small pixel arrow under "now", pointing up at it.
    const m = nowX - 1;
    const marker = `M${m} ${BOTTOM}h1v1h-1zM${m - 1} ${BOTTOM + 1}h3v1h-3z`;
    const cols = nowX - PAD;
    return { slot, key, marker, cols, nowPct: ((m + 0.5) / W) * 100 };
  });
}
