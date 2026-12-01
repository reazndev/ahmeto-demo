import { bayer, mulberry32, valueNoise } from '@shared/pixel';

export interface StonePalette {
  id: string;
  label: string;
  light: string;
  mid: string;
  shadow: string;
  deep: string;
}

export interface TraitOption {
  id: string;
  label: string;
}

export interface PebbleTraits {
  stone: StonePalette;
  eyes: TraitOption;
  face: TraitOption;
  topper: TraitOption;
  prop: TraitOption;
  backdrop: TraitOption;
}

export const STONES: readonly StonePalette[] = [
  {
    id: 'slate',
    label: 'River Slate',
    light: '#c2cbd8',
    mid: '#9aa6b8',
    shadow: '#6c778a',
    deep: '#39404d',
  },
  {
    id: 'moss',
    label: 'Moss Stone',
    light: '#b4cbb8',
    mid: '#86a78c',
    shadow: '#56745c',
    deep: '#2c3f30',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    light: '#6d727e',
    mid: '#4d515c',
    shadow: '#31343c',
    deep: '#1a1c21',
  },
  {
    id: 'sandstone',
    label: 'Sandstone',
    light: '#d8ceb9',
    mid: '#b5a68e',
    shadow: '#82745e',
    deep: '#473e31',
  },
  {
    id: 'quartz',
    label: 'Frost Quartz',
    light: '#dde5ee',
    mid: '#b6c3d1',
    shadow: '#8392a4',
    deep: '#495462',
  },
  {
    id: 'basalt',
    label: 'Dusk Basalt',
    light: '#9ea5bd',
    mid: '#777f99',
    shadow: '#51586e',
    deep: '#2b303f',
  },
];

export const EYES: readonly TraitOption[] = [
  { id: 'dot', label: 'Curious' },
  { id: 'happy', label: 'Happy' },
  { id: 'sleepy', label: 'Cozy' },
  { id: 'sparkle', label: 'Starry' },
  { id: 'wink', label: 'Wink' },
  { id: 'focused', label: 'Focused' },
  { id: 'chill', label: 'Chill' },
];

export const FACES: readonly TraitOption[] = [
  { id: 'none', label: 'Bare' },
  { id: 'specs', label: 'Round Specs' },
  { id: 'shades', label: 'Pixel Shades' },
  { id: 'blush', label: 'Rosy Blush' },
  { id: 'monocle', label: 'Monocle' },
  { id: 'bandaid', label: 'Band-Aid' },
];

export const TOPPERS: readonly TraitOption[] = [
  { id: 'sprout', label: 'Sprout' },
  { id: 'twin-leaf', label: 'Twin Leaves' },
  { id: 'blossom', label: 'Bud' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'crown', label: 'Crown' },
  { id: 'antenna', label: 'Antenna' },
  { id: 'wizard', label: 'Wizard Hat' },
  { id: 'halo', label: 'Halo' },
];

export const PROPS: readonly TraitOption[] = [
  { id: 'none', label: 'Vibing' },
  { id: 'laptop', label: 'Laptop' },
  { id: 'book', label: 'Book' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'lock', label: 'Padlock' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'flag', label: 'Swiss Flag' },
];

export const BACKDROPS: readonly TraitOption[] = [
  { id: 'canopy', label: 'Canopy' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'stars', label: 'Starfield' },
  { id: 'horizon', label: 'Horizon' },
  { id: 'waves', label: 'Waves' },
];

function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)];
}

/** Deterministically roll a full NFT-style Pebble trait combination from a seed. */
export function rollTraits(seed: number): PebbleTraits {
  const rng = mulberry32(seed >>> 0);
  const stone = pick(STONES, rng);
  const eyes = pick(EYES, rng);
  // Slight bias toward having a fun accessory/prop so most cards feel collectible.
  const face = rng() < 0.25 ? FACES[0] : pick(FACES.slice(1), rng);
  const topper = pick(TOPPERS, rng);
  const prop = rng() < 0.2 ? PROPS[0] : pick(PROPS.slice(1), rng);
  const backdrop = pick(BACKDROPS, rng);
  return { stone, eyes, face, topper, prop, backdrop };
}

