// The hand-pixelled details of the props: the cross on the flag, the glyphs on the cubes, the merge
// symbol, the droplets, the wave marks and the glasses. Like the eyes they are stamped into the
// overlay grid as whole art-pixels in exact palette colours, so they stay crisp at every density.
// The renderer says where each one goes (pebble-renderer.ts projects the 3D anchors); the eyes
// are stamped after all of this and always end up on top.

import { EXTRA_INK } from './companion-pose';
import { EyeAnchor, PebbleOverlay, eyeSize } from './pebble-overlay';
import { INK } from './pebble-pose';

export type MarkKind = 'cross' | 'braces' | 'prompt' | 'hash' | 'merge' | 'drops' | 'wave';

/** One detail to stamp, already projected onto the canvas. */
export interface Mark {
  kind: MarkKind;
  /** Centre of the mark in art-pixels from the top-left corner. */
  x: number;
  y: number;
  /**
   * Size of what the mark sits on, in art-pixels: the edge of the flag, the cube face or the sign.
   * For the droplets it is how far they fall; for the wave marks it is the body height.
   */
  px: number;
  /** Seconds into the clip, for the marks that move. */
  t: number;
}

type Bitmap = readonly string[];

// --- Glyphs --------------------------------------------------------------------------------------

// Each glyph in three sizes: for a cube face of 14 art-pixels or more, of 7 or more, and smaller.
const BRACES: readonly Bitmap[] = [
  [
    '..###.###..',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '##.......##',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '..###.###..',
  ],
  ['.#.#.', '.#.#.', '#...#', '.#.#.', '.#.#.'],
  ['#.#', '...', '#.#'],
];

const PROMPT: readonly Bitmap[] = [
  [
    '##........',
    '.##.......',
    '..##......',
    '.##.......',
    '##..######',
    '....######',
  ],
  ['#....', '.#...', '#.###'],
  ['#..', '.##'],
];

const HASH: readonly Bitmap[] = [
  [
    '..##..##..',
    '..##..##..',
    '##########',
    '##########',
    '..##..##..',
    '..##..##..',
    '##########',
    '##########',
    '..##..##..',
    '..##..##..',
  ],
  ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'],
  ['#.#', '.#.', '#.#'],
];

// Git's branch-and-merge symbol: a trunk between two nodes, and a branch that joins it.
const MERGE: readonly Bitmap[] = [
  [
    '.###.........',
    '##.##........',
    '##.##........',
    '.###....###..',
    '.##....##.##.',
    '.##....##.##.',
    '.##.....###..',
    '.##.....##...',
    '.##....##....',
    '.##...##.....',
    '.##.###......',
    '.####........',
    '.##..........',
    '.###.........',
    '##.##........',
    '##.##........',
    '.###.........',
  ],
  ['##.....', '##...##', '.#...##', '.#...#.', '.#..#..', '.###...', '.#.....', '##.....', '##.....'],
  ['#..', '#.#', '##.', '#..', '#..'],
];

const tier = (bitmaps: readonly Bitmap[], px: number, large: number, small: number, tiny: number) =>
  px >= large ? bitmaps[0] : px >= small ? bitmaps[1] : px >= tiny ? bitmaps[2] : null;

/** The glyph on a cube face (or the merge symbol on the sign) for a surface of `px` art-pixels. */
export function glyphBitmap(kind: MarkKind, px: number): Bitmap | null {
  switch (kind) {
    case 'braces':
      return tier(BRACES, px, 14, 7, 4.5);
    case 'prompt':
      return tier(PROMPT, px, 14, 7, 4.5);
    case 'hash':
      return tier(HASH, px, 14, 7, 4.5);
    case 'merge':
      return tier(MERGE, px, 24, 11, 6);
    default:
      return null;
  }
}

/** The Swiss cross for a flag of `px` art-pixels: arms a sixth longer than they are wide. */
export function swissCross(px: number): string[] {
  // On a flag of three or four pixels the cross is one white pixel in the middle.
  if (px < 4.5) return ['#'];
  const thick = Math.max(1, Math.round(px * 0.19));
  const arm = Math.max(1, Math.round(px * 0.22));
  const size = thick + 2 * arm;
  const inBar = (v: number) => v >= arm && v < arm + thick;
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => (inBar(x) || inBar(y) ? '#' : '.')).join(''),
  );
}

// --- Glasses -------------------------------------------------------------------------------------

/** Diameter of one round lens for a body of `bodyPx`, always odd so it centres on a pixel. */
export function lensSize(bodyPx: number): number {
  const d = Math.round(bodyPx * 0.19);
  return d % 2 ? d : d - 1;
}

function ring(d: number): string[] {
  const c = (d - 1) / 2;
  const thick = d >= 13 ? 1.5 : 1.05;
  return Array.from({ length: d }, (_, y) =>
    Array.from({ length: d }, (_, x) => {
      const r = Math.hypot(x - c, y - c);
      return r <= d / 2 + 0.05 && r > d / 2 - thick ? '#' : '.';
    }).join(''),
  );
}

/**
 * Round glasses around the two eye anchors. Skipped when the canvas is too small for a lens to
 * leave the eye inside it visible, or when an eye is turned away.
 */
