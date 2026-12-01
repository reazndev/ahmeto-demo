import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mark, drawGlasses, drawMarks, glyphBitmap, lensSize, swissCross } from './companion-overlay';
import {
  COMPANION_PALETTE,
  CompanionTimeline,
  PULL_OUT,
  PULL_START,
  PUT_AWAY,
  LAPTOP_OUT,
  REACTIONS,
  SECTIONS,
  SECTION_STATES,
  SECTION_STILL,
  SWAP_AT,
  TRANSITION,
  companionFrame,
  companionFrameAt,
  sectionPose,
  transitionPose,
} from './companion-pose';
import { SectionTracker, companionMode, sectionAtLine } from './companion-tracker';
import { EyeAnchor, PebbleOverlay, drawOverlay } from './pebble-overlay';
import { INK, PEBBLE_PALETTE } from './pebble-pose';

// The parts of the companion that run without a browser: the state model and the transition
// timeline, the pixel details, and the logic that decides which section is active. The rendered
// pixels and the real scrolling are checked by scripts/shoot-companion.mjs.

const TAU = Math.PI * 2;

describe('state model', () => {
  it('gives every section a prop, eyes, a leaf pose and an idle clip', () => {
    expect(SECTION_STATES).toHaveLength(7);
    expect(SECTIONS.hello.prop).toBeNull();
    expect(SECTION_STATES.map((state) => SECTIONS[state].prop).filter(Boolean)).toEqual([
      'flag',
      'laptop',
      'cubes',
      'sign',
      'book',
      'can',
    ]);
    for (const state of SECTION_STATES) {
      const pose = sectionPose(state, SECTION_STILL[state]);
      expect(pose.held.prop).toBe(SECTIONS[state].prop);
      expect(pose.held.scale).toBe(1);
      expect(sectionPose(state, 1.234)).toEqual(sectionPose(state, 1.234));
    }
  });

  it('keeps the shared base idle under every section: the bob and the blink', () => {
    for (const state of SECTION_STATES) {
      expect(sectionPose(state, 0.75).lift).toBeGreaterThan(sectionPose(state, 2.25).lift);
    }
    // 3.3 s is inside the first blink of the shared timetable.
    expect(sectionPose('about', 3.3).eyes).toBe('closed');
    expect(sectionPose('oss', 3.3).eyes).toBe('happy');
  });

  it('waves in hello, wears glasses only while reading, looks down at the book', () => {
    expect(sectionPose('hello', 0.5).held.wave).toBeGreaterThan(0);
    expect(sectionPose('hello', 0.5).leafAngle).not.toBeCloseTo(sectionPose('hello', 0.7).leafAngle, 1);
    expect(SECTION_STATES.filter((state) => sectionPose(state, 1).held.glasses)).toEqual(['learning']);
    expect(sectionPose('learning', 1).held.gaze[1]).toBeGreaterThan(0);
  });

  it('adds four colours to the palette and no more', () => {
    expect(COMPANION_PALETTE.slice(0, 10)).toEqual([...PEBBLE_PALETTE]);
    expect(COMPANION_PALETTE).toHaveLength(15);
  });

  it('draws the stone half as tall as the canvas', () => {
    expect(companionFrame(120).bodyPx).toBe(60);
    expect(companionFrameAt(5)).toEqual(companionFrame(200));
    expect(companionFrameAt(12).grid).toBe(83);
  });
});

