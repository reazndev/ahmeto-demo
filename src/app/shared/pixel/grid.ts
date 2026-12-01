/**
 * A grid of palette indices. Index 0 is always transparent.
 * Every pixel graphic is just one of these; renderers never know what's in it.
 */
export class PixelGrid {
  readonly cells: Uint8Array;

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.cells = new Uint8Array(cols * rows);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  get(x: number, y: number): number {
    return this.inBounds(x, y) ? this.cells[y * this.cols + x] : 0;
  }

  set(x: number, y: number, color: number): void {
    if (this.inBounds(x, y)) this.cells[y * this.cols + x] = color;
  }
}
