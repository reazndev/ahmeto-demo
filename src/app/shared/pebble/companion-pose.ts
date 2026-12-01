// Pebble as a companion: one state per page section, each with a prop, and the spin-and-swap
// transition between them. Like pebble-pose.ts this is pure (no DOM, no three), so it can be
// unit-tested and used before the 3D chunk has loaded. The spec is design/mascot/companion-plan.md.

import {
  EyeShape,
  PEBBLE_PALETTE,
  PebbleFrame,
  PebblePose,
  clampPixelSize,
  isBlinking,
  mixPose,
} from './pebble-pose';

export const SECTION_STATES = [
  'hello',
  'about',
  'projects',
  'skills',
  'oss',
  'learning',
  'github',
  'footer',
] as const;
export type SectionState = (typeof SECTION_STATES)[number];

export const PROPS = ['flag', 'laptop', 'cubes', 'sign', 'book', 'can', 'chart'] as const;
export type PropId = (typeof PROPS)[number];

/** Hats Pebble can wear (pebble-hats.ts). Only the visitor card puts one on. */
export const HATS = [
  'beanie',
  'cap',
  'crown',
  'wizard',
  'tophat',
  'party',
  'halo',
  'gradcap',
  'chef',
  'viking',
  'headphones',
  'flowers',
  'bow',
] as const;
export type HatId = (typeof HATS)[number];

/** Small things beside Pebble on the visitor card (pebble-trinkets.ts). Never on the companion. */
export const TRINKETS = ['balloon', 'duck', 'mug', 'cactus'] as const;
export type TrinketId = (typeof TRINKETS)[number];

// --- Palette -----------------------------------------------------------------------------------

/**
 * Pebble's ten colours plus the four the props could not do without:
 *
 *   10 red    the Swiss flag
 *   11 white  the cross on the flag and the board of the merge sign (the site's `--ink`)
 *   12 paper  the pages of the book
 *   13 bark   the cover and the text of the book, the trunk of the bonsai
 *
 * Everything else on the props (laptop, cubes, watering can, glasses, droplets) is drawn in
 * Pebble's own greys and greens.
 */
export const COMPANION_PALETTE = [
  ...PEBBLE_PALETTE,
  '#cf4a43', // 10 red
  '#eff0f2', // 11 white
  '#d8c9a4', // 12 paper
  '#8b6b52', // 13 bark
  '#5e4838', // 14 bark in shadow: the far half and the spine of the book's cover
  // The hats of the visitor card (pebble-hats.ts). The companion itself never wears one.
  '#c9ac66', // 15 gold: the crown, the halo, the stars on the wizard hat
  '#9a8047', // 16 gold in shadow
  '#9e3530', // 17 red in shadow: the beanie, the party hat
  '#3d4a75', // 18 night: the wizard hat, the top hat
  '#283152', // 19 night in shadow
  // The contribution squares of `github`, with the leaf's two greens between them: moss, leaf
  // shadow, leaf, mint are GitHub's four levels, darkest to brightest.
  '#4e8356', // 20 moss
  '#b7dcbb', // 21 mint
] as const;

export const EXTRA_INK = {
  red: 10,
  white: 11,
  paper: 12,
  bark: 13,
  barkShade: 14,
  gold: 15,
  goldShade: 16,
  redShade: 17,
  night: 18,
  nightShade: 19,
  moss: 20,
  mint: 21,
} as const;

// --- Frame -------------------------------------------------------------------------------------

/** Edge of the companion canvas in body heights: room for the props beside and above the stone. */
export const COMPANION_SPAN = 2;

/** The companion frame on a canvas of `grid` art-pixels: the stone is half as tall, centred. */
export function companionFrame(grid: number): PebbleFrame {
  return { grid, bodyPx: grid / COMPANION_SPAN, baseline: Math.round(grid * 0.08) };
}

/** The companion frame at a `pixelSize` of the hero view (5 = the stone is 100 art-pixels tall). */
export const companionFrameAt = (pixelSize: number): PebbleFrame =>
  companionFrame(Math.round((500 / clampPixelSize(pixelSize)) * COMPANION_SPAN));

// --- State model ---------------------------------------------------------------------------------

export interface LeafPose {
  /** Angle of the blade above the horizontal. */
  angle: number;
  /** Rotation around the stem: 0 points right, PI points left. */
  spin: number;
  twist: number;
  scale: number;
}

