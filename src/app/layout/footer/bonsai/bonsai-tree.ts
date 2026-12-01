import { Rng, bayer, int, mulberry32, range, valueNoise } from '@shared/pixel';

/*
 * Bonsai generator.
 *
 * Inspired by cbonsai, which grows a tree by walking branches one random step at a time and
 * scattering leaf characters at the ends. That's charming but scraggly, so this version keeps the
 * recursive "branch spawns shoots" idea and adds structure:
 *   - branches are curves with an angle, length and taper, not random walks;
 *   - children alternate sides and lean towards horizontal, like trained bonsai;
 *   - foliage is a few solid pads (lit from the top-left, dithered at the edges),
 *     not single scattered leaves.
 * Everything comes from one seed, so the same seed always gives the same tree.
 *
 * Output is every painted cell plus the time (seconds) at which it appears, sorted by time,
 * so animating growth is just "reveal cells up to now".
 */

/** Palette indices. Keep in sync with BONSAI_PALETTE. */
export const SAKURA = 1; // 1..5, dark to light
export const BARK = 6; // 6..8, dark to light
const POT_DARK = 9;
const POT = 10;
const POT_LIGHT = 11;
const SOIL = 12;

export const BONSAI_PALETTE = [
  'transparent',
  '--green-0',
  '--green-1',
  '--green-2',
  '--green-3',
  '--green-4',
  '--bark-0',
  '--bark-1',
  '--bark-2',
  '--gray-1',
  '--gray-2',
  '--gray-3',
  '--bark-0',
] as const;

export const LAYER_BARK = 1;
export const LAYER_LEAF = 2;

export interface BonsaiTree {
  cols: number;
  rows: number;
  /** Static cells: pot, soil and floor. */
  ground: Uint8Array;
  /** Per column, the row a falling petal comes to rest on. */
  surface: Int16Array;
  /** Growing cells, sorted by time. */
  cells: Int32Array;
  colors: Uint8Array;
  layers: Uint8Array;
  times: Float32Array;
  /** Leaf cells only, sorted by time (petals spawn from these). */
  leaves: Int32Array;
  leafTimes: Float32Array;
}

interface Branch {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  depth: number;
  t: number;
}

interface Pad {
  x: number;
  y: number;
  rx: number;
  ry: number;
  t: number;
}

const MAX_DEPTH = 3;
/** Base length (cells, at scale 1) that main branches are sized from. */
const REACH = 40;
const STEP = 0.5; // cells per growth step
/** Share of the growth time spent on trunk and branches; foliage gets the rest. */
const BARK_SHARE = 0.28;
/** Wood grows bottom-up, but each cell may lag by up to this many cells: a ragged, ~6-row front. */
const BARK_JITTER = 6;

/** `center` is where the pot sits, as a share of the width (0.5 = middle). */
export function generateBonsai(
  cols: number,
  rows: number,
  seed: number,
  duration: number,
  center = 0.5,
) {
  // Size the tree to the space, then shrink until it fits.
  let scale = Math.max(0.4, Math.min(rows / 68, cols / 130, 1.25));
  for (let attempt = 0; attempt < 8; attempt++, scale *= 0.9) {
    const tree = tryGenerate(cols, rows, seed, scale, duration, center);
    if (tree) return tree;
  }
  return tryGenerate(cols, rows, seed, scale, duration, center, true)!;
}

