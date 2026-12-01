import { Rng, hashString, mulberry32, valueNoise } from '@shared/pixel';
import { ArtScene, Hue, POP, ditherLevel, rampPalette } from './art-scene';

interface MachineBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  headerY: number;
}

interface SessionRow {
  /** Relative width fraction of the window's inner width (same session = same width). */
  width: number;
  /** Remaining highlight seconds. */
  flash: number;
  /** Whether the session currently lives in this window. */
  present: boolean;
}

/** One transfer at a time: pick a session, carry it over the cable, land it on the other side. */
type Phase = 'idle' | 'pick' | 'send';

/** 3x5 caps for the window name plates. */
const FONT: Record<string, string[]> = {
  A: ['###', '#.#', '###', '#.#', '#.#'],
  C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  L: ['#..', '#..', '#..', '#..', '###'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
};

/** Seconds for one session to travel from its row to the other window's row (at rest). */
const SEND_SECONDS = 3.2;

/** CSS-style cubic-bezier(x1, y1, x2, y2) timing function. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const bez = (t: number, a: number, b: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (bez(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return bez((lo + hi) / 2, y1, y2);
  };
}
const EASE = cubicBezier(0.7, 0, 0.3, 1);

/**
 * Codex <-> Claude Code session transfer (`cct`): two windows joined by a cable, each listing its
 * sessions. Every session has one slot in both windows; it is bright where it lives and a faint
 * dotted ghost where it doesn't. One at a time a session lights up, travels across the cable as a
 * bundle and lands in the other window, alternating direction. Calm at rest; hover speeds it up
 * and lets the background drift.
 */
export class TransferScene extends ArtScene {
  readonly palette;
  private readonly rng: Rng;
  private readonly noise: (x: number, y: number) => number;

  private left: MachineBox = { x0: 0, y0: 0, x1: 0, y1: 0, headerY: 0 };
  private right: MachineBox = { x0: 0, y0: 0, x1: 0, y1: 0, headerY: 0 };
  private cableY = 0;
  private codexRows: SessionRow[] = [];
  private claudeRows: SessionRow[] = [];

  private phase: Phase = 'idle';
  private wait = 0;
  /** 1 = Codex -> Claude, -1 = Claude -> Codex. */
  private dir: 1 | -1 = -1;
  /** Slot of the session currently being moved. */
  private moving = 0;
  /** Packet progress along its route in [0, 1] (linear; eased when drawn). */
  private packetT = 0;
  /** Cell-by-cell route: across the source row, down the window wall, over the cable, into the target row. */
  private route: [number, number][] = [];
  /** Remaining seconds the receiving port glows after an arrival. */
  private portGlow = 0;
  /** Background clock: only advances while hovered, so the dither is still at rest. */
  private bgTime = 0;

  constructor(seed: string, hue: Hue = 'green', pop: Hue | string = '--ink') {
    super();
    const s = hashString(seed);
    this.palette = rampPalette(hue, pop);
    this.rng = mulberry32(s);
    this.noise = valueNoise(s ^ 0x9e3779b9);
  }

  protected override build(): void {
    const { cols, rows, rng } = this;

    const marginX = Math.max(2, Math.floor(cols * 0.06));
    const boxW = Math.max(11, Math.min(Math.floor(cols * 0.28), 52));
    const boxH = Math.max(16, Math.min(rows - 4, Math.floor(rows * 0.68)));
    const y0 = Math.max(2, Math.floor((rows - boxH) / 2));
    const y1 = Math.min(rows - 3, y0 + boxH - 1);
    // Tall boxes get a header tall enough for a 5px name plate.
    const headerY = y0 + (boxH >= 28 ? 8 : 3);

    this.left = { x0: marginX, y0, x1: marginX + boxW - 1, y1, headerY };
    const rx1 = cols - 1 - marginX;
    this.right = { x0: rx1 - boxW + 1, y0, x1: rx1, y1, headerY };

    const bodyTop = headerY + 2;
    const bodyBot = y1 - 2;
    this.cableY = Math.floor((bodyTop + bodyBot) / 2);

    const pitch = boxH >= 28 ? 3 : 2;
    const count = Math.max(3, Math.min(8, Math.floor((bodyBot - bodyTop + 1) / pitch)));
    const widths = Array.from({ length: count }, () => 0.4 + rng() * 0.5);
    // Spread sessions over both sides, guaranteeing at least one on each.
    const onCodex = widths.map((_, i) => (i === 0 ? true : i === 1 ? false : rng() < 0.5));

    this.codexRows = widths.map((width, i) => ({ width, flash: 0, present: onCodex[i] }));
    this.claudeRows = widths.map((width, i) => ({ width, flash: 0, present: !onCodex[i] }));
    this.phase = 'idle';
    this.dir = -1;
    this.wait = 0.6;
    this.packetT = 0;
    this.portGlow = 0;
  }

  protected override step(dt: number): boolean {
    for (const r of this.codexRows) r.flash = Math.max(0, r.flash - dt);
    for (const r of this.claudeRows) r.flash = Math.max(0, r.flash - dt);
    this.portGlow = Math.max(0, this.portGlow - dt);
    this.bgTime += dt * this.energy;

    const from = () => (this.dir === 1 ? this.codexRows : this.claudeRows);
    const to = () => (this.dir === 1 ? this.claudeRows : this.codexRows);

    switch (this.phase) {
      case 'idle':
        this.wait -= dt;
        if (this.wait <= 0) {
          // Alternate direction; fall back to the other way if this side is empty.
          this.dir = this.dir === 1 ? -1 : 1;
          let slots = this.slotsOn(from());
          if (slots.length === 0) {
            this.dir = this.dir === 1 ? -1 : 1;
            slots = this.slotsOn(from());
          }
          this.moving = slots[Math.floor(this.rng() * slots.length)];
          from()[this.moving].flash = 0.7;
          this.phase = 'pick';
          this.wait = 0.7;
        }
        break;
      case 'pick':
        this.wait -= dt;
        if (this.wait <= 0) {
          from()[this.moving].present = false;
          this.packetT = 0;
          this.route = this.buildRoute(this.moving);
          this.phase = 'send';
        }
        break;
      case 'send':
        this.packetT += dt / SEND_SECONDS;
        if (this.packetT >= 1) {
          const row = to()[this.moving];
          row.present = true;
          row.flash = 0.8;
          this.portGlow = 0.4;
          this.phase = 'idle';
          this.wait = 1.1 + this.rng() * 0.8;
        }
        break;
    }

    this.draw();
    return true;
  }

  /** Row geometry shared by drawing and routing. */
  private rowY(box: MachineBox, i: number): number {
    const pitch = box.y1 - box.y0 >= 27 ? 3 : 2;
    return box.headerY + 2 + i * pitch;
  }
  private barLen(box: MachineBox, row: SessionRow): number {
    return Math.max(2, Math.floor((box.x1 - box.x0 - 5) * row.width));
  }

  /**
   * Manhattan route for slot `i`: sweep across the source row towards the wall facing the cable,
   * run down/up that wall to the cable, cross it, then up/down the target wall and sweep out
   * across the target row.
   */
  private buildRoute(i: number): [number, number][] {
    const L = this.left;
    const R = this.right;
    const leftWall = L.x1 - 1;
    const rightWall = R.x0 + 1;
    const ly = this.rowY(L, i);
    const ry = this.rowY(R, i);
    // Far end of each row (away from the cable): the bullet on the left, the bar tip on the right.
    const leftFar = L.x0 + 2;
    const rightFar = R.x0 + 3 + this.barLen(R, this.claudeRows[i]);

    const pts: [number, number][] = [
      [leftFar, ly],
      [leftWall, ly],
      [leftWall, this.cableY],
      [rightWall, this.cableY],
      [rightWall, ry],
      [rightFar, ry],
    ];
    if (this.dir === -1) pts.reverse();

    const out: [number, number][] = [pts[0]];
    for (let k = 1; k < pts.length; k++) {
      let [x, y] = out[out.length - 1];
      const [tx, ty] = pts[k];
      while (x !== tx || y !== ty) {
        x += Math.sign(tx - x);
        if (x === tx) y += Math.sign(ty - y);
        out.push([x, y]);
      }
    }
    return out;
  }

  private slotsOn(rows: SessionRow[]): number[] {
    const out: number[] = [];
    rows.forEach((r, i) => r.present && out.push(i));
    return out;
  }

  protected draw(): void {
    const { cols, rows } = this;
    const cells = this.grid.cells;
    const t = this.bgTime;

    // Dithered background; frozen at rest, drifting only while hovered.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const n = this.noise(x * 0.06 + t * 0.12, y * 0.09 - t * 0.05);
        let c = ditherLevel((n - 0.32) * 0.65, x, y, 2);
        if (c === 0 && x % 8 === 0 && y % 8 === 0) c = 1;
        cells[y * cols + x] = c;
      }
    }

    this.drawCable();
    this.drawWindow(this.left, this.codexRows, 'CODEX', 1);
    this.drawWindow(this.right, this.claudeRows, 'CLAUDE', -1);
    if (this.phase === 'send') this.drawPacket();
  }

  private drawCable(): void {
    const x0 = this.left.x1 + 1;
    const x1 = this.right.x0 - 1;
    if (x1 < x0) return;
    const y = this.cableY;

    for (let x = x0; x <= x1; x++) {
      this.grid.set(x, y - 1, 0);
      this.grid.set(x, y + 1, 0);
      this.grid.set(x, y, 2);
    }
    const glow = this.portGlow > 0;
    this.grid.set(x0, y, glow && this.dir === -1 ? 5 : 4);
    this.grid.set(x1, y, glow && this.dir === 1 ? 5 : 4);

    // Two-way chevrons in the middle of the cable: < >.
    if (x1 - x0 >= 14) {
      const mx = Math.floor((x0 + x1) / 2);
      for (const [tip, back] of [
        [mx - 3, mx - 2],
        [mx + 3, mx + 2],
      ]) {
        this.grid.set(back, y - 1, 3);
        this.grid.set(tip, y, 3);
        this.grid.set(back, y + 1, 3);
      }
    }
  }

  /** `sendDir` is the transfer direction in which this window is the sender. */
  private drawWindow(box: MachineBox, sessionRows: SessionRow[], name: string, sendDir: 1 | -1): void {
    const { x0, y0, x1, y1, headerY } = box;
    const innerW = x1 - x0 - 3;
    const tall = y1 - y0 >= 27;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const border = x === x0 || x === x1 || y === y0 || y === y1;
        this.grid.set(x, y, border ? 3 : 0);
      }
    }
    for (let x = x0 + 1; x <= x1 - 1; x++) this.grid.set(x, headerY, 2);

    // Name plate in the header (tall boxes only; compact ones keep the two window dots).
    const textW = name.length * 4 - 1;
    if (tall && textW <= innerW) {
      this.drawText(name, x0 + 3, y0 + 2, 4);
    } else {
      this.grid.set(x0 + 2, y0 + 1, 4);
      this.grid.set(x0 + 4, y0 + 1, 3);
    }

    // Activity LED: lit only while this window is sending or receiving.
    const sending = this.dir === sendDir && (this.phase === 'pick' || this.phase === 'send');
    const receiving = this.dir !== sendDir && (this.phase === 'send' || this.portGlow > 0);
    this.grid.set(x1 - 3, y0 + (tall ? 4 : 1), sending || receiving ? 5 : 2);

    // Session rows: bright where the session lives, faint dotted ghost where it doesn't.
    if (innerW < 4) return;
    const pitch = tall ? 3 : 2;
    const startY = headerY + 2;
    for (let i = 0; i < sessionRows.length; i++) {
      const row = sessionRows[i];
      const ry = startY + i * pitch;
      if (ry >= y1 - 1) break;
      const barLen = Math.max(2, Math.floor((innerW - 2) * row.width));

      if (!row.present) {
        this.grid.set(x0 + 2, ry, 1);
        for (let dx = 0; dx < barLen; dx += 2) {
          const px = x0 + 4 + dx;
          if (px >= x1 - 1) break;
          this.grid.set(px, ry, 1);
        }
        continue;
      }

      const hot = row.flash > 0;
      const barColor = hot ? 5 : 3;
      this.grid.set(x0 + 2, ry, hot ? POP : 4);
      for (let dx = 0; dx < barLen; dx++) {
        const px = x0 + 4 + dx;
        if (px >= x1 - 1) break;
        this.grid.set(px, ry, dx === barLen - 1 ? 4 : barColor);
        if (tall && ry + 1 < y1 - 1 && dx % 4 !== 3) this.grid.set(px, ry + 1, hot ? 3 : 2);
      }
    }
  }

  private drawPacket(): void {
    const x0 = this.left.x1 + 1;
    const x1 = this.right.x0 - 1;
    const route = this.route;
    if (route.length < 2 || x1 - x0 <= 2) return;

    // Bezier-eased position along the route: slow pull out of the row, fast over the wire,
    // soft landing in the target row.
    const idx = Math.round(EASE(Math.min(1, this.packetT)) * (route.length - 1));

    // Fading tail along the cells just travelled (longer when moving fast).
    const prev = Math.round(EASE(Math.max(0, this.packetT - 0.04)) * (route.length - 1));
    const tail = Math.min(8, Math.max(2, idx - prev));
    for (let k = tail; k >= 1; k--) {
      const p = route[idx - k];
      if (p) this.grid.set(p[0], p[1], k <= tail / 3 ? 5 : k <= (2 * tail) / 3 ? 4 : 3);
    }

    const [cx, cy] = route[idx];
    const onWire = cy === this.cableY && cx > x0 && cx < x1;
    if (onWire) {
      // On the cable it is a small sealed bundle.
      const halfW = this.cols >= 120 ? 2 : 1;
      for (let dx = -halfW; dx <= halfW; dx++) {
        const px = cx + dx;
        if (px < x0 || px > x1) continue;
        this.grid.set(px, cy - 1, 4);
        this.grid.set(px, cy, dx === 0 ? POP : 5);
        this.grid.set(px, cy + 1, 4);
      }
    } else {
      // Inside a window it is a single bright pixel tracing the context line.
      this.grid.set(cx, cy, POP);
    }
  }

  private drawText(text: string, x: number, y: number, color: number): void {
    for (const ch of text) {
      const glyph = FONT[ch];
      if (glyph) {
        for (let gy = 0; gy < 5; gy++) {
          for (let gx = 0; gx < 3; gx++) {
            if (glyph[gy][gx] === '#') this.grid.set(x + gx, y + gy, color);
          }
        }
      }
      x += 4;
    }
  }
}