/** The prop and the other things a companion pose carries on top of Pebble's own pose. */
export interface HeldPose {
  prop: PropId | null;
  /** Size of the prop: 0 put away, 1 out. It overshoots while it is pulled out. */
  scale: number;
  /** Where the prop is: 0 tucked behind the body, 1 at its anchor. */
  reach: number;
  /** Seconds into the prop's own clip (flag ripple, juggling, turning pages, droplets). */
  clip: number;
  glasses: boolean;
  /** Where the eyes look, in eye diameters. Reading looks down at the book. */
  gaze: [number, number];
  /** Progress of the wave marks next to the leaf, 0 to 1, or -1 for none. */
  wave: number;
  /** How much the head follows the pointer, 0 to 1. */
  look: number;
  /** The little bonsai under the watering can. Only the lab demo turns it on. */
  bonsai: boolean;
  /**
   * Projects only: 1 = the laptop low in front of Pebble, screen lighting its face (the way in
   * and out), 0 = floating at the right for typing (the default).
   */
  low: number;
  /** Crying: seconds into the tear loop (companion-mood.ts). Unset or negative for none. */
  tears?: number;
  /** A hat on the crown; the leaf grows out of its top. Unset for none (the companion). */
  hat?: HatId | null;
  /** A trinket beside Pebble; a balloon's string runs to the leaf. Unset for none (the companion). */
  trinket?: TrinketId | null;
  /** GitHub poke: the light running along the chart, 0 to 1. Unset or negative for none. */
  streak?: number;
}

export interface CompanionPose extends PebblePose {
  held: HeldPose;
}

/** A section state: what Pebble holds, how it looks, and its own loop over the shared idle. */
export interface SectionDef {
  prop: PropId | null;
  eyes: EyeShape;
  leafPose: LeafPose;
  /** The section's own idle loop, layered on the base idle (bob, blink). `t` is in seconds. */
  idleClip: (pose: CompanionPose, t: number) => void;
}

const TAU = Math.PI * 2;
const REST_LEAF = 0.6;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const span = (v: number, from: number, to: number) => clamp01((v - from) / (to - from));
const wrap = (v: number, length: number) => ((v % length) + length) % length;

// The wave: the leaf swings up and down a few times. Shared by `hello` and the short wave when the
// visitor comes back to the top of the page.
export const WAVE_LENGTH = 1.5;
const HELLO_CYCLE = 3.4;

function applyWave(pose: CompanionPose, w: number): void {
  if (w < 0 || w >= WAVE_LENGTH) return;
  // Swing in and out of the wave instead of snapping into it.
  const envelope = ease(span(w, 0, 0.18)) * (1 - ease(span(w, WAVE_LENGTH - 0.25, WAVE_LENGTH)));
  const swing = 0.74 + 0.42 * Math.sin(w * TAU * 2.4);
  pose.leafAngle = lerp(pose.leafAngle, swing, envelope);
  pose.eyes = 'happy';
  pose.held.wave = w / WAVE_LENGTH;
}

/** Seconds between two cubes passing the leaf while juggling. */
export const JUGGLE_BEAT = 0.55;
/** Seconds between two pages of the book, and how long one takes to turn. */
export const PAGE_EVERY = 4.4;
export const PAGE_TURN = 1.1;

/** Seconds the laptop stays low in front of Pebble on the way in, then how long it takes to rise. */
export const LAPTOP_INTRO = 1.4;
export const LAPTOP_RISE = 0.6;
/** Seconds the laptop takes to come back down in front of the face when Pebble leaves projects. */
export const LAPTOP_OUT = 0.55;

/** Blend the projects pose towards the laptop held low in front, lighting the face. */
function applyLaptopLow(pose: CompanionPose, low: number): void {
  pose.held.low = low;
  if (low <= 0) return;
  // The leaf drapes over the crown towards the laptop; Pebble looks down at the screen.
  pose.leafAngle = lerp(pose.leafAngle, -0.55, low);
  pose.leafSpin = lerp(pose.leafSpin, 0.35, low);
  pose.leafScale = lerp(pose.leafScale, 1.9, low);
  pose.yaw = lerp(pose.yaw, 0.25, low);
  pose.pitch = lerp(pose.pitch, 0.05, low);
  pose.held.look = lerp(pose.held.look, 0.25, low);
  pose.held.gaze = [lerp(pose.held.gaze[0], 0.25, low), lerp(pose.held.gaze[1], 0.35, low)];
}

/** The way out of projects, `w` of `length` seconds in: the laptop comes back down in front. */
function laptopDown(from: CompanionPose, w: number, length: number): CompanionPose {
  const pose: CompanionPose = { ...from, held: { ...from.held, gaze: [...from.held.gaze] } };
  pose.held.clip = from.held.clip + w;
  const k = ease(clamp01(w / length));
  pose.leafAngle = from.leafAngle;
  applyLaptopLow(pose, Math.max(from.held.low, k));
  return pose;
}

// --- GitHub: the little contribution chart ------------------------------------------------------

