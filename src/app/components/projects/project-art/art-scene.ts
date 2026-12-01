import { Palette, PixelGrid, PixelScene, bayer } from '@shared/pixel';

export type Hue = 'green' | 'blue' | 'yellow' | 'red' | 'sakura';

/** Palette for one-hue art: 0 transparent, 1..5 the hue's ramp (dark -> light), 6 the pop. */
export const rampPalette = (hue: Hue, pop?: Hue | string): Palette => [
  'transparent',
  ...[0, 1, 2, 3, 4].map((i) => `--${hue}-${i}`),
  pop ? (pop.startsWith('--') || pop.startsWith('#') ? pop : `--${pop}`) : `--${hue}-4`,
];
export const POP = 6;

/** Map v in [0, 1] onto ramp levels 0..5 (0 = transparent), with ordered dithering in between. */
export function ditherLevel(v: number, x: number, y: number, levels = 5): number {
  const s = Math.max(0, Math.min(1, v)) * levels;
  const base = Math.floor(s);
  return Math.min(levels, base + (s - base > bayer(x, y) ? 1 : 0));
}

/**
 * Base for project cover art: owns the grid and time, and an "energy" that eases towards 1 while
 * the card is hovered, so every scene can react a little.
 */
export abstract class ArtScene implements PixelScene {
  abstract readonly palette: Palette;
  grid = new PixelGrid(1, 1);
  protected time = 0;
  protected energy = 0;
  private target = 0;

  get cols() {
    return this.grid.cols;
  }
  get rows() {
    return this.grid.rows;
  }

  setActive(active: boolean): void {
    this.target = active ? 1 : 0;
  }

  resize(cols: number, rows: number): void {
    this.grid = new PixelGrid(cols, rows);
    this.build();
    this.draw();
    this.featherEdges();
  }

  update(dt: number): boolean {
    this.energy += (this.target - this.energy) * Math.min(1, dt * 6);
    this.time += dt * (1 + this.energy * 1.5);
    const changed = this.step(dt * (1 + this.energy * 1.5));
    if (changed) this.featherEdges();
    return changed;
  }

  finish(): void {
    this.time = 4;
    this.draw();
    this.featherEdges();
  }

  /**
   * Softly dither out the outer rim of the scene so borderless art melts into --bg instead of
   * terminating on a hard rectangle edge. Background cells (1..2) feather wider; foreground
   * strokes (3+) only dissolve on the outermost few cells.
   */
  private featherEdges(): void {
    const { cols, rows, cells } = this.grid;
    const fx = Math.max(4, Math.min(12, Math.floor(cols * 0.09)));
    const fy = Math.max(4, Math.min(8, Math.floor(rows * 0.16)));

    for (let y = 0; y < rows; y++) {
      const dy = Math.min(y, rows - 1 - y);
      const ey = dy < fy ? dy / fy : 1;
      for (let x = 0; x < cols; x++) {
        const dx = Math.min(x, cols - 1 - x);
        const ex = dx < fx ? dx / fx : 1;
        if (ex === 1 && ey === 1) continue;

        const i = y * cols + x;
        const c = cells[i];
        if (c === 0) continue;

        const edge = ex * ey;
        const keep = c <= 2 ? Math.pow(edge, 0.9) : Math.min(1, edge * 2.8);
        if (bayer(x, y) >= keep) {
          cells[i] = 0;
        }
      }
    }
  }

  /** Generate whatever depends on the size. */
  protected build(): void {}
  /** Advance; return true when the grid was redrawn. Default: redraw every frame. */
  protected step(_dt: number): boolean {
    this.draw();
    return true;
  }
  protected abstract draw(): void;
}
