import { INK, PebbleFrame, PebblePose, EyeShape } from './pebble-pose';

// The parts of Pebble that are drawn pixel by pixel instead of rendered in 3D: the eyes, the
// sparkles, the zzz and the cursor. They are stamped into a grid of palette indices that the
// post-process pass lays over the 3D render, so they are always whole art-pixels in an exact
// palette colour, at every density. That is what keeps the eyes alive at 16px.

/** Where an eye sits on the canvas this frame, in art-pixels from the top-left corner. */
export interface EyeAnchor {
  x: number;
  y: number;
  visible: boolean;
}

/** A grid of `palette index + 1`, row 0 at the top. 0 is empty. */
export class PebbleOverlay {
  readonly cells: Uint8Array;

  constructor(readonly size: number) {
    this.cells = new Uint8Array(size * size);
  }

  clear(): void {
    this.cells.fill(0);
  }

  set(x: number, y: number, ink: number): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.cells[y * this.size + x] = ink + 1;
  }

  /** Stamp a bitmap: `#` is `ink`, `o` is `glint`, anything else is left alone. */
  stamp(rows: readonly string[], x: number, y: number, ink: number, glint: number = ink): void {
    for (let dy = 0; dy < rows.length; dy++) {
      for (let dx = 0; dx < rows[dy].length; dx++) {
        const cell = rows[dy][dx];
        if (cell === '#') this.set(x + dx, y + dy, ink);
        else if (cell === 'o') this.set(x + dx, y + dy, glint);
      }
    }
  }
}

// --- Eyes --------------------------------------------------------------------------------------

/** Eye diameter in art-pixels: 5 at the reference density, never less than 1. */
export const eyeSize = (bodyPx: number) =>
  Math.min(6, Math.max(bodyPx >= 22 ? 2 : 1, Math.round(bodyPx * 0.05)));

const row = (width: number, on: (x: number) => string) =>
  Array.from({ length: width }, (_, x) => on(x)).join('');

function dotEye(d: number): string[] {
  const c = (d - 1) / 2;
  const rows: string[] = [];
  for (let y = 0; y < d; y++) {
    rows.push(
      row(d, (x) => {
        if ((x - c) ** 2 + (y - c) ** 2 > (d / 2) ** 2 + 0.01) return '.';
        // One lighter pixel, upper right, once the eye is big enough to hold it.
        return d >= 4 && x === d - 2 && y === 1 ? 'o' : '#';
      }),
    );
  }
  return rows;
}

/** An arc that opens downwards (`^`); flipped it is the sleeping eye. */
function arcEye(d: number, flip: boolean): string[] {
  const half = Math.max(1, Math.round(d * 0.6));
  const rise = Math.max(1, Math.round(half * 0.7));
  const thick = d >= 5 ? 2 : 1;
  const height = rise + thick;
  const cells = Array.from({ length: height }, () => new Array<string>(half * 2 + 1).fill('.'));
  for (let x = -half; x <= half; x++) {
    const y = Math.round(rise * (Math.abs(x) / half) ** 1.6);
    for (let k = 0; k < thick; k++) cells[y + k][x + half] = '#';
  }
  const rows = cells.map((r) => r.join(''));
  return flip ? rows.reverse() : rows;
}

/** A closed eye: a flat line, or with `slant` a line that dips towards the nose. */
function lineEye(d: number, slant: -1 | 0 | 1): string[] {
  const width = d + 1;
  if (slant === 0 || d < 3) return [row(width, () => '#')];
  const dip = (x: number) => (slant > 0 ? x >= width / 2 : x < width / 2);
  return [row(width, (x) => (dip(x) ? '.' : '#')), row(width, (x) => (dip(x) ? '#' : '.'))];
}

/** A round eye with its outer top cut away by a lid that slopes down outwards: sad, worried. */
function sadEye(d: number, side: -1 | 1): string[] {
  if (d < 3) return lineEye(d, side < 0 ? -1 : 1);
  const eye = dotEye(d);
  return eye.map((cells, y) =>
    [...cells]
      .map((cell, x) => {
        const outer = side < 0 ? (d - 1 - x) / (d - 1) : x / (d - 1);
        return y < d * (0.2 + outer * 0.55) ? '.' : cell;
      })
      .join(''),
  );
}

function eyeBitmap(shape: EyeShape, d: number, side: -1 | 1): string[] {
  switch (shape) {
    case 'open':
      return dotEye(d);
    case 'closed':
      return lineEye(d, 0);
    case 'focus':
      return lineEye(d, side < 0 ? 1 : -1);
    case 'happy':
      return arcEye(d, false);
    case 'sad':
      return sadEye(d, side);
    case 'sleep':
      // A one-pixel arc is a zigzag; at that size a closed eye is just a dash.
      return d < 2 ? lineEye(d, 0) : arcEye(d, true);
  }
}

// --- Sparkles, zzz, cursor ---------------------------------------------------------------------