/**
 * The chart Pebble keeps in `github`: four weeks (columns, oldest first) of three days (rows, top
 * to bottom), each day a level from 0 (no contributions) to 4, as on the page. Pebble fills the
 * newest column day by day, one tap of the leaf per level, then the weeks move one column to the
 * left and an empty week comes in. The weeks it fills are the ones it shows, so the loop has no
 * seam.
 */
export const STREAK_WEEKS: readonly (readonly number[])[] = [
  [2, 4, 1],
  [0, 3, 2],
  [3, 1, 4],
  [1, 2, 0],
];
export const STREAK_DAYS = 3;
/** Seconds for one tap of the leaf, and when in it the leaf hits the square (0 to 1). */
export const STREAK_TAP = 0.72;
export const STREAK_HIT = 0.56;
/** Seconds the leaf hovers over a day without contributions, and the weeks take to move along. */
const STREAK_REST = 0.6;
const STREAK_SHIFT = 0.8;
/** The leaf over each row: angle and scale, so that its tip lands on the newest square. */
const STREAK_LEAF: readonly (readonly [number, number])[] = [
  [0.27, 1.46],
  [-0.12, 1.42],
  [-0.46, 1.57],
];
const STREAK_HOVER = 0.16;

interface StreakStep {
  start: number;
  length: number;
  week: number;
  /** The day it is about; STREAK_DAYS while the weeks move along. */
  day: number;
  /** The level of that day once the step is done. */
  level: number;
  tap: boolean;
}

const STREAK_STEPS: readonly StreakStep[] = (() => {
  const steps: StreakStep[] = [];
  let start = 0;
  const add = (length: number, week: number, day: number, level: number, tap: boolean) => {
    steps.push({ start, length, week, day, level, tap });
    start += length;
  };
  STREAK_WEEKS.forEach((levels, week) => {
    levels.forEach((level, day) => {
      if (level === 0) add(STREAK_REST, week, day, 0, false);
      for (let k = 1; k <= level; k++) add(STREAK_TAP, week, day, k, true);
    });
    add(STREAK_SHIFT, week, STREAK_DAYS, 0, false);
  });
  return steps;
})();
const STREAK_LOOP = STREAK_STEPS.reduce((sum, step) => sum + step.length, 0);

/** Where the chart and the leaf are, `t` seconds into the loop. */
export interface StreakFrame {
  /** The week being filled (an index into STREAK_WEEKS): the right-most column. */
  week: number;
  /** The day being filled, or STREAK_DAYS while the weeks move along. */
  day: number;
  /** The level of that day right now. */
  level: number;
  /** Progress through a tap of the leaf, 0 to 1, or -1 while it only hovers. */
  tap: number;
  /** Seconds since the leaf hit the square of `day` in this tap, or -1 before that. */
  hit: number;
  /** Progress of the weeks moving one column to the left, 0 to 1, or -1. */
  shift: number;
  /** The row the leaf comes from, the one it goes to, and how far it got (0 to 1). */
  fromRow: number;
  toRow: number;
  aim: number;
}

export function streakAt(t: number): StreakFrame {
  const u = wrap(t, STREAK_LOOP);
  let i = 0;
  while (i < STREAK_STEPS.length - 1 && u >= STREAK_STEPS[i + 1].start) i++;
  const step = STREAK_STEPS[i];
  const before = STREAK_STEPS[(i + STREAK_STEPS.length - 1) % STREAK_STEPS.length];
  const p = clamp01((u - step.start) / step.length);
  const row = (s: StreakStep) => (s.day === STREAK_DAYS ? 0 : s.day);
  const struck = step.tap && p >= STREAK_HIT;
  return {
    week: step.week,
    day: step.day,
    level: step.tap && !struck ? step.level - 1 : step.level,
    tap: step.tap ? p : -1,
    hit: struck ? (p - STREAK_HIT) * step.length : -1,
    shift: step.day === STREAK_DAYS ? p : -1,
    fromRow: row(before),
    toRow: row(step),
    aim: ease(step.tap ? span(p, 0, 0.4) : p),
  };
}

/** The leaf over the chart: how far above the square, by the progress of a tap. */
function streakLift(s: StreakFrame): number {
  if (s.shift >= 0) return STREAK_HOVER + 0.12 * Math.sin(Math.PI * s.shift);
  if (s.tap < 0) return STREAK_HOVER;
  const p = s.tap;
  // Up, then a quick strike onto the square, a moment on it, and back to hovering.
  if (p < 0.4) return lerp(STREAK_HOVER, 0.42, ease(p / 0.4));
  if (p < STREAK_HIT) return lerp(0.42, -0.03, span(p, 0.4, STREAK_HIT) ** 2);
  if (p < 0.68) return -0.03;
  return lerp(-0.03, STREAK_HOVER, ease(span(p, 0.68, 1)));
}

