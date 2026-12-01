import { Palette, PixelGrid, PixelScene, bayer, hashString, valueNoise } from '@shared/pixel';

type Hue = 'green' | 'blue';

/** Redraw rate of the calm drift on its own; the wipe redraws every frame. */
const IDLE_FPS = 12;
/** Wipe brush, in cells: fully cleared inside the core, feathered out to the radius. */
const WIPE_CORE = 2;
const WIPE_RADIUS = 18;
/** Erase lost per second, so a full wipe grows back in about 2s. */
const WIPE_REGROW = 0.45;

/** Smoothstep interpolation in [0, 1]. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Calm Bayer-dithered pixel field anchored to the top of the home intro.
 * Stays cleanly above the heading and bio on the left for full readability, while draping
 * further down the open right side so the texture wraps softly around the text block.
 */
export class IntroBgScene implements PixelScene {
  readonly palette: Palette;
  grid = new PixelGrid(1, 1);

  private readonly noiseA: (x: number, y: number) => number;
  private readonly noiseB: (x: number, y: number) => number;
  private time = 0;
  /** Time since the last redraw; the calm drift alone only redraws at IDLE_FPS. */
  private sinceDraw = 0;

  // Cursor wipe ("fogged glass"): the pointer clears cells, which grow back in Bayer order.
  /** Pointer position in cells, or null when it is outside the intro. */
  private pointer: { x: number; y: number } | null = null;
  /** Per cell erase amount in [0, 1]; a cell is hidden while erase > its Bayer threshold. */
  private erase = new Float32Array(1);
  /** Cells under the brush this frame (they skip the regrowth glint, so the rim stays soft). */
  private brushed = new Uint8Array(1);
  private wiping = false;

  constructor(seed = 'intro-bg', hue: Hue = 'green') {
    const s = hashString(seed);
    // Two dark tones only: atmospheric at the top without competing with foreground text.
    // The third tone is used only for the glint where wiped cells grow back.
    this.palette = ['transparent', `--${hue}-0`, `--${hue}-1`, `--${hue}-2`];
    this.noiseA = valueNoise(s ^ 0x9e3779b9);
    this.noiseB = valueNoise(s ^ 0x517cc1b7);
  }

  /** Move the wipe brush to a position in cells, or lift it with null. */
  setPointer(at: { x: number; y: number } | null): void {
    this.pointer = at;
  }

  resize(cols: number, rows: number): void {
    this.grid = new PixelGrid(cols, rows);
    this.erase = new Float32Array(cols * rows);
    this.brushed = new Uint8Array(cols * rows);
    this.draw();
  }

  /** Runs every frame (the canvas ticks at 60fps) but only redraws at IDLE_FPS while not wiping. */
  update(dt: number): boolean {
    this.time += dt;
    this.sinceDraw += dt;
    this.stepWipe(dt);
    if (!this.wiping && this.sinceDraw < 1 / IDLE_FPS) return false;
    this.sinceDraw = 0;
    this.draw();
    return true;
  }

  finish(): void {
    this.time = 3;
    this.pointer = null;
    this.erase.fill(0);
    this.wiping = false;
    this.draw();
  }

  /** Decay the erase field and stamp the feathered brush at the pointer. */
  private stepWipe(dt: number): void {
    const { cols, rows } = this.grid;
    const { erase, brushed, pointer } = this;
    let any = false;
    for (let i = 0; i < erase.length; i++) {
      if (erase[i] > 0) {
        erase[i] = Math.max(0, erase[i] - dt * WIPE_REGROW);
        any = true;
      }
    }
    brushed.fill(0);
    if (pointer) {
      // Fully clear inside WIPE_CORE, then a long smooth falloff out to WIPE_RADIUS: a partial erase
      // hides only the cells whose Bayer threshold is below it, so the rim thins out as dither.
      // A little noise wobbles the rim so it is not a perfect circle.
      const reach = WIPE_RADIUS + 2;
      const x0 = Math.max(0, Math.floor(pointer.x - reach));
      const x1 = Math.min(cols - 1, Math.ceil(pointer.x + reach));
      const y0 = Math.max(0, Math.floor(pointer.y - reach));
      const y1 = Math.min(rows - 1, Math.ceil(pointer.y + reach));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d =
            Math.hypot(x - pointer.x, (y - pointer.y) * 1.1) +
            (this.noiseB(x * 0.35, y * 0.35) - 0.5) * 4;
          if (d >= WIPE_RADIUS) continue;
          const f = 1 - smoothstep(WIPE_CORE, WIPE_RADIUS, d);
          const i = y * cols + x;
          erase[i] = Math.max(erase[i], f * f);
          brushed[i] = 1;
          any = true;
        }
      }
    }
    this.wiping = any;
  }

  private draw(): void {
    const { cols, rows, cells } = this.grid;
    const t = this.time;
    // On desktop (>= 140 cols / 560px), let the dither drape down the empty right flank
    // beside the heading and bio; on narrow screens, keep it strictly above the heading.
    const wide = cols >= 140;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const u = x / Math.max(1, cols - 1);

        // How far down (in rows) the cloud is allowed to reach at horizontal fraction u:
        // - Over "Hi, I'm Ahmet" (left): fades out cleanly before row 22 (heading starts at 24).
        // - Right of "Hi, I'm Ahmet" (u ~ 0.44..0.72): dips gently above the first paragraph (row 40).
        // - Far right margin (u > 0.76): drapes down beside the bio paragraphs.
        let reach = 21;
        if (wide) {
          reach += smoothstep(0.38, 0.56, u) * 14;
          reach += smoothstep(0.72, 0.88, u) * (rows - 36);
        }

        const progress = y / Math.max(1, reach);
        if (progress >= 1) {
          cells[y * cols + x] = 0;
          continue;
        }

        const fade = Math.pow(1 - progress, 1.6);
        const n1 = this.noiseA(x * 0.045 + t * 0.035, y * 0.075 - t * 0.018);
        const n2 = this.noiseB(x * 0.11 - t * 0.02, y * 0.13 + t * 0.012);
        const v = (n1 * 0.72 + n2 * 0.28 - 0.15) * 1.15 * fade;

        const s = Math.max(0, Math.min(1, v)) * 2;
        const base = Math.floor(s);
        let c = Math.min(2, base + (s - base > bayer(x, y) ? 1 : 0));

        // Faint 8×8 coordinate dots, strictly inside the same wrap-around envelope.
        if (
          c === 0 &&
          (x & 7) === 0 &&
          (y & 7) === 0 &&
          fade > 0.25 &&
          bayer(x >> 3, y >> 3) < fade * 0.85
        ) {
          c = 1;
        }

        // Wipe: hidden while the erase is above this cell's threshold. Once the brush has moved on,
        // the regrowth front glints one tone brighter.
        const i = y * cols + x;
        const e = this.erase[i];
        if (c && e > 0) {
          const th = bayer(x, y);
          if (e > th) c = 0;
          else if (!this.brushed[i] && e > 0.02 && e > th - 0.12) c += 1;
        }
        cells[i] = c;
      }
    }
  }
}