export function drawGlasses(overlay: PebbleOverlay, bodyPx: number, eyes: readonly EyeAnchor[]) {
  const [left, right] = eyes;
  if (!left.visible || !right.visible) return;
  const d = lensSize(bodyPx);
  const gap = Math.round(right.x) - Math.round(left.x) - d;
  if (d < eyeSize(bodyPx) + 3 || gap < 1) return;

  const bitmap = ring(d);
  const half = (d - 1) / 2;
  const y = Math.round((left.y + right.y) / 2);
  for (const eye of eyes) overlay.stamp(bitmap, Math.round(eye.x) - half, y - half, INK.eye);
  // The bridge between the lenses, and a short temple on the outer side of each.
  for (let x = Math.round(left.x) + half + 1; x < Math.round(right.x) - half; x++) {
    overlay.set(x, y - 1, INK.eye);
  }
  const temple = Math.max(1, Math.round(d * 0.3));
  for (let k = 1; k <= temple; k++) {
    overlay.set(Math.round(left.x) - half - k, y - 1 - Math.floor(k / 3), INK.eye);
    overlay.set(Math.round(right.x) + half + k, y - 1 - Math.floor(k / 3), INK.eye);
  }
}

// --- Droplets and wave marks -----------------------------------------------------------------------

const DROPS = 6;
/** Seconds a droplet takes from the spout to the ground. */
const DROP_FALL = 0.9;

function drawDrops(overlay: PebbleOverlay, mark: Mark, bodyPx: number): void {
  const long = bodyPx >= 70;
  const count = bodyPx >= 28 ? DROPS : 3;
  for (let i = 0; i < count; i++) {
    // Evenly spaced in time, a little scattered sideways: a thin, steady pour.
    const phase = (((mark.t / DROP_FALL + i / count) % 1) + 1) % 1;
    const spread = ((i * 7) % 5) - 2;
    const x = Math.round(mark.x + (spread * bodyPx) / 90 - phase * bodyPx * 0.03);
    const y = Math.round(mark.y + phase * phase * mark.px);
    const ink = i % 2 ? INK.highlight : INK.mid;
    overlay.set(x, y, ink);
    if (long) overlay.set(x, y + 1, ink);
  }
}

function drawWave(overlay: PebbleOverlay, mark: Mark): void {
  const bodyPx = mark.px;
  if (bodyPx < 28) return;
  // Two or three short strokes beside the leaf, flickering in step with the swing.
  const on = Math.floor(mark.t * 12) % 2 === 0;
  const unit = Math.max(1, Math.round(bodyPx / 50));
  const strokes = bodyPx >= 70 ? 3 : 2;
  for (let i = 0; i < strokes; i++) {
    if (!on && i === strokes - 1) continue;
    const length = (2 + i) * unit;
    const x0 = Math.round(mark.x + (3 + i * 2.5) * unit);
    const y0 = Math.round(mark.y + (2 - i) * unit);
    for (let k = 0; k < length; k++) {
      // Each stroke leans a little, like the leaf it follows.
      const x = x0 + Math.floor(k / (2 * unit));
      for (let w = 0; w < unit; w++) overlay.set(x + w, y0 - k, i === 1 ? INK.light : INK.mid);
    }
  }
}

// --- Everything --------------------------------------------------------------------------------------

const GLYPH_INK: Partial<Record<MarkKind, number>> = {
  braces: INK.eye,
  prompt: INK.eye,
  hash: INK.eye,
  merge: INK.leafShadow,
};

/** Stamp every mark of this frame. Call it before the eyes are stamped. */
export function drawMarks(overlay: PebbleOverlay, bodyPx: number, marks: readonly Mark[]): void {
  for (const mark of marks) {
    if (mark.kind === 'drops') {
      drawDrops(overlay, mark, bodyPx);
      continue;
    }
    if (mark.kind === 'wave') {
      drawWave(overlay, mark);
      continue;
    }
    const bitmap =
      mark.kind === 'cross'
        ? mark.px >= 2.5
          ? swissCross(mark.px)
          : null
        : glyphBitmap(mark.kind, mark.px);
    if (!bitmap) continue;
    const x = Math.round(mark.x - bitmap[0].length / 2);
    const y = Math.round(mark.y - bitmap.length / 2);
    overlay.stamp(bitmap, x, y, mark.kind === 'cross' ? EXTRA_INK.white : GLYPH_INK[mark.kind]!);
  }
}

// --- Tears -------------------------------------------------------------------------------------

/**
 * Crying: a stream runs down from the outer corner of each eye. It grows to full length over
 * the first moments, then keeps flowing (the pattern moves down one art-pixel at a time). A white
 * core with darker edges, so it reads on the light stone. Call it before the eyes are stamped.
 */
export function drawTears(
  overlay: PebbleOverlay,
  bodyPx: number,
  eyes: readonly EyeAnchor[],
  t: number,
): void {
  if (t < 0 || bodyPx < 20) return;
  const d = eyeSize(bodyPx);
  const full = Math.max(3, Math.round(bodyPx * 0.16));
  const length = Math.round(full * Math.min(1, t / 0.5));
  const wide = d >= 4;
  const flow = Math.floor(t * 10);
  eyes.forEach((eye, i) => {
    if (!eye.visible) return;
    const out = i === 0 ? -1 : 1;
    // Just under the outer corner of the eye.
    const x = Math.round(eye.x + out * Math.floor(d / 2));
    const top = Math.round(eye.y + d / 2);
    for (let k = 0; k < length; k++) {
      const y = top + k;
      // Every few pixels a lighter gap travels down: the water flowing.
      const gap = (k - flow) % 4 === 0;
      overlay.set(x, y, gap ? INK.highlight : EXTRA_INK.white);
      if (wide) overlay.set(x - out, y, gap ? EXTRA_INK.white : INK.highlight);
      overlay.set(x + out, y, INK.midShadow);
      if (wide) overlay.set(x - out * 2, y, INK.midShadow);
    }
    // A round drop at the end.
    const end = top + length;
    if (length >= full) {
      overlay.set(x, end, EXTRA_INK.white);
      if (wide) overlay.set(x - out, end, EXTRA_INK.white);
      overlay.set(x, end + 1, INK.midShadow);
      if (wide) overlay.set(x - out, end + 1, INK.midShadow);
    }
  });
}