export const SECTIONS: Record<SectionState, SectionDef> = {
  // No prop: the leaf waves, pauses, waves again.
  hello: {
    prop: null,
    eyes: 'happy',
    leafPose: { angle: REST_LEAF, spin: 0, twist: 0, scale: 1 },
    idleClip: (pose, t) => applyWave(pose, wrap(t, HELLO_CYCLE)),
  },

  // A tiny Swiss flag on a stick. The leaf holds it out to the right and sways it.
  about: {
    prop: 'flag',
    eyes: 'open',
    leafPose: { angle: 0.24, spin: 0, twist: 0, scale: 1 },
    idleClip: (pose, t) => {
      pose.leafAngle += 0.07 * Math.sin((t / 2.2) * TAU);
    },
  },

  // The laptop sits low in front of Pebble, the screen lighting its face green; Pebble watches
  // the screen and the leaf taps lightly. (`held.low` stays 1; the floating typing position is
  // kept in companion-props.ts but not used.)
  projects: {
    prop: 'laptop',
    eyes: 'open',
    leafPose: { angle: -0.3, spin: -0.5, twist: 0, scale: 1.7 },
    idleClip: (pose, t) => {
      const u = wrap(t, 2.6);
      // Key taps, seven a second for thirteen taps, then a short think with the leaf lifted.
      const tap = u < 13 / 7 ? Math.abs(Math.sin(u * Math.PI * 7)) : 0;
      const rest = ease(span(u, 13 / 7, 2.05)) * (1 - ease(span(u, 2.4, 2.6)));
      // The laptop stays low in front of Pebble, which watches the screen; the leaf taps lightly.
      const low = 1;
      pose.leafAngle += -0.05 * (1 - tap) + 0.05 * rest;
      pose.yaw = 0.35;
      pose.held.look = 0.3;
      pose.held.gaze = [0.2, 0];
      applyLaptopLow(pose, low);
    },
  },

  // Three glyph cubes go round in an arc above the leaf, which flicks each one back up.
  skills: {
    prop: 'cubes',
    eyes: 'open',
    leafPose: { angle: 1.0, spin: 0, twist: 0, scale: 1.05 },
    idleClip: (pose, t) => {
      const beat = wrap(t, JUGGLE_BEAT) / JUGGLE_BEAT;
      const flick = (1 - beat) ** 2;
      pose.leafAngle += 0.28 * flick - 0.1;
      pose.stretch *= 1 + 0.018 * flick;
      pose.held.gaze = [0, -0.3];
    },
  },

  // The merge sign hangs from the tip of the leaf, which is stretched out to the right.
  oss: {
    prop: 'sign',
    eyes: 'happy',
    leafPose: { angle: -0.3, spin: 0, twist: 0, scale: 1.5 },
    idleClip: (pose, t) => {
      pose.leafAngle += 0.04 * Math.sin((t / 2.6) * TAU);
    },
  },

  // Round glasses, and an open book floating in front. The eyes run along the lines.
  learning: {
    prop: 'book',
    eyes: 'open',
    leafPose: { angle: REST_LEAF, spin: 0, twist: 0, scale: 1 },
    idleClip: (pose, t) => {
      pose.leafAngle += 0.05 * Math.sin((t / 3) * TAU - 0.9);
      pose.pitch = 0.06;
      pose.held.glasses = true;
      // Left to right along a line, then back: one line every 1.6 seconds.
      const line = wrap(t, 1.6) / 1.6;
      pose.held.gaze = [lerp(-0.3, 0.3, Math.min(1, line / 0.8)), 0.3];
      pose.held.look = 0.3;
    },
  },

  // A little 3D contribution chart floats at the left. The leaf taps the newest square, one shade
  // of green per tap, day by day; when the week is full the columns move along.
  github: {
    prop: 'chart',
    eyes: 'open',
    leafPose: {
      angle: STREAK_LEAF[0][0] + STREAK_HOVER,
      spin: Math.PI,
      twist: 0,
      scale: STREAK_LEAF[0][1],
    },
    idleClip: (pose, t) => {
      const s = streakAt(t);
      const [fromAngle, fromScale] = STREAK_LEAF[s.fromRow];
      const [toAngle, toScale] = STREAK_LEAF[s.toRow];
      pose.leafAngle = lerp(fromAngle, toAngle, s.aim) + streakLift(s);
      pose.leafScale = lerp(fromScale, toScale, s.aim);
      // A little nod into each tap.
      if (s.hit >= 0) pose.stretch *= 1 - 0.02 * Math.max(0, 1 - s.hit / 0.18);
      const row = lerp(s.fromRow, s.toRow, s.aim);
      pose.yaw = -0.15;
      pose.held.look = 0.35;
      pose.held.gaze = [-0.4, lerp(-0.1, 0.25, row / (STREAK_DAYS - 1))];
    },
  },

  // A watering can floats at the left and pours towards the page. The leaf points at it.
  footer: {
    prop: 'can',
    eyes: 'open',
    leafPose: { angle: 0.4, spin: Math.PI, twist: 0, scale: 1 },
    idleClip: (pose, t) => {
      pose.leafAngle += 0.05 * Math.sin((t / 3) * TAU - 0.9);
      pose.yaw = -0.22;
      pose.held.look = 0.35;
      pose.held.gaze = [-0.2, 0];
    },
  },
};

