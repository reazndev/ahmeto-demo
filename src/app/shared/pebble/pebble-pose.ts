// Everything about Pebble that does not need three.js: the palette, the frame (how many art-pixels,
// where the ground is) and the pose timeline of every state. Kept framework-free and pure so it can
// be unit-tested and used before the 3D chunk has loaded.

export const PEBBLE_STATES = ['idle', 'loading', 'happy', 'sleeping', 'thinking'] as const;
export type PebbleState = (typeof PEBBLE_STATES)[number];

/** The only colours Pebble is ever drawn in (design/mascot/HANDOFF-3d-agent.md). */
export const PEBBLE_PALETTE = [
  '#303847', // 0 body darkest / contact shadow
  '#4a5465', // 1 body deep shadow
  '#616c7c', // 2 body shadow
  '#788692', // 3 body mid-shadow
  '#91a1ab', // 4 body mid
  '#acb8c9', // 5 body light
  '#bcc8da', // 6 body highlight
  '#101012', // 7 eyes
  '#85c08d', // 8 leaf
  '#6a9e72', // 9 leaf shadow / stem
] as const;

/** Palette indices by role. */
export const INK = {
  darkest: 0,
  shadow: 2,
  midShadow: 3,
  mid: 4,
  light: 5,
  highlight: 6,
  eye: 7,
  leaf: 8,
  leafShadow: 9,
} as const;

// --- Frame -------------------------------------------------------------------------------------

/** The low-resolution canvas Pebble is drawn on. Sizes are in art-pixels. */
export interface PebbleFrame {
  /** Width and height of the square canvas. */
  grid: number;
  /** Height of the body (without the leaf). */
  bodyPx: number;
  /** Distance from the bottom edge up to the ground line. */
  baseline: number;
}

/** Reference density: at `pixelSize` 5 the body is 100 art-pixels tall. */
export const MIN_PIXEL_SIZE = 5;
export const MAX_PIXEL_SIZE = 24;
const REFERENCE_BODY = 500; // body height in the 1024px reference image

export const clampPixelSize = (pixelSize: number) =>
  Math.min(MAX_PIXEL_SIZE, Math.max(MIN_PIXEL_SIZE, pixelSize || MIN_PIXEL_SIZE));

/**
 * The frame of the live component: 1.6 body heights square, which leaves room for the leaf, the
 * jump, the sparkles and the zzz. `pixelSize` is in reference pixels (5 = 100 art-pixels tall,
 * 8 and 10 are the coarser variants) and can only go coarser.
 */
export function heroFrame(pixelSize: number): PebbleFrame {
  const bodyPx = REFERENCE_BODY / clampPixelSize(pixelSize);
  const grid = Math.round(bodyPx * 1.6);
  return { grid, bodyPx, baseline: Math.round(grid * 0.125) };
}

/** A tight frame for small sprites (64, 48, 24 px). */
export function spriteFrame(size: number): PebbleFrame {
  return { grid: size, bodyPx: size * 0.68, baseline: Math.max(1, Math.round(size * 0.07)) };
}

/** The tightest frame: the logo only, for favicons. */
export function iconFrame(size: number): PebbleFrame {
  return { grid: size, bodyPx: size * 0.78, baseline: size >= 32 ? 2 : 1 };
}

// --- Pose --------------------------------------------------------------------------------------

export type EyeShape = 'open' | 'closed' | 'focus' | 'happy' | 'sleep' | 'sad';

/** One frame of Pebble. Lengths are in body heights, angles in radians. */
export interface PebblePose {
  /** Height of the base above the ground. */
  lift: number;
  /** Vertical scale; the width compensates so the volume stays the same. */
  stretch: number;
  yaw: number;
  pitch: number;
  /** Sideways tip around the base. */
  roll: number;
  /** Angle of the leaf blade above the horizontal. */
  leafAngle: number;
  /** Rotation of the leaf around the stem (the propeller). */
  leafSpin: number;
  /** Rotation of the blade around its own long axis: 0 faces the viewer, more lies flat. */
  leafTwist: number;
  /** Size of the second blade, 0 to 1. Only the propeller has one. */
  leafTwin: number;
  leafScale: number;
  eyes: EyeShape;
  /** Contact shadow under a jump, 0 to 1. */
  shadow: number;
  /** Progress of the sparkle burst, 0 to 1, or -1 for none. */
  sparkle: number;
  /** Progress of the zzz loop, 0 to 1, or -1 for none. */
  zzz: number;
  cursor: boolean;
}

const TAU = Math.PI * 2;
const REST_LEAF = 0.6;

const rest = (): PebblePose => ({
  lift: 0,
  stretch: 1,
  yaw: 0,
  pitch: 0,
  roll: 0,
  leafAngle: REST_LEAF,
  leafSpin: 0,
  leafTwist: 0,
  leafTwin: 0,
  leafScale: 1,
  eyes: 'open',
  shadow: 0,
  sparkle: -1,
  zzz: -1,
  cursor: false,
});

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
/** Progress of `v` through [from, to], clamped to 0..1. */
const span = (v: number, from: number, to: number) => clamp01((v - from) / (to - from));

// Blinks come every 3 to 6 seconds. A fixed list keeps every frame reproducible.
const BLINK_GAPS = [3.4, 5.1, 4.2, 3.0, 5.8, 3.7, 4.6];
const BLINK_CYCLE = BLINK_GAPS.reduce((sum, gap) => sum + gap, 0);
const BLINK_LENGTH = 0.13;

