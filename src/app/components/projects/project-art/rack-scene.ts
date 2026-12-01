import { Rng, hashString, mulberry32 } from '@shared/pixel';
import { ArtScene, Hue, POP, rampPalette } from './art-scene';

interface Trace {
  cells: number[];
  offset: number;
}

const TILE = 8;
const RACK_W = 6;
const RACK_GAP = 3;

/**
 * A single-hue "datacenter" (design inspo 04): checkerboard tiles of one hue, a cleared panel of
 * server racks with blinking LEDs, and circuit traces carrying packets out to the tiles.
 * Hover makes the racks busier.
 */
export class RackScene extends ArtScene {
  readonly palette;
  private tiles = new Uint8Array(0);
  private tileCols = 0;
  private leds: { i: number; state: number }[] = [];
  private units: { x: number; y: number }[] = [];
  private traces: Trace[] = [];
  private panel = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private readonly rng: Rng;

  constructor(seed: string, hue: Hue = 'green', pop: Hue | string = '--ink') {
    super();
    this.palette = rampPalette(hue, pop);
    this.rng = mulberry32(hashString(seed));
  }

  protected override build(): void {
    const { cols, rows, rng } = this;
    this.tileCols = Math.ceil(cols / TILE);
    const tileRows = Math.ceil(rows / TILE);
    this.tiles = new Uint8Array(this.tileCols * tileRows).map(() => this.rollTile());

    // Panel: about half the width, snapped to tiles, leaving at least one tile of margin on each
    // side for traces and a proportional margin top and bottom so 32-row cards aren't cramped.
    const maxW = Math.max(TILE * 2, Math.floor((cols - TILE * 2) / TILE) * TILE);
    const w = Math.min(maxW, Math.max(TILE * 3, Math.round((cols * 0.5) / TILE) * TILE));
    const x0 = Math.max(TILE, Math.round((cols - w) / 2 / TILE) * TILE);
    const marginY = rows >= 48 ? TILE : 5;
    this.panel = { x0, y0: marginY, x1: x0 + w - 1, y1: rows - marginY - 1 };

    // Racks: as many as fit, centered horizontally and vertically; units are 2 rows tall + 1-row gap.
    const { y0, y1, x1 } = this.panel;
    const innerW = w - 6;
    const count = Math.max(1, Math.floor((innerW + RACK_GAP) / (RACK_W + RACK_GAP)));
    const usedW = count * RACK_W + (count - 1) * RACK_GAP;
    const left = x0 + Math.floor((w - usedW) / 2);

    const interiorH = y1 - y0 - 1;
    const padY = interiorH >= 32 ? 3 : 2;
    const unitCount = Math.max(1, Math.floor((interiorH - padY * 2 + 1) / 3));
    const stackH = unitCount * 3 - 1;
    const topY = y0 + 1 + Math.floor((interiorH - stackH) / 2);

    this.units = [];
    this.leds = [];
    for (let r = 0; r < count; r++) {
      const x = left + r * (RACK_W + RACK_GAP);
      for (let u = 0; u < unitCount; u++) {
        const y = topY + u * 3;
        this.units.push({ x, y });
        this.leds.push({ i: y * cols + x + RACK_W - 2, state: rng() < 0.5 ? 1 : 0 });
      }
    }

    // Traces: out of the panel sides, a jog, then into a tile near a corner (always in-bounds).
    const panelH = y1 - y0;
    const syTL = y0 + Math.max(2, Math.round(panelH * 0.22));
    const syBL = y1 - Math.max(2, Math.round(panelH * 0.22));
    const syTR = y0 + Math.max(2, Math.round(panelH * 0.3));
    const syBR = y1 - Math.max(2, Math.round(panelH * 0.3));

    const tyTop = Math.max(1, Math.floor(y0 / 2));
    const tyBot = Math.min(rows - 2, y1 + Math.ceil((rows - 1 - y1) / 2));

    const rightMargin = cols - 1 - x1;
    const txTL = x0 >= TILE * 2 ? Math.min(x0 - 3, TILE + TILE / 2) : Math.max(2, Math.floor(x0 / 2));
    const txBL = x0 >= TILE * 2 ? Math.max(2, TILE / 2) : Math.max(2, Math.floor(x0 / 2) - 1);
    const txTR =
      rightMargin >= TILE * 2
        ? Math.max(x1 + 3, cols - 1 - (TILE + TILE / 2))
        : Math.min(cols - 3, x1 + Math.ceil(rightMargin / 2));
    const txBR =
      rightMargin >= TILE * 2
        ? Math.min(cols - 3, cols - 1 - TILE / 2)
        : Math.min(cols - 3, x1 + Math.ceil(rightMargin / 2) + 1);

    this.traces = [
      this.trace(x0 - 1, syTL, txTL, tyTop, -1),
      this.trace(x0 - 1, syBL, txBL, tyBot, -1),
      this.trace(x1 + 1, syTR, txTR, tyTop, 1),
      this.trace(x1 + 1, syBR, txBR, tyBot, 1),
    ];
  }