describe('transition', () => {
  it('follows the timeline: put away, spin with the swap at 180 degrees, pull out', () => {
    expect(PUT_AWAY).toBe(0.25);
    expect(PULL_START - PUT_AWAY).toBeCloseTo(0.45);
    expect(PULL_OUT).toBe(0.35);
    expect(TRANSITION).toBeCloseTo(1.05);
    const at = (u: number) => transitionPose('about', 'skills', u);

    // 1. The old prop shrinks away.
    expect(at(0).held).toMatchObject({ prop: 'flag', scale: 1, reach: 1 });
    expect(at(0.15).held.prop).toBe('flag');
    expect(at(0.15).held.scale).toBeLessThan(1);
    expect(at(0.15).held.scale).toBeGreaterThan(0);

    // 2. Nothing is held during the spin; the prop changes while the back faces the viewer.
    for (const u of [0.25, 0.4, 0.55, 0.69]) expect(at(u).held.scale).toBe(0);
    expect(at(SWAP_AT - 0.01).held.prop).toBe('flag');
    expect(at(SWAP_AT + 0.01).held.prop).toBe('cubes');
    expect(Math.abs(at(SWAP_AT).yaw - Math.PI)).toBeLessThan(0.3);
    expect(at(SWAP_AT).lift).toBeGreaterThan(0.08); // the hop
    expect(at(0.69).yaw).toBeGreaterThan(TAU * 0.95);

    // 3. The new prop pops out: up to 1.1, back to 1.
    const sizes = Array.from({ length: 36 }, (_, i) => at(PULL_START + i * 0.01).held.scale);
    expect(Math.max(...sizes)).toBeGreaterThan(1.05);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1.1);
    expect(sizes[0]).toBe(0);

    // 4. Settled: the idle loop of the new state, which started with the pull-out.
    expect(at(TRANSITION)).toEqual(sectionPose('skills', TRANSITION - PULL_START));
    expect(at(2)).toEqual(sectionPose('skills', 2 - PULL_START));
  });

  it('swaps the glasses and the eyes at the same moment as the prop', () => {
    expect(transitionPose('learning', 'oss', SWAP_AT - 0.01).held.glasses).toBe(true);
    expect(transitionPose('learning', 'oss', SWAP_AT + 0.01).held.glasses).toBe(false);
    expect(transitionPose('about', 'oss', SWAP_AT - 0.01, 1).eyes).toBe('open');
    expect(transitionPose('about', 'oss', SWAP_AT + 0.01, 1).eyes).toBe('happy');
  });

  it('never pops: every frame is close to the one before', () => {
    const turn = (a: number, b: number) => Math.abs(((((a - b) % TAU) + TAU + Math.PI) % TAU) - Math.PI);
    for (const from of SECTION_STATES) {
      for (const to of SECTION_STATES) {
        if (from === to) continue;
        let last = transitionPose(from, to, 0);
        for (let u = 1 / 120; u < TRANSITION + 0.2; u += 1 / 120) {
          const pose = transitionPose(from, to, u);
          expect(Math.abs(pose.lift - last.lift)).toBeLessThan(0.012);
          expect(Math.abs(pose.stretch - last.stretch)).toBeLessThan(0.03);
          expect(turn(pose.yaw, last.yaw)).toBeLessThan(0.2);
          expect(Math.abs(pose.leafScale - last.leafScale)).toBeLessThan(0.03);
          expect(Math.abs(pose.held.scale - last.held.scale)).toBeLessThan(0.08);
          expect(Math.abs(pose.held.reach - last.held.reach)).toBeLessThan(0.08);
          last = pose;
        }
      }
    }
  });
});