/** Draw a 48×48 pixel-art Pebble with layered traits onto a canvas context. */
export function drawPebbleSprite(
  ctx: CanvasRenderingContext2D,
  traits: PebbleTraits,
  offsetX = 0,
  offsetY = 0,
  scale = 3,
): void {
  const px = (x: number, y: number, color: string, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(offsetX + x * scale, offsetY + y * scale, w * scale, h * scale);
  };

  // Ground shadow (dithered dark oval under Pebble's flat base).
  for (let y = 41; y <= 44; y++) {
    for (let x = 10; x <= 37; x++) {
      const dx = (x - 23.5) / 13.5;
      const dy = (y - 42.5) / 1.8;
      const d = dx * dx + dy * dy;
      if (d < 1 && bayer(x, y) < (1 - d) * 0.85) {
        px(x, y, 'rgba(0, 0, 0, 0.55)');
      }
    }
  }

  // 1. River-stone body silhouette (y = 14..42, widest low around y = 32, flat base, round crown).
  const bodyTop = 14;
  const bodyBot = 42;
  const bodyH = bodyBot - bodyTop;
  const cx = 23.5;

  for (let y = bodyTop; y <= bodyBot; y++) {
    const t = (y - bodyTop) / bodyH; // 0 crown -> 1 base
    // Smooth continuous river-stone silhouette: round crown, widest low (t ~ 0.68), flat base.
    const halfW =
      14 *
      Math.pow(Math.sin(Math.PI * Math.pow(Math.max(0.01, Math.min(0.995, t)), 0.72)), 0.56) *
      (0.82 + 0.24 * t);

    for (let x = 8; x <= 39; x++) {
      const dx = (x - cx) / Math.max(1, halfW);
      if (Math.abs(dx) > 1) continue;

      const edgeDist = 1 - Math.abs(dx);

      // Lighting from upper-right (matching hello-64.png: shadow wraps left & bottom).
      const nx = dx;
      const ny = (t - 0.42) * 1.45;
      const nz = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, nx * nx * 0.65 + ny * ny * 0.35)));
      const light = nx * 0.48 - ny * 0.38 + nz * 0.72; // ~0.1..1.25

      let color = traits.stone.light;
      if (t > 0.92 || (edgeDist < 0.14 && nx < -0.2)) {
        color = traits.stone.deep;
      } else if (light < 0.48) {
        color = bayer(x, y) < (0.48 - light) * 3.5 ? traits.stone.deep : traits.stone.shadow;
      } else if (light < 0.72) {
        color = bayer(x, y) < (0.72 - light) * 4.2 ? traits.stone.shadow : traits.stone.mid;
      } else if (light < 0.94) {
        color = bayer(x, y) < (0.94 - light) * 4.5 ? traits.stone.mid : traits.stone.light;
      }

      // Soft green screen-glow dither on Pebble's belly when holding laptop or terminal!
      if (
        (traits.prop.id === 'laptop' || traits.prop.id === 'terminal') &&
        y >= 22 &&
        y <= 38 &&
        x >= 16 &&
        x <= 32
      ) {
        const gdx = (x - 24) / 8;
        const gdy = (y - 31) / 8;
        const gd = gdx * gdx + gdy * gdy;
        if (gd < 1 && bayer(x, y) < (1 - gd) * 0.55) {
          color = '#75af7d';
        }
      }

      px(x, y, color);
    }
  }

  // 2. Topper / Sprout (sits on crown around x = 23, y = 4..15).
  drawTopper(px, traits.topper.id);

  // 3. Eyes (around y = 23..26, left x = 19, right x = 27).
  // If wearing Pixel Shades, shades sit over the eyes.
  if (traits.face.id !== 'shades') {
    drawEyes(px, traits.eyes.id, traits.stone.id === 'obsidian');
  }

  // 4. Face accessory.
  drawFaceAccessory(px, traits.face.id);

  // 5. Held prop (lower-right / bottom-center).
  drawProp(px, traits.prop.id);
}

type PxFn = (x: number, y: number, color: string, w?: number, h?: number) => void;

