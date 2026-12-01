import {
  CompanionPose,
  SECTION_STILL,
  SectionState,
  sectionPose,
} from '@shared/pebble/companion-pose';
import { PebbleFrame } from '@shared/pebble/pebble-pose';
import type { PebbleRenderer } from '@shared/pebble/pebble-renderer';
import { TrinketId } from '@shared/pebble/companion-pose';
import { ItemId, MoodId, PebbleTraits } from './pebble-traits';

// The visitor card's Pebble: the real 3D Pebble, through the same renderer and pixel shader as
// the companion, with art-pixels the same size on the page (2 CSS px). It is drawn once per trait
// combination into a small canvas of art-pixels, which the card scales up by whole pixels.
//
// Every Pebble fills the card's height: it is measured once (hat, leaf, props, sparkles and all),
// then drawn again with as many art-pixels as fit, and centred so the gap above it matches the
// gap below. A tall hat means a slightly smaller Pebble; the pixels stay the same size.

/** Size of the art, in art-pixels: the left part of the card, its full height (576 / 4). */
export const ART_W = 140;
export const ART_H = 144;
/** Empty art-pixels above and below the Pebble, and the widest it may get. */
const MARGIN = 14;
const MAX_W = ART_W - 8;

// A roomy square frame to draw into, so Pebble and everything around it always fits before cropping.
const GRID = 288;
const BASELINE = 48;
const MEASURE_BODY = 72; // the companion's own size
const frameAt = (bodyPx: number): PebbleFrame => ({ grid: GRID, bodyPx, baseline: BASELINE });

/** Each item is one of the companion's section states: the prop and the pose it is held in. */
const ITEM_STATE: Record<ItemId, SectionState> = {
  none: 'hello',
  laptop: 'projects',
  book: 'learning',
  flag: 'about',
  sign: 'oss',
  can: 'footer',
  // Trinkets sit beside Pebble (pebble-trinkets.ts): the plain pose, without the wave.
  balloon: 'hello',
  duck: 'hello',
  mug: 'hello',
  cactus: 'hello',
};

const TRINKET_ITEMS: readonly ItemId[] = ['balloon', 'duck', 'mug', 'cactus'];

function applyMood(pose: CompanionPose, mood: MoodId): void {
  switch (mood) {
    case 'curious':
      pose.eyes = 'open';
      pose.held.gaze = [0.2, -0.25];
      break;
    case 'happy':
      pose.eyes = 'happy';
      break;
    case 'focused':
      pose.eyes = 'focus';
      break;
    case 'sleepy':
      pose.eyes = 'sleep';
      pose.zzz = 0.5;
      break;
    case 'starry':
      pose.eyes = 'happy';
      pose.sparkle = 0.4;
      break;
    case 'zen':
      pose.eyes = 'closed';
      break;
    case 'bouncy':
      // Caught mid-hop: off the ground, a little stretched, the shadow left behind.
      pose.eyes = 'happy';
      pose.lift += 0.09;
      pose.stretch *= 1.05;
      pose.shadow = 1;
      break;
    case 'cheeky':
      pose.eyes = 'happy';
      pose.yaw += 0.4;
      pose.roll -= 0.06;
      break;
  }
}

/** The pose for a set of traits: the item's section still, then the hat, mood and glasses. */
export function visitorPose(traits: PebbleTraits): CompanionPose {
  const state = ITEM_STATE[traits.item.id];
  const pose = sectionPose(state, SECTION_STILL[state]);
  pose.held.hat = traits.hat.id === 'none' ? null : traits.hat.id;
  const item = traits.item.id;
  if (TRINKET_ITEMS.includes(item)) {
    pose.held.trinket = item as TrinketId;
    pose.held.wave = -1;
    // Holding the balloon's string: the leaf reaches up and out.
    if (item === 'balloon') pose.leafAngle = 0.85;
  }
  applyMood(pose, traits.mood.id);
  if (traits.glasses) pose.held.glasses = true;
  return pose;
}

interface Stage {
  canvas: HTMLCanvasElement;
  renderer: PebbleRenderer;
}

// One renderer for every card, made on first use: browsers allow only a few WebGL contexts.
let stage: Promise<Stage | null> | undefined;
const cache = new Map<string, HTMLCanvasElement>();

function getStage(): Promise<Stage | null> {
  stage ??= (async () => {
    try {
      const { PebbleRenderer, PEBBLE_CONTEXT } = await import('@shared/pebble/pebble-renderer');
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', PEBBLE_CONTEXT);
      if (!context) return null;
      const renderer = new PebbleRenderer(canvas, context);
      renderer.setFrame(frameAt(MEASURE_BODY));
      return { canvas, renderer };
    } catch {
      return null;
    }
  })();
  return stage;
}

/** The bounding box of everything drawn on the stage's canvas, in art-pixels. */
function measure(ready: Stage): { x: number; y: number; w: number; h: number } | null {
  const scratch = (measureCanvas ??= document.createElement('canvas'));
  scratch.width = GRID;
  scratch.height = GRID;
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, GRID, GRID);
  ctx.drawImage(ready.canvas, 0, 0);
  const alpha = ctx.getImageData(0, 0, GRID, GRID).data;
  let x0 = GRID,
    y0 = GRID,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!alpha[(y * GRID + x) * 4 + 3]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
let measureCanvas: HTMLCanvasElement | undefined;

/**
 * The Pebble of `traits` as an ART_W x ART_H canvas of art-pixels (transparent around it), filling
 * the height with MARGIN above and below. `null` without WebGL. Cached per trait combination.
 */
export async function renderPebbleArt(traits: PebbleTraits): Promise<HTMLCanvasElement | null> {
  const key = [
    traits.stone.id,
    traits.hat.id,
    traits.item.id,
    traits.mood.id,
    traits.glasses,
  ].join();
  const hit = cache.get(key);
  if (hit) return hit;

  const ready = await getStage();
  if (!ready) return null;
  const pose = visitorPose(traits);
  ready.renderer.setBodyTones(traits.stone.tones);

  // 1. Draw at the companion's size and measure it.
  ready.renderer.setFrame(frameAt(MEASURE_BODY));
  ready.renderer.render(pose);
  const first = measure(ready);
  if (!first) return null;

  // 2. Draw again as big as fits: the height between the margins, and not too wide.
  const fit = Math.min((ART_H - 2 * MARGIN) / first.h, MAX_W / first.w);
  const bodyPx = Math.max(48, Math.min(120, Math.floor(MEASURE_BODY * fit)));
  ready.renderer.setFrame(frameAt(bodyPx));
  ready.renderer.render(visitorPose(traits));
  const box = measure(ready) ?? first;

  // 3. Crop around it: centred across, and the same gap above as below.
  const sx = Math.round(box.x + box.w / 2 - ART_W / 2);
  const sy = Math.round(box.y + box.h / 2 - ART_H / 2);
  const art = document.createElement('canvas');
  art.width = ART_W;
  art.height = ART_H;
  art.getContext('2d')!.drawImage(ready.canvas, sx, sy, ART_W, ART_H, 0, 0, ART_W, ART_H);

  if (cache.size > 48) cache.delete(cache.keys().next().value!);
  cache.set(key, art);
  return art;
}

/** The poster of the item's state, for browsers without WebGL. Relative, for the base href. */
export function posterFor(traits: PebbleTraits): string {
  return `pebble/sections/${ITEM_STATE[traits.item.id]}-full.png`;
}