describe('timeline', () => {
  it('does nothing when asked for the state it is in', () => {
    const timeline = new CompanionTimeline('about');
    timeline.go('about', 1);
    expect(timeline.transitions).toBe(0);
    expect(timeline.busy).toBe(false);
  });

  it('plays one transition and settles into the new idle loop', () => {
    const timeline = new CompanionTimeline('about');
    timeline.go('projects', 2);
    expect(timeline.busy).toBe(true);
    expect(timeline.pose(2.1).held.prop).toBe('flag');
    expect(timeline.pose(2.9).held.prop).toBe('laptop');
    expect(timeline.pose(2 + TRANSITION + 0.01).held.scale).toBe(1);
    expect(timeline.busy).toBe(false);
    expect(timeline.showing).toBe('projects');
    expect(timeline.transitions).toBe(1);
  });

  it('redirects a running transition instead of queueing a second one', () => {
    const timeline = new CompanionTimeline('about');
    timeline.go('projects', 0);
    // Mid-spin, before and after the swap: the newest target simply takes over.
    timeline.go('skills', 0.4);
    timeline.go('oss', 0.6);
    expect(timeline.transitions).toBe(1);
    expect(timeline.target).toBe('oss');
    expect(timeline.pose(0.9).held.prop).toBe('sign');
    timeline.pose(TRANSITION + 0.01);
    expect(timeline.busy).toBe(false);
    expect(timeline.showing).toBe('oss');
    expect(timeline.transitions).toBe(1);
  });

  it('does not jump when it is redirected', () => {
    const timeline = new CompanionTimeline('footer');
    timeline.go('projects', 0);
    const before = timeline.pose(0.5);
    timeline.go('skills', 0.5);
    const after = timeline.pose(0.5);
    expect(after.leafAngle).toBeCloseTo(before.leafAngle, 5);
    expect(after.leafSpin).toBeCloseTo(before.leafSpin, 5);
    expect(after.leafScale).toBeCloseTo(before.leafScale, 5);
    expect(after.yaw).toBeCloseTo(before.yaw, 5);
    expect(after.lift).toBeCloseTo(before.lift, 5);
  });

  it('remembers only the newest target while a prop is coming out', () => {
    const timeline = new CompanionTimeline('about');
    timeline.go('projects', 0);
    // The laptop is already on its way out: it finishes, then one more transition follows.
    timeline.go('skills', 0.8);
    timeline.go('learning', 0.85);
    timeline.go('oss', 0.9);
    expect(timeline.transitions).toBe(1);
    expect(timeline.showing).toBe('projects');
    expect(timeline.target).toBe('oss');

    timeline.pose(TRANSITION + 0.05);
    expect(timeline.transitions).toBe(2);
    expect(timeline.showing).toBe('oss');
    timeline.pose(2 * TRANSITION + 0.05);
    expect(timeline.busy).toBe(false);
    expect(timeline.transitions).toBe(2);
    expect(timeline.pose(4).held.prop).toBe('sign');
  });

  it('drops the remembered target when the visitor comes back', () => {
    const timeline = new CompanionTimeline('about');
    timeline.go('projects', 0);
    timeline.go('skills', 0.8);
    timeline.go('projects', 0.9);
    timeline.pose(3);
    expect(timeline.transitions).toBe(1);
    expect(timeline.showing).toBe('projects');
  });

  it('waves the flag in about, after a transition if one is running', () => {
    const settled = new CompanionTimeline('about');
    settled.wave(5);
    expect(settled.pose(5.4).held.wave).toBeGreaterThan(0);
    expect(settled.pose(5.4).eyes).toBe('happy');
    expect(settled.pose(8).held.wave).toBe(-1);

    const arriving = new CompanionTimeline('projects');
    arriving.go('about', 0);
    arriving.wave(0.3);
    expect(arriving.pose(0.6).held.wave).toBe(-1);
    expect(arriving.pose(TRANSITION + 0.4).held.wave).toBeGreaterThan(0);

    const elsewhere = new CompanionTimeline('skills');
    elsewhere.wave(1);
    expect(elsewhere.pose(1.4).held.wave).toBe(-1);
  });
});

describe('activation', () => {
  const rects = [
    { top: -900, bottom: -100 },
    { top: -100, bottom: 500 },
    { top: 500, bottom: 1400 },
  ];

  it('picks the section that crosses the line 40% down the viewport', () => {
    expect(sectionAtLine(rects, 1000)).toBe(1);
    expect(sectionAtLine(rects, 1300)).toBe(2);
    expect(sectionAtLine(rects, 1000, 0.6)).toBe(2);
  });

  it('reports nothing between and beyond the sections', () => {
    expect(sectionAtLine([{ top: 600, bottom: 900 }], 1000)).toBe(-1);
    expect(sectionAtLine([], 1000)).toBe(-1);
  });

  it('chooses the mode by the width of the window', () => {
    expect(companionMode(1920)).toBe('full');
    expect(companionMode(1420)).toBe('full');
    expect(companionMode(1419)).toBe('scaled');
    expect(companionMode(1240)).toBe('scaled');
    expect(companionMode(1239)).toBe('docked');
    expect(companionMode(390)).toBe('docked');
  });
});