/** The idle pose of `state`, `t` seconds after it started: base idle plus the section's clip. */
export function sectionPose(state: SectionState, t: number): CompanionPose {
  const def = SECTIONS[state];
  // The shared base idle: a slow bob, about three seconds.
  const bob = Math.sin((t / 3) * TAU);
  const pose: CompanionPose = {
    lift: 0.014 * (1 + bob),
    stretch: 1 + 0.008 * Math.sin((t / 3) * TAU - 1.2),
    yaw: 0,
    pitch: 0,
    roll: 0,
    leafAngle: def.leafPose.angle,
    leafSpin: def.leafPose.spin,
    leafTwist: def.leafPose.twist,
    leafTwin: 0,
    leafScale: def.leafPose.scale,
    eyes: def.eyes,
    shadow: 0,
    sparkle: -1,
    zzz: -1,
    cursor: false,
    held: {
      prop: def.prop,
      scale: 1,
      reach: 1,
      clip: t,
      glasses: false,
      gaze: [0, 0],
      wave: -1,
      look: 1,
      bonsai: false,
      low: 0,
    },
  };
  def.idleClip(pose, t);
  // Open eyes blink; the happy arcs stay as they are.
  if (pose.eyes === 'open' && isBlinking(t)) pose.eyes = 'closed';
  return pose;
}

/** A good still of each section state, for sprites, posters and reduced motion. */
export const SECTION_STILL: Record<SectionState, number> = {
  hello: 0.52,
  about: 0.6,
  projects: 2.6 * 2 + 2 / 7,
  skills: 0.275,
  oss: 0.65,
  learning: 2.0,
  github: 19.3,
  footer: 1.0,
};

// --- Poke: what Pebble does when it is clicked ------------------------------------------------------

/** One click reaction: a short clip on top of the section's idle. */
export interface Reaction {
  /** Seconds. */
  length: number;
  /** How much faster the prop's own clip runs meanwhile (juggling, pages, droplets, the flag). */
  speed: number;
  apply: (pose: CompanionPose, w: number) => void;
}

/** In and out of a reaction instead of snapping. */
const envelope = (w: number, length: number) =>
  ease(span(w, 0, 0.15)) * (1 - ease(span(w, length - 0.25, length)));

/** The squash right under the click. */
function squash(pose: CompanionPose, w: number): void {
  pose.stretch *= 1 - 0.1 * Math.sin(Math.PI * span(w, 0, 0.16));
}

/** A hop of `height` body heights from `start`, `length` seconds long, stretched in the air. */
function hop(pose: CompanionPose, w: number, start: number, length: number, height: number): void {
  const s = span(w, start, start + length);
  if (s <= 0 || s >= 1) return;
  pose.lift += height * 4 * s * (1 - s);
  pose.stretch *= 1 + 0.07 * Math.sin(Math.PI * s);
}

