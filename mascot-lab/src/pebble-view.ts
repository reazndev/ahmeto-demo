import {
  MAX_PIXEL_SIZE,
  PebbleFrame,
  PebblePose,
  PebbleState,
  STATIC_TIME,
  heroFrame,
  mixPose,
  pebblePose,
} from './pebble-pose';
import type { PebbleRenderer } from './pebble-renderer';

const FPS = 30; // pixel motion reads fine, and calmer, below 60
const BLEND = 0.3; // seconds to ease from one state into the next

export interface PebbleOptions {
  state: PebbleState;
  /**
   * Size of an art-pixel in reference pixels: 5 is the default density (the body is 100
   * art-pixels tall), 8 and 10 are the chunkier variants. It can only go coarser than 5.
   */
  pixelSize: number;
  /** Turn towards the pointer while idle. */
  interactive: boolean;
  /** Freeze at this many seconds into the state instead of animating. For stills and screenshots. */
  frame: number | null;
  /** Folder of the static sprites (`{state}-hero.png`), shown until WebGL is up, or instead of it. */
  sprites: string;
}

const DEFAULTS: PebbleOptions = {
  state: 'idle',
  pixelSize: 5,
  interactive: true,
  frame: null,
  sprites: 'output',
};

/**
 * Pebble, the mascot, as a live view: a 3D river stone turned into pixel art by a palette and
 * dither pass (see pebble-renderer.ts and pebble-shaders.ts). Plain DOM, no framework; a
 * component in any framework only has to create one of these and forward its inputs to `set()`.
 *
 * Give the host element a width; it is square (see pebble.css). The canvas inside is scaled so
 * that every art-pixel covers a whole number of device pixels, so it can end up a little smaller
 * than the host.
 *
 * three.js is loaded on demand. Until it arrives, and whenever WebGL is missing, a static sprite
 * of the same state is shown instead. With prefers-reduced-motion one still frame is drawn per
 * state. Rendering stops while the host is off screen or the tab is hidden.
 */
export class PebbleView {
  /** Number of frames drawn so far. For tests and the screenshot script. */
  renderCount = 0;

  private readonly options: PebbleOptions;
  private readonly canvas = document.createElement('canvas');
  private readonly poster = document.createElement('img');
  private readonly dots = document.createElement('span');
  private readonly cleanup: (() => void)[] = [];

  private renderer?: PebbleRenderer;
  private grid?: PebbleFrame;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private onScreen = false;
  private destroyed = false;
  private raf = 0;
  private lastTick = 0;

  private clock = 0;
  private sinceDraw = 0;
  private stateStart = 0;
  private lastPose?: PebblePose;
  private blendFrom?: PebblePose;

  // Where the pointer is, relative to Pebble (-1 to 1), and the eased version the head follows.
  private readonly pointer = { x: 0, y: 0 };
  private readonly look = { x: 0, y: 0 };