describe('tracker', () => {
  type State = (typeof SECTION_STATES)[number];
  const PAGE: { state: State; then?: State }[] = [
    { state: 'hello', then: 'about' },
    { state: 'projects' },
    { state: 'skills' },
    { state: 'footer' },
  ];
  let states: State[];
  let waves: number;
  const track = (options: { initial?: number; scrollY?: number } = {}) =>
    new SectionTracker<State>(
      PAGE,
      { state: (state) => states.push(state), wave: () => waves++ },
      options,
    );
  /** The section under the line changes from `from` to `to`. */
  const cross = (tracker: SectionTracker<State>, from: number, to: number) => {
    tracker.setCrossing(to, true);
    tracker.setCrossing(from, false);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    states = [];
    waves = 0;
  });
  afterEach(() => vi.useRealTimers());

  it('greets with hello, then changes to about after 2.5 s', () => {
    const tracker = track();
    expect(tracker.current).toBe('hello');
    vi.advanceTimersByTime(2499);
    expect(states).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(states).toEqual(['about']);
    expect(tracker.current).toBe('about');
  });

  it('ends the greeting on the first scroll inside the intro, at once', () => {
    const tracker = track();
    tracker.setCrossing(0, true);
    tracker.scroll(2);
    expect(states).toEqual([]);
    tracker.scroll(40);
    expect(states).toEqual(['about']);
    vi.advanceTimersByTime(5000);
    expect(states).toEqual(['about']);
  });

  it('never replays hello: back at the top it is about, with a wave', () => {
    const tracker = track();
    tracker.setCrossing(0, true);
    tracker.scroll(600);
    cross(tracker, 0, 1);
    vi.advanceTimersByTime(250);
    expect(states).toEqual(['about', 'projects']);

    cross(tracker, 1, 0);
    tracker.scroll(0);
    vi.advanceTimersByTime(250);
    expect(states).toEqual(['about', 'projects', 'about']);
    expect(waves).toBe(1);
    // Staying at the top does not wave again; neither does a nudge that never left it.
    tracker.scroll(0);
    tracker.scroll(30);
    tracker.scroll(0);
    expect(waves).toBe(1);
  });

  it('skips the greeting on a page that opens half-way down', () => {
    const tracker = track({ initial: 2, scrollY: 1800 });
    expect(tracker.current).toBe('skills');
    tracker.setCrossing(2, true);
    cross(tracker, 2, 0);
    vi.advanceTimersByTime(3000);
    expect(states).toEqual(['about']);
  });

  it('waits 250 ms before it reacts to a new section', () => {
    const tracker = track({ initial: 1, scrollY: 700 });
    tracker.setCrossing(1, true);
    cross(tracker, 1, 2);
    vi.advanceTimersByTime(249);
    expect(states).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(states).toEqual(['skills']);
  });

  it('reports only where a fast scroll ended', () => {
    const tracker = track({ initial: 1, scrollY: 700 });
    tracker.setCrossing(1, true);
    cross(tracker, 1, 2);
    vi.advanceTimersByTime(100);
    cross(tracker, 2, 3);
    vi.advanceTimersByTime(100);
    cross(tracker, 3, 2);
    vi.advanceTimersByTime(100);
    expect(states).toEqual([]);
    vi.advanceTimersByTime(150);
    expect(states).toEqual(['skills']);
  });

  it('stays quiet when the scroll comes straight back', () => {
    const tracker = track({ initial: 1, scrollY: 700 });
    tracker.setCrossing(1, true);
    cross(tracker, 1, 2);
    vi.advanceTimersByTime(200);
    cross(tracker, 2, 1);
    vi.advanceTimersByTime(1000);
    expect(states).toEqual([]);
  });

  it('keeps the last section while nothing crosses the line', () => {
    const tracker = track({ initial: 1, scrollY: 700 });
    tracker.setCrossing(1, true);
    tracker.setCrossing(1, false);
    vi.advanceTimersByTime(1000);
    expect(states).toEqual([]);
    expect(tracker.current).toBe('projects');
  });

  it('counts the last section as active at the very bottom', () => {
    const tracker = track({ initial: 2, scrollY: 1800 });
    tracker.setCrossing(2, true);
    tracker.scroll(2400, true);
    vi.advanceTimersByTime(250);
    expect(states).toEqual(['footer']);
    tracker.scroll(2300, false);
    vi.advanceTimersByTime(250);
    expect(states).toEqual(['footer', 'skills']);
  });

  it('ends the greeting for good once another section was read', () => {
    const tracker = track();
    tracker.setCrossing(0, true);
    // Below the top band: near the top the intro always wins.
    tracker.scroll(120);
    cross(tracker, 0, 1);
    vi.advanceTimersByTime(250);
    cross(tracker, 1, 0);
    vi.advanceTimersByTime(250);
    expect(states).toEqual(['about', 'projects', 'about']);
    vi.advanceTimersByTime(5000);
    expect(states).toEqual(['about', 'projects', 'about']);
  });

  it('stops its timers when destroyed', () => {
    const tracker = track();
    tracker.destroy();
    vi.advanceTimersByTime(5000);
    expect(states).toEqual([]);
  });
});