export function isBlinking(t: number): boolean {
  let at = ((t % BLINK_CYCLE) + BLINK_CYCLE) % BLINK_CYCLE;
  for (const gap of BLINK_GAPS) {
    if (at < gap) return at > gap - BLINK_LENGTH;
    at -= gap;
  }
  return false;
}

export const HAPPY_CYCLE = 1.8;
const JUMP_HEIGHT = 0.15;

/** The pose of `state`, `t` seconds after it started. */
export function pebblePose(state: PebbleState, t: number): PebblePose {
  const pose = rest();

  switch (state) {
    case 'idle': {
      // Slow bob, about three seconds, with a leaf that trails slightly behind it.
      const bob = Math.sin((t / 3) * TAU);
      pose.lift = 0.014 * (1 + bob);
      pose.stretch = 1 + 0.008 * Math.sin((t / 3) * TAU - 1.2);
      pose.leafAngle = REST_LEAF + 0.05 * Math.sin((t / 3) * TAU - 0.9);
      if (isBlinking(t)) pose.eyes = 'closed';
      break;
    }

    case 'loading': {
      pose.eyes = 'focus';
      pose.leafSpin = t * TAU * 1.5;
      pose.leafAngle = 0.2;
      pose.leafTwist = 1.05;
      pose.leafTwin = 1;
      pose.stretch = 1 + 0.01 * Math.sin(t * TAU * 1.5);
      pose.lift = 0.008;
      break;
    }

    case 'happy': {
      const u = ((t % HAPPY_CYCLE) + HAPPY_CYCLE) % HAPPY_CYCLE;
      pose.eyes = 'happy';
      pose.leafScale = 1.12;
      let leaf = 1.0;

      if (u < 0.16) {
        // Anticipation: squash down.
        pose.stretch = lerp(1, 0.86, ease(u / 0.16));
        leaf -= 0.25 * ease(u / 0.16);
      } else if (u < 0.24) {
        // Launch: stretch up while still on the ground.
        pose.stretch = lerp(0.86, 1.14, ease(span(u, 0.16, 0.24)));
      } else if (u < 0.74) {
        const p = span(u, 0.24, 0.74);
        pose.lift = JUMP_HEIGHT * 4 * p * (1 - p);
        pose.stretch = lerp(1.0, p < 0.5 ? 1.14 : 1.07, Math.abs(2 * p - 1) ** 1.5);
        leaf += 0.3 * (2 * p - 1); // trails the body: back on the way up, up on the way down
      } else if (u < 0.84) {
        // Landing: squash.
        pose.stretch = lerp(1.07, 0.89, ease(span(u, 0.74, 0.84)));
        leaf += 0.3 * (1 - span(u, 0.74, 0.84));
      } else {
        // Settle with one soft overshoot.
        const p = span(u, 0.84, 1.3);
        pose.stretch = 1 - 0.11 * Math.cos(p * TAU * 1.25) * (1 - p) ** 2;
        leaf -= 0.2 * Math.sin(p * TAU) * (1 - p);
      }

      pose.leafAngle = leaf;
      pose.shadow = clamp01(pose.lift / JUMP_HEIGHT);
      pose.sparkle = u >= 0.2 && u < 1.5 ? span(u, 0.2, 1.5) : -1;
      break;
    }

    case 'sleeping': {
      const breath = Math.sin((t / 4) * TAU);
      pose.eyes = 'sleep';
      pose.roll = -0.1;
      pose.lift = 0.02; // tipping digs the far edge of the base in; lift it back onto the ground
      pose.stretch = 1 + 0.022 * breath;
      pose.leafAngle = -0.22 + 0.03 * breath;
      pose.zzz = (((t / 3.2) % 1) + 1) % 1;
      break;
    }

    case 'thinking': {
      pose.yaw = 0.5;
      pose.pitch = -0.05;
      pose.lift = 0.008 * (1 + Math.sin((t / 3.4) * TAU));
      pose.leafAngle = REST_LEAF + 0.04 * Math.sin((t / 3.4) * TAU - 0.9);
      pose.cursor = Math.floor(t / 0.53) % 2 === 0;
      break;
    }
  }

  return pose;
}

/** A good still of each state, for reduced motion, sprites and posters. */
export const STATIC_TIME: Record<PebbleState, number> = {
  idle: 0.75,
  loading: 0.07,
  happy: 0.6,
  sleeping: 2.5,
  thinking: 0.1,
};

/** Blend two poses; the discrete parts (eyes, overlays) switch over at the start. */
export function mixPose(from: PebblePose, to: PebblePose, k: number): PebblePose {
  if (k >= 1) return to;
  const e = ease(clamp01(k));
  return {
    ...to,
    lift: lerp(from.lift, to.lift, e),
    stretch: lerp(from.stretch, to.stretch, e),
    yaw: lerp(from.yaw, to.yaw, e),
    pitch: lerp(from.pitch, to.pitch, e),
    roll: lerp(from.roll, to.roll, e),
    leafAngle: lerp(from.leafAngle, to.leafAngle, e),
    // Unwind a spinning leaf the short way instead of replaying every turn.
    leafSpin: lerp(from.leafSpin % TAU, to.leafSpin, e),
    leafTwist: lerp(from.leafTwist, to.leafTwist, e),
    leafTwin: lerp(from.leafTwin, to.leafTwin, e),
    leafScale: lerp(from.leafScale, to.leafScale, e),
    shadow: lerp(from.shadow, to.shadow, e),
  };
}