function drawTopper(px: PxFn, id: string): void {
  const leafDark = '#4e8356';
  const leafMid = '#75af7d';
  const leafHi = '#b7dcbb';

  switch (id) {
    case 'sprout':
      // Classic single sage leaf tilting up-right (like hello-64.png).
      px(23, 13, leafDark, 1, 2);
      px(22, 12, leafDark, 1, 1);
      px(23, 10, leafMid, 3, 3);
      px(24, 8, leafMid, 3, 3);
      px(25, 7, leafHi, 2, 2);
      px(24, 11, leafDark, 1, 1);
      break;

    case 'twin-leaf':
      px(23, 12, leafDark, 2, 3);
      // Left leaf
      px(19, 9, leafMid, 4, 3);
      px(18, 8, leafHi, 2, 2);
      px(20, 11, leafDark, 2, 1);
      // Right leaf
      px(25, 9, leafMid, 4, 3);
      px(28, 8, leafHi, 2, 2);
      px(26, 11, leafDark, 2, 1);
      break;

    case 'blossom':
      px(23, 11, leafDark, 1, 4);
      px(20, 12, leafMid, 3, 2);
      px(24, 12, leafMid, 3, 2);
      // Tiny pale blossom bud on top
      px(22, 7, '#b7dcbb', 3, 4);
      px(21, 8, '#85c08d', 5, 2);
      px(23, 8, '#eff0f2', 1, 2);
      break;

    case 'beanie':
      // Ribbed charcoal + sage beanie hugging crown
      px(14, 14, '#222325', 20, 3);
      px(15, 11, '#31343c', 18, 3);
      px(17, 9, '#31343c', 14, 2);
      px(21, 7, '#85c08d', 6, 2); // pom-pom
      px(22, 6, '#b7dcbb', 4, 1);
      // Sage stripe & ribbed cuff dots
      px(14, 15, '#4e8356', 20, 1);
      for (let x = 15; x <= 32; x += 3) px(x, 16, '#444547', 1, 1);
      break;

    case 'crown':
      px(18, 12, '#b79b55', 12, 3);
      px(18, 9, '#e1cfa5', 2, 3);
      px(23, 8, '#e1cfa5', 2, 4);
      px(28, 9, '#e1cfa5', 2, 3);
      px(19, 13, '#85c08d', 1, 1);
      px(23, 13, '#85c08d', 2, 1);
      px(28, 13, '#85c08d', 1, 1);
      break;

    case 'antenna':
      px(23, 13, '#727376', 2, 2);
      px(23, 7, '#abacaf', 1, 6);
      px(22, 5, '#85c08d', 3, 3);
      px(23, 6, '#eff0f2', 1, 1);
      // Tiny signal arcs
      px(19, 5, '#4e8356', 1, 2);
      px(27, 5, '#4e8356', 1, 2);
      break;

    case 'wizard':
      px(12, 14, '#222325', 24, 2);
      px(16, 12, '#31343c', 16, 2);
      px(18, 9, '#31343c', 12, 3);
      px(20, 7, '#31343c', 8, 2);
      px(22, 5, '#31343c', 5, 2);
      px(25, 4, '#31343c', 3, 2);
      px(16, 13, '#85c08d', 16, 1); // sage hatband
      break;

    case 'halo':
      // Classic tiny sprout + floating halo ring above
      px(23, 12, leafDark, 1, 3);
      px(24, 11, leafMid, 2, 2);
      px(17, 6, '#b7dcbb', 14, 1);
      px(16, 7, '#85c08d', 2, 1);
      px(30, 7, '#85c08d', 2, 1);
      px(17, 8, '#85c08d', 14, 1);
      break;
  }
}

