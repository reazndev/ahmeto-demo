import { Rng, hashString, mulberry32 } from '@shared/pixel';
import { ArtScene, Hue, POP, rampPalette } from './art-scene';

type ProductKind = 0 | 1 | 2 | 3 | 4;

interface Slot {
  tier: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ProductKind;
  stocked: boolean;
  /** Seconds until this slot flips state (removed or restocked). */
  timer: number;
  /** True once the scanner has observed this slot as empty and raised a reorder alert. */
  alerted: boolean;
  /** Brief highlight countdown after a stocked slot is confirmed by the scanner. */
  confirmed: number;
}

interface Trace {
  cells: [number, number][];
}

interface Packet {
  tier: number;
  /** Progress in cell steps along the tier's dispatch trace. */
  pos: number;
  speed: number;
}

const TILE = 8;

/**
 * A retail shelf monitored by a tiled YOLO classifier: multi-tier shelves holding distinct pixel
 * products, a bounding-box reticle that inspects each slot, a steady "!" when a
 * product is missing, and reorder packets travelling along traces to a mail dispatch node.
 * Hover speeds up the scan and triggers livelier reorder traffic.
 */
export class ShelfScene extends ArtScene {
  readonly palette;
  private readonly rng: Rng;

  private tiles = new Uint8Array(0);
  private tileCols = 0;

  private shelf = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private tiers: number[] = [];
  private slots: Slot[] = [];

  private scanIndex = 0;
  private scanProgress = 0;
  private scanX = 0;
  private scanY = 0;
  private scanW = 8;
  private scanH = 8;

  private traces: Trace[] = [];
  private packets: Packet[] = [];
  private mailNode: { x: number; y: number } | null = null;
  private mailFlash = 0;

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

    const tall = rows >= 48;
    const tierCount = tall ? 3 : 2;
    const slotW = tall ? 13 : cols >= 64 ? 9 : 8;
    const slotGap = tall ? 2 : 1;
    const plankH = tall ? 2 : 1;
    const headerH = tall ? 4 : 3;

    // Reserve side room for telemetry + mail/CSV dispatch nodes when the canvas is wide enough.
    const showMail = cols >= 68;
    const sideMargin = showMail ? 16 : 3;
    const maxShelfW = Math.max(slotW * 2 + 4, cols - sideMargin * 2);

    // Pick how many slots fit per tier.
    const maxSlots = Math.min(tall ? 9 : 6, Math.max(2, Math.floor((maxShelfW - 4 + slotGap) / (slotW + slotGap))));
    const innerW = maxSlots * slotW + (maxSlots - 1) * slotGap;
    const shelfW = innerW + 6;
    const x0 = Math.max(2, Math.floor((cols - shelfW) / 2));
    const x1 = Math.min(cols - 3, x0 + shelfW - 1);

    const tierH = tall ? 13 : 10;
    const shelfH = headerH + tierCount * tierH + plankH;
    const y0 = Math.max(2, Math.floor((rows - shelfH) / 2));
    const y1 = Math.min(rows - 3, y0 + shelfH - 1);
    this.shelf = { x0, y0, x1, y1 };

    // Compute shelf plank Y positions and populate slots.
    this.tiers = [];
    this.slots = [];
    const slotLeft = x0 + Math.floor((x1 - x0 + 1 - innerW) / 2);

    for (let t = 0; t < tierCount; t++) {
      const topY = y0 + headerH + t * tierH;
      const plankY = topY + tierH - plankH;
      this.tiers.push(plankY);

      for (let c = 0; c < maxSlots; c++) {
        const sx = slotLeft + c * (slotW + slotGap);
        const sh = tierH - plankH - 1;
        this.slots.push({
          tier: t,
          col: c,
          x: sx,
          y: topY + 1,
          w: slotW,
          h: sh,
          kind: Math.floor(rng() * 5) as ProductKind,
          stocked: true,
          timer: 2.5 + rng() * 8,
          alerted: false,
          confirmed: 0,
        });
      }
    }