export const REACTIONS: Record<SectionState, Reaction> = {
  // A big happy jump with a fast wave and sparkles.
  hello: {
    length: 1.3,
    speed: 1,
    apply: (pose, w) => {
      squash(pose, w);
      hop(pose, w, 0.12, 0.55, 0.32);
      const k = envelope(w, 1.3);
      pose.leafAngle = lerp(pose.leafAngle, 0.74 + 0.5 * Math.sin(w * TAU * 3.5), k);
      pose.eyes = 'happy';
      pose.held.wave = w / 1.3;
      pose.sparkle = span(w, 0.15, 1.3);
    },
  },

  // Waves the flag hard and hops: hopp Schwiiz.
  about: {
    length: 1.4,
    speed: 3,
    apply: (pose, w) => {
      squash(pose, w);
      hop(pose, w, 0.1, 0.5, 0.22);
      pose.leafAngle += 0.35 * Math.sin(w * TAU * 3) * envelope(w, 1.4);
      pose.eyes = 'happy';
      pose.sparkle = span(w, 0.3, 1.4);
    },
  },

  // Types like mad, then a little hop: it compiled.
  projects: {
    length: 1.7,
    speed: 3,
    apply: (pose, w) => {
      squash(pose, w);
      if (w < 1.1) {
        const tap = Math.abs(Math.sin(w * Math.PI * 16));
        pose.leafAngle += -0.25 * (1 - tap) * envelope(w, 1.1);
        pose.held.gaze = [0.3, 0.4];
      } else {
        hop(pose, w, 1.12, 0.45, 0.14);
        pose.eyes = 'happy';
        pose.sparkle = span(w, 1.1, 1.7);
      }
    },
  },

  // Juggles three times as fast, watching the cubes, and is pleased with itself.
  skills: {
    length: 1.6,
    speed: 3.2,
    apply: (pose, w) => {
      squash(pose, w);
      hop(pose, w, 0.1, 0.45, 0.16);
      pose.held.gaze = [0, -0.6];
      if (w > 0.9) pose.eyes = 'happy';
      pose.sparkle = span(w, 0.9, 1.6);
    },
  },

  // Swings the merge sign, then hops: merged.
  oss: {
    length: 1.4,
    speed: 1,
    apply: (pose, w) => {
      squash(pose, w);
      const k = envelope(w, 1.4);
      pose.leafAngle += 0.3 * Math.sin(w * TAU * 2.2) * k;
      pose.roll += 0.06 * Math.sin(w * TAU * 2.2) * k;
      hop(pose, w, 0.55, 0.5, 0.2);
      pose.eyes = 'happy';
      pose.sparkle = span(w, 0.55, 1.4);
    },
  },

  // Flips through the book, then looks up: got it.
  learning: {
    length: 1.8,
    speed: 8,
    apply: (pose, w) => {
      squash(pose, w);
      if (w < 1.2) {
        pose.held.gaze = [0, 0.4];
      } else {
        pose.pitch = lerp(pose.pitch, -0.05, ease(span(w, 1.2, 1.4)));
        pose.held.gaze = [0, -0.3];
        pose.eyes = 'happy';
        pose.sparkle = span(w, 1.2, 1.8);
        hop(pose, w, 1.25, 0.4, 0.12);
      }
    },
  },

  // A light runs along the chart from the oldest week to the newest, every square flashing up
  // to the brightest green: a streak. Pebble follows it and hops.
  github: {
    length: 1.7,
    // The chart and the taps run on the same clock: keep it at 1, so they stay together.
    speed: 1,
    apply: (pose, w) => {
      squash(pose, w);
      const k = envelope(w, 1.7);
      pose.leafAngle = lerp(pose.leafAngle, 0.75 + 0.3 * Math.sin(w * TAU * 1.6), k);
      pose.leafScale = lerp(pose.leafScale, 1.2, k);
      const run = span(w, 0.1, 1.15);
      pose.held.streak = run;
      pose.held.gaze = [lerp(-0.6, 0, ease(run)), -0.1];
      if (w > 0.95) {
        pose.eyes = 'happy';
        hop(pose, w, 0.95, 0.45, 0.16);
      }
      pose.sparkle = span(w, 1.0, 1.7);
    },
  },

  // Lifts the can and pours hard towards the bonsai.
  footer: {
    length: 1.8,
    speed: 3,
    apply: (pose, w) => {
      squash(pose, w);
      pose.leafAngle += 0.25 * envelope(w, 1.8);
      pose.yaw -= 0.1 * envelope(w, 1.8);
      if (w > 1.2) {
        pose.eyes = 'happy';
        pose.sparkle = span(w, 1.2, 1.8);
        hop(pose, w, 1.25, 0.4, 0.1);
      }
    },
  },
};

// --- Transition ----------------------------------------------------------------------------------

/** The fixed timeline of a section change, in seconds. */
export const PUT_AWAY = 0.25;
export const SPIN = 0.45;
export const PULL_OUT = 0.35;
/** The spin ends and the pull-out starts here. */
export const PULL_START = PUT_AWAY + SPIN;
/** The whole change. */
export const TRANSITION = PULL_START + PULL_OUT;
/** Half-way through the spin the back faces the viewer: the prop is swapped here. */
export const SWAP_AT = PUT_AWAY + SPIN / 2;

const HOP = 0.09;

/** 0 to 1.1 and back to 1: the new prop pops out. */
function overshoot(p: number): number {
  if (p >= 1) return 1;
  return p < 0.6 ? 1.1 * ease(p / 0.6) : lerp(1.1, 1, ease((p - 0.6) / 0.4));
}

/**
 * One frame of a transition that started from the pose `origin` and goes to the state `to`, `u`
 * seconds in. `blendFrom` is when the body starts to ease from the old pose into the new one;
 * a transition that is redirected half-way starts easing again from there.
 */