describe('prop details', () => {
  const count = (overlay: PebbleOverlay, ink: number) =>
    overlay.cells.reduce((sum, cell) => sum + (cell === ink + 1 ? 1 : 0), 0);
  const eyesOf = (grid: number, bodyPx: number): EyeAnchor[] => [
    { x: grid / 2 - bodyPx * 0.116, y: grid * 0.56, visible: true },
    { x: grid / 2 + bodyPx * 0.116, y: grid * 0.56, visible: true },
  ];

  it('has a glyph for every cube at pixelSize 5 and at pixelSize 12, and a smaller one below', () => {
    for (const kind of ['braces', 'prompt', 'hash'] as const) {
      const large = glyphBitmap(kind, 18)!;
      const small = glyphBitmap(kind, 7.7)!;
      const tiny = glyphBitmap(kind, 5.5)!;
      expect(large[0].length).toBeLessThanOrEqual(11);
      expect(small[0].length).toBeLessThanOrEqual(5);
      expect(tiny[0].length).toBeLessThanOrEqual(3);
      expect(glyphBitmap(kind, 3)).toBeNull();
    }
    expect(glyphBitmap('merge', 34)![0].length).toBeLessThanOrEqual(13);
    expect(glyphBitmap('merge', 14)![0].length).toBeLessThanOrEqual(7);
  });

  it('draws a symmetric Swiss cross that fits the flag', () => {
    for (const px of [3, 6, 10, 15, 24, 32]) {
      const cross = swissCross(px);
      expect(cross.length).toBeLessThan(px);
      expect(cross.length).toBe(cross[0].length);
      expect([...cross].reverse()).toEqual(cross);
      expect(cross.map((row) => [...row].reverse().join(''))).toEqual(cross);
    }
    // Arms longer than they are wide, like the real one.
    const cross = swissCross(24);
    expect(cross.findIndex((row) => row.startsWith('#'))).toBeGreaterThanOrEqual(cross[0].indexOf('#'));
  });

  it('stamps the cross in white and the glyphs in the eye colour', () => {
    const overlay = new PebbleOverlay(200);
    const marks: Mark[] = [
      { kind: 'cross', x: 150, y: 40, px: 24, t: 0 },
      { kind: 'hash', x: 60, y: 30, px: 18, t: 0 },
      { kind: 'merge', x: 150, y: 110, px: 34, t: 0 },
    ];
    drawMarks(overlay, 100, marks);
    expect(count(overlay, 11)).toBeGreaterThan(0);
    expect(count(overlay, INK.eye)).toBeGreaterThan(0);
    expect(count(overlay, INK.leafShadow)).toBeGreaterThan(0);
  });

  it('moves the droplets with the clip and keeps every mark on the canvas', () => {
    const drops = (t: number) => {
      const overlay = new PebbleOverlay(120);
      drawMarks(overlay, 60, [{ kind: 'drops', x: 12, y: 60, px: 30, t }]);
      return Array.from(overlay.cells).join('');
    };
    expect(drops(0)).not.toBe(drops(0.2));
    expect(drops(0)).toContain(String(INK.highlight + 1));

    const overlay = new PebbleOverlay(24);
    const offCanvas: Mark[] = (['cross', 'braces', 'merge', 'drops', 'wave'] as const).map((kind) => ({
      kind,
      x: -5,
      y: 40,
      px: 30,
      t: 0.3,
    }));
    expect(() => drawMarks(overlay, 12, offCanvas)).not.toThrow();
    expect(overlay.cells.length).toBe(24 * 24);
  });

  it('puts the glasses around the eyes without covering them', () => {
    for (const grid of [200, 120, 84]) {
      const frame = companionFrame(grid);
      const pose = sectionPose('learning', SECTION_STILL.learning);
      const eyes = eyesOf(grid, frame.bodyPx);

      const bare = new PebbleOverlay(grid);
      drawOverlay(bare, frame, pose, eyes);
      const worn = new PebbleOverlay(grid);
      drawOverlay(worn, frame, pose, eyes, (overlay) => drawGlasses(overlay, frame.bodyPx, eyes));

      const pupils = count(bare, INK.eye);
      expect(pupils).toBeGreaterThanOrEqual(2);
      // Rims are drawn in the eye colour too: with glasses there is more of it, never less.
      expect(count(worn, INK.eye)).toBeGreaterThan(pupils + 8);
      expect(lensSize(frame.bodyPx) % 2).toBe(1);
    }
  });

  it('leaves the glasses off where a lens would swallow the eye', () => {
    const frame = companionFrame(24);
    const eyes = eyesOf(24, frame.bodyPx);
    const overlay = new PebbleOverlay(24);
    drawGlasses(overlay, frame.bodyPx, eyes);
    expect(count(overlay, INK.eye)).toBe(0);
    // And when the face is turned away.
    const turned = new PebbleOverlay(200);
    drawGlasses(turned, 100, [{ x: 80, y: 90, visible: false }, { x: 110, y: 90, visible: true }]);
    expect(count(turned, INK.eye)).toBe(0);
  });
});

