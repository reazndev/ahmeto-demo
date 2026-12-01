import { DOCUMENT, Injectable, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Ticker } from '@core/animation/ticker';
import { PixelScene, Rng, mulberry32, randomSeed } from '@shared/pixel';
import { sampleDots } from './dots';
import { Origin, Slot, match } from './morph';
import { Overlay } from './overlay';
import { MORPH_TOTAL, ParticleBuilder, Particles, TOTAL, Timetable, View, plot } from './particles';
import { paint, quantize } from './raster';

/** A <app-pixel-canvas>: its cells fly in live, so the scene keeps animating mid-flight. */
export interface LiveSource {
  readonly canvas: HTMLCanvasElement;
  /** Cell size and dot size in CSS pixels (--px-cell / --px-dot). */
  readonly cell: number;
  readonly dot: number;
  scene(): PixelScene;
  colors(): Uint32Array;
}

/** What gets hidden and rebuilt: the whole page on first load, only <main> on page switch. */
export type AssemblyScope = 'page' | 'main';

interface LiveFlight {
  source: LiveSource;
  time: Timetable;
}

interface Scroll {
  scrollX: number;
  scrollY: number;
}

/** DOM pixels are this many CSS pixels (--px-ui)... */
const BLOCK = 2;
/** ...unless that makes too many to move smoothly; then they're twice as coarse. */
const MAX_PARTICLES = 120_000;
/** Never wait longer than this many frames for icons and canvases to be ready... */
const MAX_WAIT_FRAMES = 30;
/** ...or this many milliseconds for fonts (it's preloaded in index.html, so normally far less). */
const MAX_FONT_WAIT = 250;
/**
 * The most the animation clock moves per drawn frame (seconds). Only there to swallow the hitch
 * right after sampling: set much lower, slow frames (many pixels) put the whole thing in slow
 * motion and the centre cluster seems to hang.
 */
const MAX_STEP = 1 / 20;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Page-load and page-switch transition, built from pixels: everything visible (text, pixel-UI
 * keys, icons, dotted borders, pixel canvases) is sampled into pixels that fly into place.
 *
 * - First load: the pixels start as a cluster in the middle of the viewport and fly out right away.
 * - Page switch: the old page is sampled just before it goes (NavigationStart), and its pixels
 *   rearrange themselves into the new page (see morph.ts).
 *
 * How:
 * 1. The scope is hidden before it paints: index.html starts with data-assembling="page", and
 *    a page switch sets data-assembling="main" in the same task as the route change. The scope
 *    stays laid out (opacity 0), so it can be measured and sampled. On a switch the old page's
 *    pixels hold the screen meanwhile.
 * 2. Wait for fonts and for anything holding the transition (hold()) to be ready.
 * 3. Sample: paint the visible part of the scope into an offscreen canvas (raster.ts), cut it
 *    into --px-ui pixels, add the CSS dot decorations (dots.ts). Pixel canvases are read live.
 * 4. Fly them on a fixed overlay, then swap it for the real page in one frame.
 *
 * A click or key press skips to the end. With prefers-reduced-motion nothing is hidden.
 */
@Injectable({ providedIn: 'root' })
export class PixelAssembly {
  private readonly ticker = inject(Ticker);
  private readonly document = inject(DOCUMENT);
  private readonly overlay = new Overlay(this.document);

  private readonly live = new Set<LiveSource>();
  private holds = 0;
  private run = 0;
  private firstLoad = true;
  /** The old page's pixels, captured when a navigation starts. */
  private previous?: Origin[];

  private particles?: Particles;
  private flights: LiveFlight[] = [];
  /** Old pixels without a counterpart: they fly along and vanish on arrival. */
  private strays?: Particles;
  private duration = TOTAL;
  private time = 0;
  private stopTicking?: () => void;
  private readonly at = { x: 0, y: 0 };
  private readonly skip = () => this.reveal();