function drawEyes(px: PxFn, id: string, darkBody: boolean): void {
  const ink = darkBody ? '#eff0f2' : '#14161a';
  const glint = darkBody ? '#85c08d' : '#eff0f2';

  switch (id) {
    case 'dot':
      px(19, 23, ink, 2, 3);
      px(27, 23, ink, 2, 3);
      break;

    case 'happy':
      // ^ ^ arches like hello-64.png
      px(18, 25, ink, 1, 1);
      px(19, 24, ink, 1, 1);
      px(20, 23, ink, 1, 1);
      px(21, 24, ink, 1, 1);
      px(22, 25, ink, 1, 1);

      px(26, 25, ink, 1, 1);
      px(27, 24, ink, 1, 1);
      px(28, 23, ink, 1, 1);
      px(29, 24, ink, 1, 1);
      px(30, 25, ink, 1, 1);
      break;

    case 'sleepy':
      px(18, 24, ink, 4, 1);
      px(26, 24, ink, 4, 1);
      break;

    case 'sparkle':
      px(18, 22, ink, 3, 4);
      px(19, 23, glint, 1, 1);
      px(27, 22, ink, 3, 4);
      px(28, 23, glint, 1, 1);
      break;

    case 'wink':
      px(19, 23, ink, 2, 3);
      px(26, 24, ink, 1, 1);
      px(27, 23, ink, 2, 1);
      px(29, 24, ink, 1, 1);
      break;

    case 'focused':
      px(18, 23, ink, 2, 1);
      px(20, 24, ink, 1, 1);
      px(18, 25, ink, 2, 1);

      px(28, 23, ink, 2, 1);
      px(27, 24, ink, 1, 1);
      px(28, 25, ink, 2, 1);
      break;

    case 'chill':
      px(18, 23, ink, 4, 1);
      px(19, 24, ink, 2, 2);
      px(26, 23, ink, 4, 1);
      px(27, 24, ink, 2, 2);
      break;
  }
}

function drawFaceAccessory(px: PxFn, id: string): void {
  switch (id) {
    case 'none':
      break;

    case 'specs': {
      // Tiny round pixel reading glasses (like learning-64.png)
      const rim = '#2a2d34';
      px(17, 21, rim, 5, 1);
      px(17, 27, rim, 5, 1);
      px(16, 22, rim, 1, 5);
      px(22, 22, rim, 1, 5);

      px(23, 24, rim, 2, 1); // bridge

      px(26, 21, rim, 5, 1);
      px(26, 27, rim, 5, 1);
      px(25, 22, rim, 1, 5);
      px(31, 22, rim, 1, 5);
      break;
    }

    case 'shades':
      px(15, 22, '#101012', 18, 1);
      px(16, 23, '#101012', 7, 4);
      px(25, 23, '#101012', 7, 4);
      px(17, 24, '#85c08d', 2, 1); // sage reflection glint
      px(26, 24, '#85c08d', 2, 1);
      break;

    case 'blush':
      px(14, 27, '#e59799', 3, 2);
      px(31, 27, '#e59799', 3, 2);
      break;

    case 'monocle':
      px(26, 21, '#c9ac66', 5, 1);
      px(26, 27, '#c9ac66', 5, 1);
      px(25, 22, '#c9ac66', 1, 5);
      px(31, 22, '#c9ac66', 1, 5);
      px(32, 27, '#8a712f', 1, 5); // chain
      break;

    case 'bandaid':
      px(30, 27, '#e1cfa5', 4, 2);
      px(31, 27, '#c9ac66', 2, 2);
      break;
  }
}

function drawProp(px: PxFn, id: string): void {
  switch (id) {
    case 'none':
      break;

    case 'laptop':
      // Sleek dark laptop tilted in front-right (like projects-64.png)
      px(26, 33, '#31343c', 12, 8);
      px(27, 34, '#444547', 10, 6);
      px(24, 40, '#727376', 15, 2);
      px(31, 36, '#85c08d', 2, 2); // little logo glow
      break;

    case 'book':
      // Open pixel book held in front (like learning-64.png)
      px(15, 31, '#8a712f', 18, 9);
      px(16, 32, '#e1cfa5', 7, 7);
      px(25, 32, '#e1cfa5', 7, 7);
      px(23, 32, '#5d4b1a', 2, 7); // spine
      // Tiny text lines
      px(17, 34, '#8a712f', 5, 1);
      px(17, 36, '#8a712f', 4, 1);
      px(26, 34, '#8a712f', 5, 1);
      px(26, 36, '#8a712f', 4, 1);
      break;

    case 'coffee':
      // Cozy mug on the right with steam wisps
      px(31, 34, '#eff0f2', 7, 7);
      px(32, 35, '#5d4b1a', 5, 2);
      px(38, 35, '#eff0f2', 2, 4); // handle
      px(38, 36, '#101012', 1, 2);
      px(33, 30, '#85c08d', 1, 2); // steam
      px(35, 29, '#85c08d', 1, 2);
      break;

    case 'lock':
      // Cybersecurity padlock badge
      px(30, 31, '#abacaf', 6, 4);
      px(31, 32, '#101012', 4, 3);
      px(29, 34, '#4e8356', 8, 7);
      px(30, 35, '#85c08d', 6, 5);
      px(32, 37, '#101012', 2, 2);
      break;

    case 'terminal':
      px(27, 32, '#222325', 12, 9);
      px(28, 33, '#101012', 10, 7);
      // >_ prompt in sage green
      px(29, 35, '#85c08d', 1, 1);
      px(30, 36, '#85c08d', 1, 1);
      px(29, 37, '#85c08d', 1, 1);
      px(32, 37, '#eff0f2', 3, 1);
      break;

    case 'flag':
      // Tiny waving Swiss flag
      px(33, 27, '#abacaf', 1, 15);
      px(34, 27, '#da291c', 8, 7);
      px(37, 28, '#eff0f2', 2, 5);
      px(35, 30, '#eff0f2', 6, 1);
      break;
  }
}