function transitionFrame(
  origin: CompanionPose,
  to: SectionState,
  u: number,
  blendFrom: number,
): CompanionPose {
  // The new idle loop starts with the pull-out and simply keeps running afterwards.
  const target = sectionPose(to, Math.max(0, u - PULL_START));
  const swapped = u >= SWAP_AT;
  const blended = mixPose(origin, target, span(u, blendFrom, PULL_START)) as CompanionPose;
  const pose: CompanionPose = { ...blended, held: { ...target.held } };

  // The discrete parts change while the back faces the viewer.
  const source = swapped ? target : origin;
  pose.eyes = source.eyes;
  pose.held.prop = source.held.prop;
  pose.held.glasses = source.held.glasses;
  pose.held.low = source.held.low;
  pose.held.bonsai = source.held.bonsai;
  pose.held.gaze = [source.held.gaze[0], source.held.gaze[1]];
  pose.held.look = lerp(origin.held.look, target.held.look, span(u, blendFrom, PULL_START));
  pose.held.wave = -1;

  if (u < PUT_AWAY) {
    // 1. Put away: the old prop shrinks behind the body, and the body crouches for the hop.
    const p = u / PUT_AWAY;
    pose.held.scale = origin.held.scale * (1 - p * p);
    pose.held.reach = origin.held.reach * (1 - ease(p));
    pose.held.clip = origin.held.clip + u;
    pose.stretch *= 1 - 0.07 * ease(span(u, 0.08, PUT_AWAY));
    // The laptop goes back down in front of the face before it disappears.
    if (origin.held.prop === 'laptop') pose.held.low = Math.max(origin.held.low, ease(Math.min(1, p / 0.7)));
  } else if (u < PULL_START) {
    // 2. Spin: once around the vertical axis with a small hop. Nothing is held.
    const s = (u - PUT_AWAY) / SPIN;
    pose.held.scale = 0;
    pose.held.reach = 0;
    pose.held.clip = swapped ? 0 : origin.held.clip + u;
    pose.yaw += TAU * (0.3 * s + 0.7 * ease(s));
    pose.lift += HOP * 4 * s * (1 - s);
    pose.stretch *= lerp(0.93, 1.07, ease(span(s, 0, 0.25))) - 0.07 * ease(span(s, 0.6, 1));
    pose.shadow = clamp01(4 * s * (1 - s));
  } else {
    // 3. Pull out: the new prop pops out from behind with an overshoot, and the leaf grabs it.
    const p = span(u, PULL_START, TRANSITION);
    pose.held.scale = overshoot(p);
    pose.held.reach = ease(Math.min(1, p / 0.55));
    pose.yaw += TAU;
    // Landing: a soft squash that has gone by the end.
    pose.stretch *= 1 - 0.06 * Math.sin(Math.PI * Math.min(1, p / 0.55)) * (1 - p);
    pose.leafAngle += 0.22 * Math.sin(Math.PI * p) * (1 - p);
  }

  return pose;
}

/**
 * The pose `u` seconds into the change from `from` to `to`. `fromTime` is how far into its idle
 * loop the old state was. Past the end this is simply the idle loop of `to`.
 */
export function transitionPose(
  from: SectionState,
  to: SectionState,
  u: number,
  fromTime: number = SECTION_STILL[from],
): CompanionPose {
  const origin = sectionPose(from, fromTime);
  // Projects first brings the laptop back down (see CompanionTimeline.begin).
  const lead = origin.held.prop === 'laptop' && origin.held.low < 1 ? LAPTOP_OUT : 0;
  if (u < lead) return laptopDown(origin, Math.max(0, u), lead);
  const v = u - lead;
  if (v >= TRANSITION) return sectionPose(to, v - PULL_START);
  return transitionFrame(lead ? laptopDown(origin, lead, lead) : origin, to, Math.max(0, v), PUT_AWAY);
}

/**
 * Plays the section states and the transitions between them against a clock that the caller
 * owns: every method takes `now` in seconds.
 *
 * A change that arrives while one is running never queues up behind it. Until the spin is over
 * the running transition is simply redirected to the newest target. During the pull-out the
 * newest target is remembered (one, not a list) and played right after.
 */
export class CompanionTimeline {
  /** How many transitions have started. For tests and the lab. */
  transitions = 0;

