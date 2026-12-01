import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { PixelAssembly } from '@shared/pixel-assembly/assembly';

/** A colour per cell, or null for an empty cell. */
type FlagCell = (x: number, y: number) => string | null;

interface FlagDef {
  w: number;
  h: number;
  at: FlagCell;
}

// Flags are drawn cell by cell (no SVG rasterising), so every stripe lands on whole pixels.
// The four corner cells are left empty for pixel-rounded edges, like the Swiss flag in the hero.
const FLAGS = {
  // Union Jack on 16x12: St George cross (red 2 cells, white 1 cell either side) and the
  // diagonals in white with a thin, counter-changed red.
  uk: {
    w: 16,
    h: 12,
    at: (x, y) => {
      const cx = x + 0.5 - 8;
      const cy = y + 0.5 - 6;
      if (Math.abs(cx) < 1 || Math.abs(cy) < 1) return '#c8102e';
      if (Math.abs(cx) < 2 || Math.abs(cy) < 2) return '#ffffff';
      const d1 = cy - cx * 0.75;
      const d2 = cy + cx * 0.75;
      if ((Math.abs(d1) < 0.55 && cx * cy > 0) || (Math.abs(d2) < 0.55 && cx * cy < 0)) return '#c8102e';
      if (Math.abs(d1) < 1.25 || Math.abs(d2) < 1.25) return '#ffffff';
      return '#012169';
    },
  },
  // German flag on 16x12: three 4-row stripes.
  germany: {
    w: 16,
    h: 12,
    at: (_x, y) => (y < 4 ? '#000000' : y < 8 ? '#dd0000' : '#ffcc00'),
  },
  // Swiss flag on 12x12 (square, like the real one).
  swiss: {
    w: 12,
    h: 12,
    at: (x, y) =>
      (x >= 5 && x <= 6 && y >= 2 && y <= 9) || (y >= 5 && y <= 6 && x >= 2 && x <= 9)
        ? '#ffffff'
        : '#da291c',
  },
} satisfies Record<string, FlagDef>;

export type FlagName = keyof typeof FLAGS;

/** A small pixel flag, drawn on a canvas at `pixel` CSS px per flag cell. */
@Component({
  selector: 'app-pixel-flag',
  host: {
    '[style.width.px]': 'flag().w * pixel()',
    '[style.height.px]': 'flag().h * pixel()',
  },
  styles: `
    :host {
      display: inline-block;
      flex: none;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
    }
  `,
  template: '<canvas #canvas aria-hidden="true"></canvas>',
})
export class PixelFlag {
  readonly name = input.required<FlagName>();
  /** Size of one flag cell in CSS pixels; 1.5 matches <app-pixel-logo>. */
  readonly pixel = input(1.5);

  protected flag(): FlagDef {
    return FLAGS[this.name()];
  }

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    // Keep the page transition waiting until the flag is drawn, so its pixels can fly in.
    const release = inject(PixelAssembly).hold();
    inject(DestroyRef).onDestroy(release);

    afterNextRender(() => {
      this.draw();
      release();
    });
  }

  private draw(): void {
    const { w, h, at } = this.flag();
    const canvas = this.canvas().nativeElement;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
        const colour = corner ? null : at(x, y);
        if (!colour) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}