  protected override step(dt: number): boolean {
    // Calm at rest: LEDs barely change; hover makes the racks busy. No pop flashes at rest.
    const rate = 0.12 + this.energy * 3;
    for (const led of this.leds) {
      if (this.rng() < dt * rate) led.state = this.energy > 0.5 && this.rng() < 0.05 ? 2 : led.state ? 0 : 1;
    }
    // Tiles only re-tint while hovered.
    if (this.rng() < dt * 3 * this.energy) {
      this.tiles[Math.floor(this.rng() * this.tiles.length)] = this.rollTile();
    }
    this.draw();
    return true;
  }

  protected draw(): void {
    const { cols, rows } = this;
    const cells = this.grid.cells;
    const { x0, y0, x1, y1 } = this.panel;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const inPanel = x >= x0 && x <= x1 && y >= y0 && y <= y1;
        const edge = inPanel && (x === x0 || x === x1 || y === y0 || y === y1);
        cells[y * cols + x] = edge
          ? 3
          : inPanel
            ? 0
            : this.tiles[Math.floor(y / TILE) * this.tileCols + Math.floor(x / TILE)];
      }
    }

    for (const { x, y } of this.units) {
      for (let dx = 0; dx < RACK_W; dx++) {
        cells[y * cols + x + dx] = 4;
        cells[(y + 1) * cols + x + dx] = 3;
      }
      cells[(y + 1) * cols + x + 1] = 5; // the little handle dash
    }
    for (const led of this.leds) cells[led.i] = led.state === 2 ? POP : led.state ? 5 : 2;

    for (const t of this.traces) {
      if (t.cells.length === 0) continue;
      for (const i of t.cells) cells[i] = 3;
      // A single pad cell where the trace ends, instead of a bright 3x3 block.
      cells[t.cells[t.cells.length - 1]] = 4;
      // One slow packet per trace with a long pause between runs.
      const len = t.cells.length;
      const head = Math.floor((this.time * 8 + t.offset) % (len * 3));
      if (head < len) cells[t.cells[head]] = 5;
    }
  }

  /** Mostly empty or faint tiles; the panel is the subject, the tiles are just texture. */
  private rollTile(): number {
    const r = this.rng();
    return r < 0.45 ? 0 : r < 0.85 ? 1 : 2;
  }

  /** Cells of an L-ish path: horizontal jog out, vertical to ty, horizontal to tx. */
  private trace(sx: number, sy: number, tx: number, ty: number, dir: -1 | 1): Trace {
    const { cols, rows } = this;
    const cells: number[] = [];
    let x = Math.max(0, Math.min(cols - 1, sx));
    let y = Math.max(0, Math.min(rows - 1, sy));
    const goalX = Math.max(0, Math.min(cols - 1, tx));
    const goalY = Math.max(0, Math.min(rows - 1, ty));
    const push = () => {
      if (x >= 0 && x < cols && y >= 0 && y < rows) cells.push(y * cols + x);
    };
    const jogDist = Math.min(3, Math.max(1, Math.floor(Math.abs(goalX - x) / 2)));
    const jog = Math.max(0, Math.min(cols - 1, x + dir * jogDist));
    while (x !== jog) (push(), (x += Math.sign(jog - x)));
    while (y !== goalY) (push(), (y += Math.sign(goalY - y)));
    while (x !== goalX) (push(), (x += Math.sign(goalX - x)));
    push();
    return { cells, offset: this.rng() * 100 };
  }
}
