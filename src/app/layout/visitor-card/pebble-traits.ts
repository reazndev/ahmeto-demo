import { HatId, TrinketId } from '@shared/pebble/companion-pose';
import { PEBBLE_PALETTE } from '@shared/pebble/pebble-pose';
import { bayer, mulberry32, valueNoise } from '@shared/pixel';

// The traits of a visitor's Pebble. Each one maps onto the real 3D Pebble (pebble-art.ts): a stone
// finish recolours the body's seven tones, a hat goes on the crown, an item is one of the
// companion's props (with the pose it is held in), a mood sets the eyes and their extras.

export interface TraitOption<Id extends string = string> {
  id: Id;
  label: string;
}

export interface StoneTrait extends TraitOption {
  /** The body's seven tones, darkest to highlight. */
  tones: readonly string[];
}

export type ItemId = 'none' | 'laptop' | 'book' | 'flag' | 'sign' | 'can' | TrinketId;
// No sad or crying faces: a visitor card should be a happy thing.
export type MoodId =
  'curious' | 'happy' | 'focused' | 'sleepy' | 'starry' | 'zen' | 'bouncy' | 'cheeky';

export interface PebbleTraits {
  stone: StoneTrait;
  hat: TraitOption<HatId | 'none'>;
  item: TraitOption<ItemId>;
  mood: TraitOption<MoodId>;
  glasses: boolean;
}

export const STONES: readonly StoneTrait[] = [
  { id: 'granite', label: 'Granite', tones: PEBBLE_PALETTE.slice(0, 7) },
  {
    id: 'sandstone',
    label: 'Sandstone',
    tones: ['#3d342b', '#56493b', '#6f5f4c', '#89765f', '#a38f74', '#bfab8d', '#d3c3a6'],
  },
  {
    id: 'moss',
    label: 'Moss Stone',
    tones: ['#27332a', '#36473a', '#47604c', '#5a7a60', '#6f9475', '#8cae90', '#a6c4a8'],
  },
  {
    id: 'quartz',
    label: 'Frost Quartz',
    tones: ['#3a4452', '#4f5b6c', '#667487', '#7f8fa3', '#9aabbe', '#b7c6d6', '#cfdbe7'],
  },
  {
    id: 'basalt',
    label: 'Dusk Basalt',
    tones: ['#23263a', '#2f3349', '#3d425b', '#4f5570', '#646b88', '#7d84a1', '#969db8'],
  },
  {
    id: 'rose',
    label: 'Rose Quartz',
    tones: ['#3d2f36', '#56414b', '#715662', '#8c6d7a', '#a68693', '#c1a2ad', '#d6bcc5'],
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    tones: ['#16171b', '#1f2126', '#292c33', '#353943', '#454a56', '#5a606e', '#727a8a'],
  },
  {
    id: 'terracotta',
    label: 'Terracotta',
    tones: ['#3a2219', '#552f22', '#71402d', '#8d533b', '#a8694d', '#c38563', '#d6a183'],
  },
  {
    id: 'jade',
    label: 'Jade',
    tones: ['#1c3330', '#244540', '#2e5a53', '#3b7168', '#4d8a7f', '#68a698', '#8ac0b2'],
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    tones: ['#2a2238', '#3a2f4e', '#4c3e66', '#604f80', '#776699', '#9381b3', '#ae9fca'],
  },
];

export const HAT_TRAITS: readonly TraitOption<HatId | 'none'>[] = [
  { id: 'none', label: 'None' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'cap', label: 'Cap' },
  { id: 'crown', label: 'Crown' },
  { id: 'wizard', label: 'Wizard Hat' },
  { id: 'tophat', label: 'Top Hat' },
  { id: 'party', label: 'Party Hat' },
  { id: 'halo', label: 'Halo' },
  { id: 'gradcap', label: 'Grad Cap' },
  { id: 'chef', label: 'Chef Hat' },
  { id: 'viking', label: 'Viking Helmet' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'flowers', label: 'Flower Crown' },
  { id: 'bow', label: 'Bow' },
];

export const ITEMS: readonly TraitOption<ItemId>[] = [
  { id: 'none', label: 'Waving' },
  { id: 'laptop', label: 'Laptop' },
  { id: 'book', label: 'Book' },
  { id: 'flag', label: 'Swiss Flag' },
  { id: 'sign', label: 'Merge Sign' },
  { id: 'can', label: 'Watering Can' },
  { id: 'balloon', label: 'Balloon' },
  { id: 'duck', label: 'Rubber Duck' },
  { id: 'mug', label: 'Coffee' },
  { id: 'cactus', label: 'Cactus' },
];

export const MOODS: readonly TraitOption<MoodId>[] = [
  { id: 'curious', label: 'Curious' },
  { id: 'happy', label: 'Happy' },
  { id: 'focused', label: 'Focused' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'starry', label: 'Starstruck' },
  { id: 'zen', label: 'Zen' },
  { id: 'bouncy', label: 'Bouncy' },
  { id: 'cheeky', label: 'Cheeky' },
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

/** Deterministically roll a full trait combination from a seed. */
export function rollTraits(seed: number): PebbleTraits {
  const rng = mulberry32(seed >>> 0);
  const stone = pick(STONES, rng);
  // Most Pebbles get a hat and hold something, so most cards feel collectible.
  const hat = rng() < 0.15 ? HAT_TRAITS[0] : pick(HAT_TRAITS.slice(1), rng);
  const item = rng() < 0.15 ? ITEMS[0] : pick(ITEMS.slice(1), rng);
  const mood = pick(MOODS, rng);
  // The book comes with its reading glasses anyway.
  const glasses = item.id === 'book' || rng() < 0.2;
  return { stone, hat, item, mood, glasses };
}

/**
 * The backdrop for a browser: which of the five patterns, from its own seed (not the card's), so
 * the background stays the same through every reroll.
 */
export function backdropFor(seed: number): TraitOption {
  return pick(BACKDROPS, mulberry32((seed ^ 0x2545f491) >>> 0));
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