describe('tracker at the top', () => {
  it('keeps the first section active near the top, even when a later one crosses the line', () => {
    const states: string[] = [];
    const tracker = new SectionTracker(
      [{ state: 'about' }, { state: 'projects' }],
      { state: (s) => states.push(s), wave: () => {} },
      { initial: 0, scrollY: 0, debounceMs: 0, greetingMs: 2500, timers: { set: (f: () => void) => (f(), 0), clear: () => {} } },
    );
    tracker.setCrossing(1, true);
    tracker.scroll(10);
    expect(states).not.toContain('projects');
    tracker.scroll(200);
    expect(states).toContain('projects');
  });
});

describe('poke', () => {
  it('plays a reaction, ignores clicks while it plays, and allows the next one after', () => {
    const timeline = new CompanionTimeline('skills', 0);
    expect(timeline.poke(1)).toBe(true);
    expect(timeline.poke(1.5)).toBe(false);
    expect(timeline.poke(1 + REACTIONS.skills.length + 0.01)).toBe(true);
  });

  it('waits for a running transition and plays right after it', () => {
    const timeline = new CompanionTimeline('projects', 0);
    timeline.go('skills', 1);
    expect(timeline.poke(1.2)).toBe(false);
    const end = 1 + TRANSITION;
    const during = timeline.pose(end + 0.4);
    const idle = sectionPose('skills', 0.4 + (TRANSITION - PULL_START));
    expect(during.lift).toBeGreaterThan(idle.lift);
  });

  it('keeps the prop clip moving forward after a sped-up reaction', () => {
    const timeline = new CompanionTimeline('learning', 0);
    timeline.poke(1);
    const last = timeline.pose(1 + REACTIONS.learning.length - 0.001).held.clip;
    const after = timeline.pose(1 + REACTIONS.learning.length + 0.001).held.clip;
    expect(after).toBeGreaterThanOrEqual(last);
    expect(after - last).toBeLessThan(0.05);
  });
});

describe('projects laptop', () => {
  it('stays low in front of the face, watching the screen', () => {
    for (const t of [0, 0.3, 2, 5]) expect(sectionPose('projects', t).held.low).toBe(1);
  });

  it('is put away with the standard transition, no extra way out', () => {
    const at = (u: number) => transitionPose('projects', 'skills', u, 5);
    expect(at(0).held).toMatchObject({ prop: 'laptop', low: 1 });
    expect(at(TRANSITION).held.prop).toBe('cubes');
    expect(LAPTOP_OUT).toBeGreaterThan(0);
  });
});