  private state: SectionState;
  /** When the idle loop of `state` started. */
  private since: number;
  /**
   * A transition in progress. `start` is when the standard put-away begins; a state with a way
   * out of its own (projects: the laptop comes back down) plays that during `lead` seconds before.
   */
  private run?: {
    origin: CompanionPose;
    to: SectionState;
    start: number;
    blendFrom: number;
    lead: number;
    /** Where the way out starts from; `origin` is where it ends, the laptop down. */
    leadFrom: CompanionPose;
  };
  private pending: SectionState | null = null;
  private waveAt = -Infinity;
  private waveQueued = false;
  private pokeAt = -Infinity;
  private pokeQueued = false;
  /** Prop clip time gained by earlier pokes, so a sped-up clip does not jump back afterwards. */
  private clipShift = 0;

  constructor(state: SectionState, now = 0) {
    this.state = state;
    this.since = now;
  }

  /** The newest state that was asked for. */
  get target(): SectionState {
    return this.pending ?? this.run?.to ?? this.state;
  }

  /** The state whose prop is out, or on its way out. */
  get showing(): SectionState {
    return this.run?.to ?? this.state;
  }

  get busy(): boolean {
    return this.run !== undefined;
  }

  go(target: SectionState, now: number): void {
    this.advance(now);
    const run = this.run;
    if (!run) {
      if (target !== this.state) this.begin(target, now);
      return;
    }

    const u = now - run.start;
    if (u >= PULL_START) {
      // The prop is already coming out: let it, then go on to the newest target.
      this.pending = target === run.to ? null : target;
    } else if (target !== run.to) {
      // Still putting away or spinning: redirect. Ease on from wherever the body is right now.
      if (u >= PUT_AWAY) {
        const base = mixPose(
          run.origin,
          sectionPose(run.to, 0),
          span(u, run.blendFrom, PULL_START),
        ) as CompanionPose;
        run.origin = { ...base, eyes: run.origin.eyes, held: run.origin.held };
        run.blendFrom = u;
      }
      run.to = target;
    }
  }

  /** A short wave of the leaf. While a transition runs it waits for the end of it. */
  wave(now: number): void {
    this.advance(now);
    if (this.run) this.waveQueued = true;
    else this.waveAt = now;
  }

  /**
   * Pebble was clicked: play the reaction of the current state. During a transition it plays
   * right after it; while one is still playing a new click is ignored. Returns whether it started.
   */
  poke(now: number): boolean {
    this.advance(now);
    if (this.run) {
      this.pokeQueued = true;
      return false;
    }
    if (now - this.pokeAt < REACTIONS[this.state].length) return false;
    this.waveAt = -Infinity;
    this.pokeAt = now;
    return true;
  }

  pose(now: number): CompanionPose {
    this.advance(now);
    const run = this.run;
    if (run) {
      const u = now - run.start;
      if (u < 0) return laptopDown(run.leadFrom, run.lead + u, run.lead);
      return transitionFrame(run.origin, run.to, u, run.blendFrom);
    }

    const pose = sectionPose(this.state, now - this.since);
    // Only the states with a free leaf wave: about waves its flag, hello waves anyway.
    if (this.state === 'about') applyWave(pose, now - this.waveAt);

    const reaction = REACTIONS[this.state];
    const w = now - this.pokeAt;
    if (this.pokeAt > -Infinity && w >= reaction.length) {
      this.clipShift += (reaction.speed - 1) * reaction.length;
      this.pokeAt = -Infinity;
    }
    pose.held.clip += this.clipShift;
    if (w >= 0 && w < reaction.length) {
      pose.held.clip += (reaction.speed - 1) * w;
      reaction.apply(pose, w);
    }
    return pose;
  }

  private begin(target: SectionState, now: number): void {
    const origin = this.pose(now);
    // Leaving projects with the laptop up: it first comes back down in front of the face.
    const lead = origin.held.prop === 'laptop' && origin.held.low < 1 ? LAPTOP_OUT : 0;
    this.run = {
      origin: lead ? laptopDown(origin, lead, lead) : origin,
      to: target,
      start: now + lead,
      blendFrom: PUT_AWAY,
      lead,
      leadFrom: origin,
    };
    this.waveAt = -Infinity;
    this.waveQueued = false;
    this.pokeAt = -Infinity;
    this.clipShift = 0;
    this.transitions++;
  }

  /** Finish a transition that has run its course, and start the pending one if there is one. */
  private advance(now: number): void {
    const run = this.run;
    if (!run || now - run.start < TRANSITION) return;

    const end = run.start + TRANSITION;
    this.state = run.to;
    this.since = run.start + PULL_START;
    this.run = undefined;

    const next = this.pending;
    this.pending = null;
    if (next !== null && next !== this.state) {
      this.begin(next, end);
      this.advance(now);
    } else if (this.pokeQueued) {
      this.pokeQueued = false;
      this.waveQueued = false;
      this.pokeAt = end;
    } else if (this.waveQueued) {
      this.waveQueued = false;
      this.waveAt = end;
    }
  }
}