  constructor(
    private readonly host: HTMLElement,
    options: Partial<PebbleOptions> = {},
  ) {
    this.options = { ...DEFAULTS, ...options };

    host.classList.add('pebble');
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', 'Pebble, a small river stone with a leaf on top');

    const stage = document.createElement('div');
    stage.className = 'pebble-stage';
    this.poster.className = 'pebble-poster';
    this.poster.alt = '';
    this.canvas.setAttribute('aria-hidden', 'true');
    // The three loading dots are plain HTML under the canvas, not part of the 3D.
    this.dots.className = 'pebble-dots';
    this.dots.setAttribute('aria-hidden', 'true');
    this.dots.append(...[0, 1, 2].map(() => document.createElement('i')));
    stage.append(this.poster, this.canvas, this.dots);
    host.replaceChildren(stage);
    this.applyState();

    const sync = () => this.sync();
    const relayout = () => {
      this.layout();
      this.sync();
    };

    const resize = new ResizeObserver(relayout);
    resize.observe(host);
    // Only animate while on screen and while the tab is showing.
    const visibility = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.sync();
    });
    visibility.observe(host);

    const onPointer = (event: PointerEvent) => this.trackPointer(event);
    // Three restores its own state after a lost context; the frame just has to be drawn again.
    const onContextLost = (event: Event) => event.preventDefault();
    document.addEventListener('visibilitychange', sync);
    this.reducedMotion.addEventListener('change', sync);
    addEventListener('pointermove', onPointer, { passive: true });
    this.canvas.addEventListener('webglcontextlost', onContextLost);
    this.canvas.addEventListener('webglcontextrestored', sync);

    this.cleanup.push(
      () => resize.disconnect(),
      () => visibility.disconnect(),
      () => document.removeEventListener('visibilitychange', sync),
      () => this.reducedMotion.removeEventListener('change', sync),
      () => removeEventListener('pointermove', onPointer),
      () => this.canvas.removeEventListener('webglcontextlost', onContextLost),
      () => this.canvas.removeEventListener('webglcontextrestored', sync),
    );

    void this.start();
  }

  /** Change any of the options. A new state eases in from wherever the last one left off. */
  set(options: Partial<PebbleOptions>): void {
    const stateChanged = options.state !== undefined && options.state !== this.options.state;
    Object.assign(this.options, options);
    if (stateChanged) {
      this.blendFrom = this.lastPose;
      this.stateStart = this.clock;
      this.applyState();
    }
    this.layout();
    this.sync();
    // Paused off screen, a changed option still needs its one frame.
    if (!this.raf && !this.still) this.draw();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((undo) => undo());
    this.renderer?.dispose();
    this.renderer = undefined;
    this.host.replaceChildren();
    this.host.classList.remove('pebble', 'is-live');
  }

  /** Load three.js and start rendering. Without WebGL the static sprite simply stays. */
  private async start(): Promise<void> {
    try {
      const { PebbleRenderer, PEBBLE_CONTEXT } = await import('./pebble-renderer');
      if (this.destroyed) return;
      const context = this.canvas.getContext('webgl2', PEBBLE_CONTEXT);
      if (!context) return;
      this.renderer = new PebbleRenderer(this.canvas, context);
    } catch {
      return;
    }
    this.layout();
    this.sync();
  }

  private applyState(): void {
    const { state, sprites } = this.options;
    this.poster.src = `${sprites}/${state}-hero.png`;
    this.dots.hidden = state !== 'loading';
  }

  /** Pick the frame for the current size and density, and size the canvas in whole device pixels. */
  private layout(): void {
    const width = this.host.clientWidth;
    if (!width) return;
    const dpr = devicePixelRatio || 1;
    // A host too small for the requested density gets a coarser one rather than a clipped canvas.
    const fit = Math.min(MAX_PIXEL_SIZE, 800 / (width * dpr));
    const frame = heroFrame(Math.max(this.options.pixelSize, fit));
    const scale = Math.max(1, Math.floor((width * dpr) / frame.grid));

    this.grid = frame;
    this.renderer?.setFrame(frame);
    const art = scale / dpr; // CSS pixels per art-pixel
    const dot = Math.max(1, Math.round(frame.bodyPx * 0.03)) * art;
    this.host.style.setProperty('--pebble-size', `${frame.grid * art}px`);
    this.host.style.setProperty('--pebble-dot', `${dot}px`);
  }

  private get still(): boolean {
    return this.options.frame !== null || this.reducedMotion.matches;
  }

  /** Start or stop the loop to match the current conditions; draw once when it should stand still. */
  private sync(): void {
    if (!this.renderer || !this.grid || this.destroyed) return;
    const run = !this.still && this.onScreen && !document.hidden;

    if (run && !this.raf) {
      this.lastTick = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    } else if (!run && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (this.still || !this.lastPose) this.draw();
  }

  private readonly tick = (now: number): void => {
    // Clamped, so nothing jumps after a pause.
    const dt = Math.min((now - this.lastTick) / 1000, 0.1);
    this.lastTick = now;
    this.clock += dt;
    this.sinceDraw += dt;

    const ease = 1 - Math.exp(-dt * 5);
    this.look.x += (this.pointer.x - this.look.x) * ease;
    this.look.y += (this.pointer.y - this.look.y) * ease;

    if (this.sinceDraw >= 1 / FPS - 0.002) {
      this.sinceDraw = 0;
      this.draw();
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    if (!this.renderer || !this.grid) return;
    const { state, frame, interactive } = this.options;
    const frozen = frame ?? (this.reducedMotion.matches ? STATIC_TIME[state] : null);

    let pose: PebblePose;
    if (frozen !== null) {
      pose = pebblePose(state, frozen);
    } else {
      const t = this.clock - this.stateStart;
      pose = pebblePose(state, t);
      if (state === 'idle' && interactive) {
        pose.yaw += this.look.x * 0.45;
        pose.pitch += this.look.y * 0.14;
      }
      if (this.blendFrom && t < BLEND) pose = mixPose(this.blendFrom, pose, t / BLEND);
    }

    this.renderer.render(pose);
    this.lastPose = pose;
    this.renderCount++;
    this.host.classList.add('is-live');
  }

  private trackPointer(event: PointerEvent): void {
    const box = this.host.getBoundingClientRect();
    const dx = (event.clientX - (box.left + box.width / 2)) / (innerWidth / 2);
    const dy = (event.clientY - (box.top + box.height / 2)) / (innerHeight / 2);
    this.pointer.x = Math.max(-1, Math.min(1, dx));
    this.pointer.y = Math.max(-1, Math.min(1, dy));
  }
}