  constructor() {
    inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationStart && !this.firstLoad) this.capture('main');
      if (!(event instanceof NavigationEnd)) return;
      void this.play(this.firstLoad ? 'page' : 'main');
      this.firstLoad = false;
    });
  }

  /** Called by each pixel canvas. Returns the unregister function. */
  register(source: LiveSource): () => void {
    this.live.add(source);
    return () => {
      this.live.delete(source);
      this.flights = this.flights.filter((f) => f.source !== source);
    };
  }

  /**
   * Hold the next transition until the returned function is called, for things that aren't
   * drawn yet (an icon loading, a canvas waiting for its size). Safe to call more than once.
   */
  hold(): () => void {
    this.holds++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.holds--;
    };
  }

  async play(scope: AssemblyScope): Promise<void> {
    const run = ++this.run;
    this.stop();
    const origins = this.previous;
    this.previous = undefined;
    const html = this.document.documentElement;
    if (!this.motionAllowed()) {
      this.overlay.hide();
      delete html.dataset['assembling'];
      return;
    }
    html.dataset['assembling'] = scope;
    // The old page is gone already: its pixels stand in until the new page is ready.
    if (origins?.length) this.still(origins);
    else this.overlay.hide();

    await this.fontsReady();
    for (let frame = 0; frame < MAX_WAIT_FRAMES; frame++) {
      await nextFrame();
      if (run !== this.run) return;
      // At least two frames, so the new route has rendered and settled its layout.
      if (frame >= 1 && this.holds === 0) break;
    }
    // Again: the new route's text may only have started loading its font once it rendered.
    await this.fontsReady();
    if (run !== this.run) return;

    const root = this.document.querySelector(`[data-assembly-scope="${scope}"]`);
    if (!root || !this.start(root, origins)) this.reveal();
  }

  /** Remember what the scope looks like right now, as pixels on screen. */
  private capture(scope: AssemblyScope): void {
    this.previous = undefined;
    const root = this.document.querySelector(`[data-assembly-scope="${scope}"]`);
    if (!root || !this.motionAllowed()) return;
    const view = this.viewport();
    const scroll = this.scroll();
    const p = this.sample(root, view, scroll, true).build();
    const origins: Origin[] = new Array(p.n);
    for (let i = 0; i < p.n; i++) {
      origins[i] = {
        x: p.x[i] - scroll.scrollX,
        y: p.y[i] - scroll.scrollY,
        size: p.size[i],
        color: p.color[i],
      };
    }
    this.previous = origins;
  }

  /**
   * Everything visible in root as pixels (document coordinates). Pixel canvases are left out
   * unless `withLive`, since those normally fly in live.
   */
  private sample(root: Element, view: View, scroll: Scroll, withLive: boolean): ParticleBuilder {
    const { scrollX, scrollY } = scroll;
    const builder = new ParticleBuilder();
    const raster = this.raster(view);
    paint(root, raster);
    for (const block of [BLOCK, BLOCK * 2]) {
      builder.clear();
      quantize(raster, block, scrollX, scrollY, (x, y, color) =>
        builder.push(x, y, block, block, color),
      );
      if (builder.length <= MAX_PARTICLES) break;
    }
    sampleDots(root, view, scrollX, scrollY, (...args) => builder.push(...args));

    if (withLive) {
      for (const source of this.liveIn(root, view)) {
        const { cells, cols } = source.scene().grid;
        const colors = source.colors();
        const r = source.canvas.getBoundingClientRect();
        const left = Math.round(r.left) + scrollX;
        const top = Math.round(r.top) + scrollY;
        for (let i = 0; i < cells.length; i++) {
          if (cells[i] === 0) continue;
          const x = left + (i % cols) * source.cell;
          const y = top + ((i / cols) | 0) * source.cell;
          builder.push(x, y, source.dot, source.cell, colors[cells[i]]);
        }
      }
    }
    return builder;
  }

  private start(root: Element, origins?: Origin[]): boolean {
    const view = this.viewport();
    const scroll = this.scroll();
    const rng = mulberry32(randomSeed());

    this.particles = this.sample(root, view, scroll, false).build();
    this.flights = this.liveIn(root, view).map((source) => {
      const { cols, rows } = source.scene().grid;
      return { source, time: new Timetable(cols * rows) };
    });
    if (this.particles.n === 0 && this.flights.length === 0) return false;

    if (origins?.length) {
      this.morph(origins, scroll, rng);
      this.duration = MORPH_TOTAL;
    } else {
      this.gather(scroll, rng, view);
      this.duration = TOTAL;
    }

    this.time = 0;
    this.stopTicking = this.ticker.add((dt) => this.frame(dt));
    addEventListener('pointerdown', this.skip, { capture: true });
    addEventListener('keydown', this.skip, { capture: true });
    this.frame(0);
    return true;
  }

  /** First load: every pixel starts in the centre cluster. */
  private gather({ scrollX, scrollY }: Scroll, rng: Rng, view: View): void {
    const p = this.particles!;
    for (let i = 0; i < p.n; i++) p.time.plan(i, rng, p.x[i] - scrollX, p.y[i] - scrollY, view);
    for (const flight of this.flights) this.gatherLive(flight, rng, view);
  }

  private gatherLive({ source, time }: LiveFlight, rng: Rng, view: View): void {
    const { cols } = source.scene().grid;
    const r = source.canvas.getBoundingClientRect();
    for (let i = 0; i < time.n; i++) {
      const tx = r.left + (i % cols) * source.cell;
      const ty = r.top + Math.floor(i / cols) * source.cell;
      time.plan(i, rng, tx, ty, view);
    }
  }

  /** Page switch: every pixel starts where some pixel of the old page was. */
  private morph(origins: Origin[], { scrollX, scrollY }: Scroll, rng: Rng): void {
    const slots: Slot[] = [];
    const p = this.particles!;
    for (let i = 0; i < p.n; i++) {
      slots.push({
        time: p.time,
        i,
        x: p.x[i] - scrollX,
        y: p.y[i] - scrollY,
        step: p.step[i],
        color: p.color[i],
      });
    }
    for (const { source, time } of this.flights) {
      const { cells, cols } = source.scene().grid;
      const colors = source.colors();
      const r = source.canvas.getBoundingClientRect();
      for (let i = 0; i < time.n; i++) {
        const x = Math.round(r.left) + (i % cols) * source.cell;
        const y = Math.round(r.top) + ((i / cols) | 0) * source.cell;
        slots.push({ time, i, x, y, step: source.cell, color: colors[cells[i]] ?? 0 });
      }
    }

    const strays = match(slots, origins, rng);
    const builder = new ParticleBuilder();
    for (const { from, to } of strays) {
      builder.push(to.x + scrollX, to.y + scrollY, from.size, to.step, from.color);
    }
    this.strays = builder.build();
    strays.forEach(({ from }, k) => this.strays!.time.planFrom(k, rng, from.x, from.y));
  }

  private frame(dt: number): void {
    // Never skip ahead more than one frame's worth: a slow frame (the first one comes right after
    // sampling the page) would otherwise jump past a good part of a sub-second animation.
    this.time += Math.min(dt, MAX_STEP);
    const t = this.time;
    const view = this.viewport();
    const { pixels, width, height } = this.overlay.begin(view);
    const { scrollX, scrollY } = this.scroll();
    const at = this.at;

    const s = this.strays;
    if (s) {
      for (let i = 0; i < s.n; i++) {
        if (s.time.arrived(i, t)) continue;
        if (s.time.locate(i, t, s.x[i] - scrollX, s.y[i] - scrollY, s.step[i], at))
          plot(pixels, width, height, at.x, at.y, s.size[i], s.color[i]);
      }
    }

    const p = this.particles;
    if (p) {
      for (let i = 0; i < p.n; i++) {
        if (p.time.locate(i, t, p.x[i] - scrollX, p.y[i] - scrollY, p.step[i], at))
          plot(pixels, width, height, at.x, at.y, p.size[i], p.color[i]);
      }
    }

    for (const flight of this.flights) {
      const { source, time } = flight;
      const { cells, cols } = source.scene().grid;
      // Rebuilt at a new size mid-flight (window resize): start it over from the centre.
      if (cells.length !== time.n) {
        flight.time = new Timetable(cells.length);
        this.gatherLive(flight, mulberry32(randomSeed()), view);
      }
      const colors = source.colors();
      const rect = source.canvas.getBoundingClientRect();
      const left = Math.round(rect.left);
      const top = Math.round(rect.top);
      for (let i = 0; i < cells.length; i++) {
        const color = cells[i];
        if (color === 0) continue;
        const tx = left + (i % cols) * source.cell;
        const ty = top + ((i / cols) | 0) * source.cell;
        if (flight.time.locate(i, t, tx, ty, source.cell, at))
          plot(pixels, width, height, at.x, at.y, source.dot, colors[color]);
      }
    }

    this.overlay.present();
    if (t >= this.duration) this.reveal();
  }

  /** Show captured pixels where they were, unmoving. */
  private still(origins: Origin[]): void {
    const { pixels, width, height } = this.overlay.begin(this.viewport());
    for (const o of origins) plot(pixels, width, height, o.x, o.y, o.size, o.color);
    this.overlay.present();
  }

  /**
   * Swap the overlay for the real page in the same frame. No crossfade: the pixelated and the
   * real text overlapping reads as a second, blurry transition.
   */
  private reveal(): void {
    this.stop();
    delete this.document.documentElement.dataset['assembling'];
    this.overlay.hide();
  }

  private stop(): void {
    this.stopTicking?.();
    this.stopTicking = undefined;
    this.particles = undefined;
    this.strays = undefined;
    this.flights = [];
    removeEventListener('pointerdown', this.skip, { capture: true });
    removeEventListener('keydown', this.skip, { capture: true });
  }

  private liveIn(root: Element, view: View): LiveSource[] {
    return [...this.live].filter((s) => root.contains(s.canvas) && this.onScreen(s.canvas, view));
  }

  /** Fonts loaded, or MAX_FONT_WAIT passed: a slow font shouldn't keep the page blank. */
  private fontsReady(): Promise<unknown> {
    const fonts = this.document.fonts;
    if (!fonts || fonts.status === 'loaded') return Promise.resolve();
    return Promise.race([fonts.ready, delay(MAX_FONT_WAIT)]);
  }

  private motionAllowed(): boolean {
    return (
      typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private raster(view: View): CanvasRenderingContext2D {
    const canvas = this.document.createElement('canvas');
    canvas.width = view.width;
    canvas.height = view.height;
    return canvas.getContext('2d', { willReadFrequently: true })!;
  }

  private onScreen(el: Element, view: View): boolean {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < view.height && r.left < view.width;
  }

  private viewport(): View {
    return { width: this.document.documentElement.clientWidth, height: innerHeight };
  }

  private scroll(): Scroll {
    return { scrollX: Math.round(scrollX), scrollY: Math.round(scrollY) };
  }
}