const PLUS_5 = ['..#..', '..#..', '#####', '..#..', '..#..'];
const PLUS_3 = ['.#.', '###', '.#.'];
const DOT = ['#'];

// [x, y, size (0 dot, 1 small, 2 big), delay]: body heights from the centre of the ground line.
const SPARKLES: readonly (readonly [number, number, number, number])[] = [
  [-0.57, 0.98, 2, 0.0],
  [0.47, 1.1, 2, 0.08],
  [-0.3, 1.31, 1, 0.14],
  [0.38, 1.33, 0, 0.22],
  [0.63, 0.8, 1, 0.28],
  [-0.64, 0.64, 0, 0.34],
];

const Z_6 = ['######', '....#.', '...#..', '..#...', '.#....', '######'];
const Z_5 = ['#####', '...#.', '..#..', '.#...', '#####'];
const Z_4 = ['####', '..#.', '.#..', '####'];
const Z_3 = ['.##', '.#.', '##.']; // three pixels cannot hold the bars and the diagonal: lean it

// [x, y, appears at]: the three z of the sleeping state, smallest first.
const ZZZ: readonly (readonly [number, number, number])[] = [
  [0.4, 0.98, 0.0],
  [0.5, 1.1, 0.22],
  [0.62, 1.24, 0.44],
];

/** Draw every overlay of `pose` into `overlay`. `centerX` and `groundY` are in art-pixels. */
export function drawOverlay(
  overlay: PebbleOverlay,
  frame: PebbleFrame,
  pose: PebblePose,
  eyes: readonly EyeAnchor[],
  /** Draws whatever else belongs under the eyes: the details of the props (companion-overlay.ts). */
  under?: (overlay: PebbleOverlay) => void,
): void {
  overlay.clear();

  const { grid, bodyPx } = frame;
  const centerX = grid / 2;
  const groundY = grid - frame.baseline;
  /** Top-left pixel of a `w`×`h` stamp centred on a point given in body heights, kept on canvas. */
  const place = (x: number, y: number, w: number, h: number): [number, number] => [
    Math.min(grid - w, Math.max(0, Math.round(centerX + x * bodyPx - w / 2))),
    Math.min(grid - h, Math.max(0, Math.round(groundY - y * bodyPx - h / 2))),
  ];

  if (pose.sparkle >= 0) {
    // Coarser canvases get smaller and fewer sparkles, so they stay sparkles and not noise.
    const shrink = bodyPx >= 75 ? 0 : bodyPx >= 35 ? 1 : 2;
    const count = shrink === 2 ? 4 : SPARKLES.length;
    for (const [x, y, size, delay] of SPARKLES.slice(0, count)) {
      const life = (pose.sparkle - delay) / 0.6;
      if (life < 0 || life >= 1) continue;
      // Grow, hold, fade: stepped, like a sprite animation.
      const stage = life < 0.12 ? 0 : life < 0.3 ? 1 : life < 0.65 ? 2 : life < 0.85 ? 1 : 0;
      const level = Math.max(0, Math.min(size, stage) - shrink);
      const bitmap = level === 2 ? PLUS_5 : level === 1 ? PLUS_3 : DOT;
      const [px, py] = place(x, y, bitmap.length, bitmap.length);
      overlay.stamp(bitmap, px, py, life < 0.75 ? INK.leaf : INK.leafShadow);
    }
  }

  if (pose.zzz >= 0 && pose.zzz < 0.86) {
    const small = bodyPx < 60;
    const tiny = bodyPx < 25;
    ZZZ.forEach(([x, y, appears], i) => {
      if (pose.zzz < appears) return;
      const bitmap = tiny ? [null, DOT, Z_4][i] : small ? [DOT, Z_3, Z_4][i] : [Z_4, Z_5, Z_6][i];
      if (!bitmap) return;
      // Drift up one art-pixel at a time.
      const drift = Math.floor((pose.zzz - appears) / 0.14);
      const [px, py] = place(x, y, bitmap[0].length, bitmap.length);
      overlay.stamp(bitmap, px, Math.max(0, py - drift), i === 0 ? INK.mid : INK.light);
    });
  }

  if (pose.cursor) {
    const w = Math.max(1, Math.round(bodyPx * 0.03));
    const h = Math.max(2, Math.round(bodyPx * 0.065));
    const reach = Math.min(0.7, grid / 2 / bodyPx - 0.07);
    const [px, py] = place(reach, 0.4, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) overlay.set(px + x, py + y, INK.leaf);
  }

  under?.(overlay);

  // Eyes last: nothing may ever cover them.
  const d = eyeSize(bodyPx);
  eyes.forEach((eye, i) => {
    if (!eye.visible) return;
    const bitmap = eyeBitmap(pose.eyes, d, i === 0 ? -1 : 1);
    const x = Math.round(eye.x - bitmap[0].length / 2);
    const y = Math.round(eye.y - bitmap.length / 2);
    overlay.stamp(bitmap, x, y, INK.eye, INK.midShadow);
  });
}