/** Paint one of the 5 Charcoal + Sage Green Bayer-dithered card backdrops onto a canvas. */
export function drawCardBackdrop(
  ctx: CanvasRenderingContext2D,
  backdropId: string,
  seed: number,
  width: number,
  height: number,
  cell = 4,
): void {
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const dot = Math.max(1, cell - 1);
  const ramp = ['', '#1d3421', '#315837', '#4e8356'];
  const nA = valueNoise((seed ^ 0x9e3779b9) >>> 0);
  const nB = valueNoise((seed ^ 0x517cc1b7) >>> 0);
  const rng = mulberry32((seed ^ 0x85ebca6b) >>> 0);

  // Subtle star positions if backdrop is starfield
  const stars = new Set<number>();
  if (backdropId === 'stars') {
    for (let i = 0; i < 42; i++) {
      stars.add(Math.floor(rng() * rows) * cols + Math.floor(rng() * cols));
    }
  }

  for (let y = 0; y < rows; y++) {
    const vNorm = y / Math.max(1, rows - 1);
    for (let x = 0; x < cols; x++) {
      const uNorm = x / Math.max(1, cols - 1);
      let c = 0;

      if (backdropId === 'canopy') {
        const fade = Math.pow(1 - vNorm, 1.45);
        const n = nA(x * 0.06, y * 0.08) * 0.7 + nB(x * 0.13, y * 0.15) * 0.3;
        const val = (n - 0.16) * 1.25 * fade;
        const s = Math.max(0, Math.min(1, val)) * 3;
        c = Math.min(3, Math.floor(s) + (s - Math.floor(s) > bayer(x, y) ? 1 : 0));
      } else if (backdropId === 'circuit') {
        const n = nA(x * 0.07, y * 0.09);
        const val = (n - 0.35) * 0.75;
        const s = Math.max(0, Math.min(1, val)) * 2;
        c = Math.min(2, Math.floor(s) + (s - Math.floor(s) > bayer(x, y) ? 1 : 0));
        if (c === 0 && (x & 7) === 0 && (y & 7) === 0) c = 1;
        if (y === Math.floor(rows * 0.28) && (x & 3) === 0 && uNorm > 0.45) c = 2;
      } else if (backdropId === 'stars') {
        if (stars.has(y * cols + x)) {
          c = (x + y) % 3 === 0 ? 3 : 2;
        } else if ((x & 7) === 0 && (y & 7) === 0 && nA(x * 0.05, y * 0.05) > 0.55) {
          c = 1;
        }
      } else if (backdropId === 'horizon') {
        const fade = Math.pow(vNorm, 1.7);
        const n = nA(x * 0.05, y * 0.08);
        const val = (n * 0.55 + 0.35) * fade;
        const s = Math.max(0, Math.min(1, val)) * 2.5;
        c = Math.min(3, Math.floor(s) + (s - Math.floor(s) > bayer(x, y) ? 1 : 0));
      } else {
        // waves
        const wave = Math.sin(uNorm * 8 + vNorm * 3.5) * 0.5 + 0.5;
        const val = wave * (0.65 - Math.abs(vNorm - 0.5)) * 1.1;
        const s = Math.max(0, Math.min(1, val)) * 2.4;
        c = Math.min(2, Math.floor(s) + (s - Math.floor(s) > bayer(x, y) ? 1 : 0));
      }

      if (c > 0) {
        ctx.fillStyle = ramp[c];
        ctx.fillRect(x * cell, y * cell, dot, dot);
      }
    }
  }
}