    // Seed a couple of missing items so even the first/finished frame tells the story.
    const initialMissing = Math.min(tall ? 2 : 1, Math.max(1, Math.floor(this.slots.length / 6)));
    for (let i = 0; i < initialMissing; i++) {
      const idx = Math.floor(((i + 0.45) / initialMissing) * this.slots.length) % this.slots.length;
      const s = this.slots[idx];
      s.stocked = false;
      s.alerted = true;
      s.timer = 4.5 + rng() * 4;
    }

    // Initialize scanner reticle on the first slot.
    this.scanIndex = 0;
    this.scanProgress = 0;
    const first = this.slots[0];
    if (first) {
      this.scanX = first.x;
      this.scanY = first.y;
      this.scanW = first.w;
      this.scanH = first.h;
    }

    // Side nodes and orthogonal traces.
    this.traces = [];
    this.packets = [];
    this.mailNode = null;
    this.mailFlash = 0;

    if (showMail) {
      const mx = Math.min(cols - 8, x1 + Math.max(7, Math.floor((cols - 1 - x1) * 0.55)));
      const my = Math.floor((y0 + y1) / 2);
      this.mailNode = { x: mx, y: my };

      for (let t = 0; t < this.tiers.length; t++) {
        const sy = Math.max(y0 + 2, this.tiers[t] - Math.floor(tierH / 2));
        const ty = my + (t - Math.floor(this.tiers.length / 2)) * 2;
        this.traces.push(this.buildTrace(x1 + 1, sy, mx - 5, ty, 1));
      }

      // Seed one packet already in flight for instant visual feedback.
      const alertSlot = this.slots.find((s) => !s.stocked);
      if (alertSlot && this.traces[alertSlot.tier]) {
        const len = this.traces[alertSlot.tier].cells.length;
        this.packets.push({ tier: alertSlot.tier, pos: len * 0.45, speed: 18 });
      }
    }
  }

  protected override step(dt: number): boolean {
    const { rng } = this;

    // Background tiles only shimmer while hovered.
    if (rng() < dt * 2.5 * this.energy && this.tiles.length > 0) {
      this.tiles[Math.floor(rng() * this.tiles.length)] = this.rollTile();
    }

    // Update slot stock / removal lifecycle.
    const maxMissing = Math.max(1, Math.floor(this.slots.length * 0.22));
    let missingCount = 0;
    for (const s of this.slots) {
      if (!s.stocked) missingCount++;
      if (s.confirmed > 0) s.confirmed = Math.max(0, s.confirmed - dt);
    }

    for (const s of this.slots) {
      const rate = missingCount === 0 && s.stocked ? 2.5 : 1;
      s.timer -= dt * (rate + this.energy * 0.6);
      if (s.timer <= 0) {
        if (s.stocked) {
          if (missingCount < maxMissing) {
            s.stocked = false;
            s.alerted = false;
            s.confirmed = 0;
            s.timer = 6 + rng() * 6;
            missingCount++;
          } else {
            s.timer = 2 + rng() * 4;
          }
        } else if (missingCount > 1 || rng() < 0.65) {
          // Restock after alert has played out.
          s.stocked = true;
          s.alerted = false;
          s.timer = 6 + rng() * 10;
          missingCount--;
        } else {
          s.timer = 2 + rng() * 3;
        }
      }
    }

    // Advance YOLO scanner reticle across slots.
    if (this.slots.length > 0) {
      const scanRate = 0.85 + this.energy * 0.9;
      this.scanProgress += dt * scanRate;
      const target = this.slots[this.scanIndex % this.slots.length];

      // Smoothly ease reticle toward the active slot.
      const ease = Math.min(1, dt * (12 + this.energy * 8));
      this.scanX += (target.x - this.scanX) * ease;
      this.scanY += (target.y - this.scanY) * ease;
      this.scanW = target.w;
      this.scanH = target.h;

      if (this.scanProgress >= 1) {
        this.scanProgress = 0;
        if (!target.stocked) {
          target.alerted = true;
          this.emitPacket(target.tier);
        } else {
          target.confirmed = 1.1;
        }
        this.scanIndex = (this.scanIndex + 1) % this.slots.length;
      }
    }

    // Advance reorder packets along dispatch traces.
    if (this.mailFlash > 0) this.mailFlash = Math.max(0, this.mailFlash - dt);
    for (let i = this.packets.length - 1; i >= 0; i--) {
      const p = this.packets[i];
      const trace = this.traces[p.tier];
      if (!trace) {
        this.packets.splice(i, 1);
        continue;
      }
      p.pos += dt * (p.speed + this.energy * 10);
      if (p.pos >= trace.cells.length) {
        this.mailFlash = 0.85;
        this.packets.splice(i, 1);
      }
    }

    this.draw();
    return true;
  }

  protected draw(): void {
    const { cols, rows, grid } = this;
    const { x0, y0, x1, y1 } = this.shelf;

    // 1. Background tiles with cleared interior inside the shelving unit.
    for (let y = 0; y < rows; y++) {
      const tr = Math.floor(y / TILE) * this.tileCols;
      for (let x = 0; x < cols; x++) {
        const inShelf = x >= x0 && x <= x1 && y >= y0 && y <= y1;
        grid.set(x, y, inShelf ? 0 : this.tiles[tr + Math.floor(x / TILE)]);
      }
    }

    // 2. Reorder traces to the mail/CSV dispatch node on the right.
    if (this.mailNode) {
      for (const t of this.traces) this.drawTrace(t, 2);
      for (const p of this.packets) {
        const trace = this.traces[p.tier];
        if (!trace) continue;
        const idx = Math.floor(p.pos);
        if (idx >= 0 && idx < trace.cells.length) {
          const [px, py] = trace.cells[idx];
          grid.set(px, py, 5);
        }
        if (idx - 1 >= 0 && idx - 1 < trace.cells.length) {
          const [tx, ty] = trace.cells[idx - 1];
          grid.set(tx, ty, 4);
        }
      }
      this.drawMailNode(this.mailNode.x, this.mailNode.y);
    }

    // 3. Shelving unit frame, header rail, and planks.
    for (let y = y0; y <= y1; y++) {
      grid.set(x0, y, 3);
      grid.set(x1, y, 3);
    }
    for (let x = x0; x <= x1; x++) {
      grid.set(x, y0, 3);
      grid.set(x, y1, 3);
    }
    // Header rail & tracking camera lens indicator.
    const railY = y0 + (rows >= 48 ? 2 : 1);
    for (let x = x0 + 2; x <= x1 - 2; x++) grid.set(x, railY, 1);
    const camX = Math.max(x0 + 3, Math.min(x1 - 3, Math.round(this.scanX + this.scanW / 2)));
    grid.set(camX - 1, railY, 4);
    grid.set(camX, railY, 5);
    grid.set(camX + 1, railY, 4);

    // Shelf planks.
    for (const py of this.tiers) {
      for (let x = x0 + 1; x <= x1 - 1; x++) {
        grid.set(x, py, 3);
        if (rows >= 48 && py + 1 < y1) grid.set(x, py + 1, 2);
      }
    }

    // 4. Products & empty-slot alerts.
    for (const s of this.slots) {
      // Subtle slot divider tick on the plank.
      grid.set(s.x - 1, s.y + s.h, 2);

      if (s.stocked) {
        this.drawProduct(s);
        if (s.confirmed > 0) {
          // Tiny confirmation pip in top-right of slot.
          grid.set(s.x + s.w - 1, s.y, 4);
        }
      } else {
        this.drawEmptySlot(s);
      }
    }

    // 5. YOLO bounding-box scanner reticle.
    if (this.slots.length > 0) {
      const active = this.slots[this.scanIndex % this.slots.length];
      this.drawReticle(active);
    }
  }

  private drawProduct(s: Slot): void {
    const { grid } = this;
    const bx = s.x + 1;
    const bw = Math.max(4, s.w - 2);
    const bottom = s.y + s.h - 1;
    const maxH = Math.max(4, s.h - 2);
    const hi = s.confirmed > 0 ? 5 : 4;

    switch (s.kind) {
      case 0: {
        // Carton / Jasskarten box with label band.
        const h = Math.min(maxH, Math.max(4, Math.floor(maxH * 0.85)));
        const top = bottom - h + 1;
        this.fillRect(bx, top, bw, h, 4);
        for (let y = top; y <= bottom; y++) grid.set(bx + bw - 1, y, 3);
        const bandY = top + Math.floor(h / 2);
        for (let x = bx + 1; x < bx + bw - 1; x++) grid.set(x, bandY, 5);
        grid.set(bx + 1, top, hi);
        break;
      }
      case 1: {
        // Bottle / jar with narrow neck and cap.
        const h = Math.min(maxH, Math.max(5, Math.floor(maxH * 0.92)));
        const bodyH = Math.max(3, h - 2);
        const bodyTop = bottom - bodyH + 1;
        const neckW = Math.max(2, Math.floor(bw * 0.45));
        const neckX = bx + Math.floor((bw - neckW) / 2);
        this.fillRect(bx + 1, bodyTop, Math.max(3, bw - 2), bodyH, 4);
        this.fillRect(neckX, bodyTop - 1, neckW, 1, 3);
        this.fillRect(neckX, bodyTop - 2, neckW, 1, 5);
        if (bodyH >= 3) {
          for (let x = bx + 2; x < bx + bw - 2; x++) grid.set(x, bodyTop + 1, 5);
        }
        break;
      }
      case 2: {
        // Folded towel stack (Badetuch).
        const layers = maxH >= 6 ? 3 : 2;
        for (let l = 0; l < layers; l++) {
          const ly = bottom - l * 2;
          if (ly - 1 < s.y) break;
          for (let x = bx; x < bx + bw; x++) {
            grid.set(x, ly, 3);
            grid.set(x, ly - 1, x === bx || x === bx + bw - 1 ? 5 : 4);
          }
        }
        break;
      }
      case 3: {
        // Tall slim pack / Schokolade bar with diagonal wrapper stripe.
        const pw = Math.max(4, bw - 2);
        const px = bx + Math.floor((bw - pw) / 2);
        const h = Math.min(maxH, Math.max(5, Math.floor(maxH * 0.9)));
        const top = bottom - h + 1;
        this.fillRect(px, top, pw, h, 4);
        for (let x = px; x < px + pw; x++) grid.set(x, top, 5);
        for (let i = 0; i < Math.min(pw, h - 1); i++) {
          grid.set(px + i, bottom - 1 - (i % Math.max(1, h - 2)), 3);
        }
        break;
      }
      case 4: {
        // Twin tins / spare part housing.
        const h = Math.min(maxH, Math.max(4, Math.floor(maxH * 0.72)));
        const top = bottom - h + 1;
        const half = Math.max(2, Math.floor((bw - 1) / 2));
        this.fillRect(bx, top, half, h, 4);
        this.fillRect(bx + bw - half, top, half, h, 4);
        for (let x = bx; x < bx + half; x++) grid.set(x, top, 5);
        for (let x = bx + bw - half; x < bx + bw; x++) grid.set(x, top, 5);
        for (let y = top + 1; y <= bottom; y++) grid.set(bx + bw - 1, y, 3);
        break;
      }
    }
  }

  private drawEmptySlot(s: Slot): void {
    const { grid } = this;
    const x0 = s.x + 1;
    const y0 = s.y + 1;
    const x1 = s.x + s.w - 2;
    const y1 = s.y + s.h - 2;
    const color = 2;

    // Dashed empty-slot outline.
    for (let x = x0; x <= x1; x += 2) {
      grid.set(x, y0, color);
      grid.set(x, y1, color);
    }
    for (let y = y0; y <= y1; y += 2) {
      grid.set(x0, y, color);
      grid.set(x1, y, color);
    }

    // Center "!" alert glyph when flagged as missing.
    if (s.alerted) {
      const cx = Math.floor((x0 + x1) / 2);
      const cy = Math.floor((y0 + y1) / 2);
      const alertColor = POP;
      grid.set(cx, cy - 1, alertColor);
      if (y1 - y0 >= 4) grid.set(cx, cy - 2, alertColor);
      grid.set(cx, cy + 1, alertColor);
    }
  }

  private drawReticle(active: Slot): void {
    const { grid } = this;
    const rx0 = Math.round(this.scanX);
    const ry0 = Math.round(this.scanY);
    const rx1 = rx0 + this.scanW - 1;
    const ry1 = ry0 + this.scanH - 1;
    const isEmpty = !active.stocked;
    const c = isEmpty ? 5 : 4;

    // Corner brackets of the YOLO bounding box.
    const arm = this.scanW >= 11 ? 3 : 2;
    this.drawCornerMarks(rx0, ry0, rx1, ry1, arm, c);

    // Sweeping horizontal scanline inside the reticle.
    const sweepY = ry0 + 1 + Math.floor(this.scanProgress * Math.max(1, this.scanH - 2));
    for (let x = rx0 + 1; x <= rx1 - 1; x += 2) {
      grid.set(x, sweepY, 3);
    }
  }

  private drawMailNode(cx: number, cy: number): void {
    const { grid } = this;
    const w = 9;
    const h = 7;
    const x0 = cx - 4;
    const y0 = cy - 3;
    const x1 = x0 + w - 1;
    const y1 = y0 + h - 1;
    const flashing = this.mailFlash > 0;
    const border = flashing ? 5 : 3;

    // Clear interior + envelope outline.
    this.fillRect(x0, y0, w, h, 0);
    for (let x = x0; x <= x1; x++) {
      grid.set(x, y0, border);
      grid.set(x, y1, border);
    }
    for (let y = y0; y <= y1; y++) {
      grid.set(x0, y, border);
      grid.set(x1, y, border);
    }

    // Envelope flap "V".
    const flap = flashing ? 5 : 4;
    grid.set(x0 + 1, y0 + 1, flap);
    grid.set(x0 + 2, y0 + 2, flap);
    grid.set(x0 + 3, y0 + 3, flap);
    grid.set(cx, y0 + 3, flap);
    grid.set(x1 - 3, y0 + 3, flap);
    grid.set(x1 - 2, y0 + 2, flap);
    grid.set(x1 - 1, y0 + 1, flap);
  }

  private drawCornerMarks(x0: number, y0: number, x1: number, y1: number, arm: number, c: number): void {
    const { grid } = this;
    for (let i = 0; i < arm; i++) {
      grid.set(x0 + i, y0, c);
      grid.set(x0, y0 + i, c);
      grid.set(x1 - i, y0, c);
      grid.set(x1, y0 + i, c);
      grid.set(x0 + i, y1, c);
      grid.set(x0, y1 - i, c);
      grid.set(x1 - i, y1, c);
      grid.set(x1, y1 - i, c);
    }
  }

  private fillRect(x: number, y: number, w: number, h: number, c: number): void {
    const { grid } = this;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        grid.set(x + dx, y + dy, c);
      }
    }
  }

  private drawTrace(t: Trace, c: number): void {
    const { grid } = this;
    for (const [x, y] of t.cells) grid.set(x, y, c);
  }

  private buildTrace(sx: number, sy: number, tx: number, ty: number, dir: -1 | 1): Trace {
    const cells: [number, number][] = [];
    let x = sx;
    let y = sy;
    const jog = sx + dir * Math.max(2, Math.floor(Math.abs(tx - sx) * 0.45));
    const push = () => cells.push([x, y]);
    while (x !== jog) {
      push();
      x += Math.sign(jog - x);
    }
    while (y !== ty) {
      push();
      y += Math.sign(ty - y);
    }
    while (x !== tx) {
      push();
      x += Math.sign(tx - x);
    }
    push();
    return { cells };
  }

  private emitPacket(tier: number): void {
    if (!this.traces[tier]) return;
    if (this.packets.length >= 6) return;
    this.packets.push({ tier, pos: 0, speed: 16 + this.rng() * 6 });
  }

  private rollTile(): number {
    const r = this.rng();
    return r < 0.75 ? 0 : r < 0.97 ? 1 : 2;
  }
}