function tryGenerate(
  cols: number,
  rows: number,
  seed: number,
  s: number,
  duration: number,
  center: number,
  force = false,
): BonsaiTree | null {
  const rng = mulberry32(seed);
  const noise = valueNoise(seed ^ 0x9e3779b9);
  const n = cols * rows;
  const floorY = rows - 1;
  const cx = Math.floor(cols * center);

  // --- Ground: pot and soil (the floor is the bottom edge itself, not drawn) ---
  const ground = new Uint8Array(n);

  const potHalf = Math.max(6, Math.round(16 * s));
  const potH = Math.max(4, Math.round(7 * s));
  const potTop = floorY - potH + 1; // pot feet stand on the last row
  for (let k = 0; k < potH; k++) {
    const y = potTop + k;
    const half =
      k === 0 ? potHalf + 2 : k === 1 ? potHalf + 1 : potHalf - Math.round((k - 2) * 0.6);
    for (let x = cx - half; x <= cx + half; x++) {
      if (x < 0 || x >= cols) continue;
      const fromCenter = x - cx;
      let color =
        k === 0 ? POT_LIGHT : k === 1 ? POT_DARK : fromCenter > half * 0.45 ? POT_DARK : POT;
      if (k === potH - 1) {
        // Little feet at both ends, gap in the middle.
        if (Math.abs(fromCenter) < half - 3) continue;
        color = POT_DARK;
      }
      ground[y * cols + x] = color;
    }
  }
  // Solid soil row: an even surface, so petals slide over it smoothly.
  for (let x = cx - potHalf + 1; x <= cx + potHalf - 1; x++) {
    ground[(potTop - 1) * cols + x] = SOIL;
  }

  const surface = new Int16Array(cols);
  for (let x = 0; x < cols; x++) {
    let y = 0;
    while (y < rows && ground[y * cols + x] === 0) y++;
    surface[x] = y - 1;
  }

  // --- Branches --------------------------------------------------------------------------
  const barkColor = new Uint8Array(n);
  const barkTime = new Float32Array(n).fill(Infinity);
  const pads: Pad[] = [];
  let outOfBounds = false;

  const stamp = (px: number, py: number, r: number, dx: number, dy: number, t: number) => {
    const r2 = r * r + 0.25;
    for (let y = Math.floor(py - r); y <= Math.ceil(py + r); y++) {
      for (let x = Math.floor(px - r); x <= Math.ceil(px + r); x++) {
        const ox = x + 0.5 - px;
        const oy = y + 0.5 - py;
        if (ox * ox + oy * oy > r2) continue;
        if (x < 0 || y < 0 || x >= cols || y >= rows) {
          outOfBounds = true;
          continue;
        }
        // The pot is in front of the trunk: wood stops at the rim, so the root flare sits in it.
        if (y >= potTop) continue;
        const i = y * cols + x;
        if (t >= barkTime[i]) continue;
        // Light from the top-left: the side facing right of the growth direction is in shadow.
        const side = r < 1 ? 0 : (ox * -dy + oy * dx) / r;
        let shade = side > 0.3 ? 0 : side < -0.4 ? 2 : 1;
        if (shade === 1 && noise(x * 0.6, y * 1.4) > 0.7) shade = 0; // bark texture
        barkTime[i] = t;
        barkColor[i] = BARK + shade;
      }
    }
  };

  const available = potTop - 2;
  const queue: Branch[] = [
    {
      x: cx + range(rng, -2, 2) * s,
      y: potTop - 1,
      angle: -Math.PI / 2 + range(rng, -0.25, 0.25),
      length: available * range(rng, 0.42, 0.5),
      width: Math.max(3, 6 * s),
      depth: 0,
      t: 0,
    },
  ];

  while (queue.length) {
    const b = queue.pop()!;
    const steps = Math.max(2, Math.ceil(b.length / STEP));
    const trunk = b.depth === 0;

    // Gentle S-curve; the trunk gets the strongest one.
    const amp = trunk ? range(rng, 0.3, 0.55) : range(rng, 0.1, 0.25);
    const freq = (trunk ? range(rng, 1.3, 1.8) : range(rng, 0.6, 1.1)) * Math.PI;
    const phase = rng() < 0.5 ? 0 : Math.PI;

    const children = planChildren(rng, b.depth);
    let next = 0;
    let x = b.x;
    let y = b.y;
    let a = b.angle;

    for (let k = 0; k <= steps; k++) {
      const f = k / steps;
      a = b.angle + amp * (Math.sin(freq * f + phase) - Math.sin(phase));
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      x += dx * STEP;
      y += dy * STEP;

      let w = b.width * (1 - 0.45 * f);
      if (trunk) w *= 1 + 0.9 * Math.pow(1 - f, 6); // root flare (nebari)
      const t = b.t + k * STEP;
      stamp(x, y, Math.max(0.5, w / 2), dx, dy, t);

      while (next < children.length && f >= children[next].at) {
        const side = children[next].side;
        const spread = trunk ? range(rng, 0.75, 1.1) : range(rng, 0.45, 0.8);
        const horizontal = side > 0 ? 0 : -Math.PI;
        let angle = a + side * spread;
        angle += (horizontal - angle) * (trunk ? 0.25 : 0.15); // lean out, bonsai style
        angle = Math.min(-0.12, Math.max(-Math.PI + 0.12, angle)); // never droop below level
        queue.push({
          x,
          y,
          angle,
          // Main branches use a fixed reach, not the trunk length, so a shorter trunk
          // doesn't shrink the canopy.
          length: (trunk ? REACH * s : b.length) * range(rng, 0.55, 0.75) * (1 - f * 0.35),
          width: w * 0.6,
          depth: b.depth + 1,
          t,
        });
        next++;
      }
    }

    // Foliage pad at every branch end (including the trunk apex).
    const base = trunk ? 13 : b.depth === 1 ? 10 : b.depth === 2 ? 8.5 : 7;
    const rx = base * s * range(rng, 0.9, 1.12) * (children.length ? 0.85 : 1);
    const ry = rx * range(rng, 0.48, 0.58);
    pads.push({ x, y: y - ry * 0.25, rx, ry, t: b.t + steps * STEP });
  }

  // --- Foliage ---------------------------------------------------------------------------
  const density = new Float32Array(n);
  const light = new Float32Array(n);
  const leafTime = new Float32Array(n).fill(Infinity);

  // Timeline: wood grows in the first part, then each pad fills outwards from its branch tip.
  let barkEnd = 0;
  for (let i = 0; i < n; i++) {
    if (barkTime[i] === Infinity) continue;
    barkTime[i] += rng() * BARK_JITTER;
    barkEnd = Math.max(barkEnd, barkTime[i]);
  }
  const toSeconds = barkEnd > 0 ? (duration * BARK_SHARE) / barkEnd : 0;
  const padSeconds = duration * (1 - BARK_SHARE);

  // Back to front: higher pads sit behind, so each lower pad's lit top edge overlaps the one
  // behind it. That edge is what separates the pads instead of one flat blob.
  pads.sort((p, q) => p.y - q.y);
  for (const p of pads) {
    for (let y = Math.floor(p.y - p.ry * 1.3); y <= Math.ceil(p.y + p.ry * 1.3); y++) {
      for (let x = Math.floor(p.x - p.rx * 1.3); x <= Math.ceil(p.x + p.rx * 1.3); x++) {
        const dx = (x + 0.5 - p.x) / p.rx;
        const dy = (y + 0.5 - p.y) / p.ry;
        const lump = noise(x * 0.2 + p.x, y * 0.3) - 0.5;
        const d2 = dx * dx + dy * dy;
        const f = 1 - d2 + lump * 0.5;
        if (f <= 0) continue;
        if (x < 0 || y < 0 || x >= cols || y >= rows) {
          if (f > 0.25) outOfBounds = true;
          continue;
        }
        const i = y * cols + x;
        if (f > 0.18 || f > density[i]) {
          // Top-left light, dark underside; the rim is a touch darker for a soft outline.
          light[i] = 0.5 - dy * 0.5 - dx * 0.14 + lump * 0.25 - (f < 0.3 ? 0.12 : 0);
        }
        density[i] = Math.max(density[i], f);
        const spread = Math.min(1, Math.sqrt(d2) / 1.25 + rng() * 0.12);
        leafTime[i] = Math.min(leafTime[i], p.t * toSeconds + spread * padSeconds);
      }
    }
  }

  if (outOfBounds && !force) return null;

  // --- Collect + sort ------------------------------------------------------------------
  const ids: number[] = [];
  const colorOf = new Uint8Array(n);
  const layerOf = new Uint8Array(n);
  const timeOf = new Float32Array(n);
  const leafIds: number[] = [];

  for (let i = 0; i < n; i++) {
    if (barkTime[i] !== Infinity) {
      ids.push(i);
      colorOf[i] = barkColor[i];
      layerOf[i] = LAYER_BARK;
      timeOf[i] = barkTime[i] * toSeconds;
    }
    if (density[i] <= 0) continue;
    const x = i % cols;
    const y = (i / cols) | 0;
    const threshold = bayer(x, y);
    if (density[i] < threshold * 0.5) continue; // dithered, airy edges; solid core
    const level = Math.floor((light[i] + (threshold - 0.5) * 0.3) * 5);
    if (barkTime[i] === Infinity) ids.push(i);
    colorOf[i] = SAKURA + Math.min(4, Math.max(0, level));
    layerOf[i] = LAYER_LEAF;
    timeOf[i] = leafTime[i];
    leafIds.push(i);
  }

  ids.sort((p, q) => timeOf[p] - timeOf[q]);
  leafIds.sort((p, q) => timeOf[p] - timeOf[q]);

  return {
    cols,
    rows,
    ground,
    surface,
    cells: Int32Array.from(ids),
    colors: Uint8Array.from(ids, (i) => colorOf[i]),
    layers: Uint8Array.from(ids, (i) => layerOf[i]),
    times: Float32Array.from(ids, (i) => timeOf[i]),
    leaves: Int32Array.from(leafIds),
    leafTimes: Float32Array.from(leafIds, (i) => timeOf[i]),
  };
}

/** Where along a branch (0..1) children sprout, and to which side. */
function planChildren(rng: Rng, depth: number): { at: number; side: number }[] {
  if (depth >= MAX_DEPTH) return [];
  const count = depth === 0 ? int(rng, 3, 4) : depth === 1 ? int(rng, 2, 3) : int(rng, 1, 2);
  const [from, to] = depth === 0 ? [0.42, 0.9] : [0.35, 0.85];
  let side = rng() < 0.5 ? -1 : 1;
  return Array.from({ length: count }, (_, k) => {
    const at = from + ((to - from) * (k + 0.5)) / count + range(rng, -0.05, 0.05);
    side = -side;
    return { at, side };
  });
}
