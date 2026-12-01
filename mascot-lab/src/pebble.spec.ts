import { describe, expect, it } from 'vitest';
import { EyeAnchor, PebbleOverlay, drawOverlay, eyeSize } from './pebble-overlay';
import {
  HAPPY_CYCLE,
  INK,
  PEBBLE_STATES,
  STATIC_TIME,
  clampPixelSize,
  heroFrame,
  iconFrame,
  isBlinking,
  mixPose,
  pebblePose,
  spriteFrame,
} from './pebble-pose';

// The parts of Pebble that run without WebGL. The rendered pixels are checked by
// scripts/shoot-pebble.mjs (palette, alpha, eyes, density) against the lab server.

describe('frame', () => {
  it('is 100 art-pixels tall at the default density', () => {
    expect(heroFrame(5).bodyPx).toBe(100);
    expect(heroFrame(5).grid).toBe(160);
  });

  it('can only go coarser', () => {
    expect(clampPixelSize(1)).toBe(5);
    expect(heroFrame(2)).toEqual(heroFrame(5));
    expect(heroFrame(8).bodyPx).toBeLessThan(heroFrame(5).bodyPx);
    expect(heroFrame(10).bodyPx).toBeLessThan(heroFrame(8).bodyPx);
  });

  it('keeps the whole stone and its leaf inside small sprites', () => {
    for (const frame of [spriteFrame(64), spriteFrame(48), spriteFrame(24), iconFrame(32), iconFrame(16)]) {
      const leafTop = frame.baseline + frame.bodyPx * 1.2;
      expect(leafTop).toBeLessThanOrEqual(frame.grid);
    }
  });
});

describe('pose', () => {
  it('is reproducible', () => {
    for (const state of PEBBLE_STATES) {
      expect(pebblePose(state, 1.234)).toEqual(pebblePose(state, 1.234));
    }
  });

  it('gives every state its own eyes', () => {
    expect(pebblePose('idle', STATIC_TIME.idle).eyes).toBe('open');
    expect(pebblePose('loading', 0.3).eyes).toBe('focus');
    expect(pebblePose('happy', 0.3).eyes).toBe('happy');
    expect(pebblePose('sleeping', 0.3).eyes).toBe('sleep');
    expect(pebblePose('thinking', 0.3).eyes).toBe('open');
  });

  it('blinks every 3 to 6 seconds while idle', () => {
    const blinks: number[] = [];
    let was = false;
    for (let t = 0; t < 60; t += 0.02) {
      const now = isBlinking(t);
      if (now && !was) blinks.push(t);
      was = now;
    }
    expect(blinks.length).toBeGreaterThan(8);
    for (let i = 1; i < blinks.length; i++) {
      const gap = blinks[i] - blinks[i - 1];
      expect(gap).toBeGreaterThanOrEqual(2.9);
      expect(gap).toBeLessThanOrEqual(6.1);
    }
  });

  it('jumps: squash on the ground, lift in the air, back on the ground', () => {
    expect(pebblePose('happy', 0.14).stretch).toBeLessThan(0.9);
    expect(pebblePose('happy', 0.14).lift).toBe(0);
    expect(pebblePose('happy', 0.49).lift).toBeGreaterThan(0.1);
    expect(pebblePose('happy', 0.49).sparkle).toBeGreaterThan(0);
    expect(pebblePose('happy', 1.6).lift).toBe(0);
    expect(pebblePose('happy', 1.6).stretch).toBeCloseTo(1, 2);
    expect(pebblePose('happy', 0.49)).toEqual(pebblePose('happy', 0.49 + HAPPY_CYCLE));
  });

  it('spins the leaf while loading and blinks the cursor while thinking', () => {
    expect(pebblePose('loading', 0.5).leafSpin).toBeGreaterThan(pebblePose('loading', 0.1).leafSpin);
    expect(pebblePose('loading', 0.5).leafTwin).toBe(1);
    expect(pebblePose('thinking', 0.1).cursor).toBe(true);
    expect(pebblePose('thinking', 0.6).cursor).toBe(false);
  });

  it('blends from one state into the next', () => {
    const from = pebblePose('sleeping', 1);
    const to = pebblePose('idle', 0);
    expect(mixPose(from, to, 0).roll).toBeCloseTo(from.roll);
    expect(mixPose(from, to, 1)).toBe(to);
    expect(mixPose(from, to, 0.5).eyes).toBe('open');
  });
});

describe('overlay', () => {
  const eyesAt = (frame: { grid: number }): EyeAnchor[] => [
    { x: frame.grid * 0.42, y: frame.grid * 0.45, visible: true },
    { x: frame.grid * 0.58, y: frame.grid * 0.45, visible: true },
  ];
  const count = (overlay: PebbleOverlay, ink: number) =>
    overlay.cells.reduce((sum, cell) => sum + (cell === ink + 1 ? 1 : 0), 0);

  it('keeps both eyes at every size and in every state', () => {
    const frames = [heroFrame(5), heroFrame(8), heroFrame(10), heroFrame(16)];
    frames.push(spriteFrame(64), spriteFrame(48), spriteFrame(24), iconFrame(32), iconFrame(16));
    for (const frame of frames) {
      for (const state of PEBBLE_STATES) {
        const overlay = new PebbleOverlay(frame.grid);
        drawOverlay(overlay, frame, pebblePose(state, STATIC_TIME[state]), eyesAt(frame));
        expect(count(overlay, INK.eye)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('draws eyes of 5 art-pixels at the reference density and 1 at favicon size', () => {
    expect(eyeSize(heroFrame(5).bodyPx)).toBe(5);
    expect(eyeSize(iconFrame(16).bodyPx)).toBe(1);
    expect(eyeSize(iconFrame(32).bodyPx)).toBe(2);
  });

  it('adds sparkles, zzz and the cursor only in their states', () => {
    const frame = heroFrame(5);
    const draw = (state: (typeof PEBBLE_STATES)[number], t: number) => {
      const overlay = new PebbleOverlay(frame.grid);
      drawOverlay(overlay, frame, pebblePose(state, t), eyesAt(frame));
      return overlay;
    };
    expect(count(draw('idle', 0.75), INK.leaf)).toBe(0);
    expect(count(draw('happy', 0.6), INK.leaf)).toBeGreaterThan(0);
    expect(count(draw('thinking', 0.1), INK.leaf)).toBeGreaterThan(0);
    expect(count(draw('thinking', 0.6), INK.leaf)).toBe(0);
    expect(count(draw('sleeping', 2.5), INK.light)).toBeGreaterThan(0);
  });

  it('never writes outside the canvas', () => {
    const frame = spriteFrame(24);
    const overlay = new PebbleOverlay(frame.grid);
    const offCanvas: EyeAnchor[] = [
      { x: -3, y: -3, visible: true },
      { x: 40, y: 40, visible: true },
    ];
    expect(() => drawOverlay(overlay, frame, pebblePose('happy', 0.6), offCanvas)).not.toThrow();
    expect(overlay.cells.length).toBe(24 * 24);
  });
});
