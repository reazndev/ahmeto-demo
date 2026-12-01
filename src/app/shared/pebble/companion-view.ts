import {
  CompanionPose,
  CompanionTimeline,
  SectionState,
  companionFrame,
} from './companion-pose';
import { CompanionMood, applyMood } from './companion-mood';
import { PebbleFrame } from './pebble-pose';
import type { PebbleRenderer } from './pebble-renderer';

const FPS = 30; // as in pebble-view.ts: pixel motion reads fine, and calmer, below 60
/** CSS pixels per art-pixel. The companion is always drawn at this size; a smaller stage is coarser. */
const ART_PIXEL = 2;
/** From this many art-pixels across the stage shows the `full` poster, below it the `scaled` one. */
const FULL_GRID = 100;

export interface StageOptions {
  state: SectionState;
  /** Folder of the posters (`{state}-full.png`, `{state}-scaled.png`), shown until WebGL is up. */
  sprites: string;
  /** Turn towards the pointer. */
  interactive: boolean;
  /** Show the little bonsai under the watering can. Lab demo only. */
  bonsai: boolean;
}

/**
 * The live 3D stage of the companion: a canvas that plays a CompanionTimeline through Pebble's
 * renderer. Plain DOM. It fills the element it is given (which must be square) with a canvas
 * snapped to whole device pixels per art-pixel.
 *
 * three.js is loaded on demand; until it arrives, and whenever WebGL is missing, the poster of
 * the state is shown. Rendering stops while the tab is hidden.
 */
export class CompanionStage {
  /** Number of frames drawn so far. For tests and the screenshot script. */
  renderCount = 0;
  readonly timeline: CompanionTimeline;

  private readonly canvas = document.createElement('canvas');
  private readonly poster = document.createElement('img');
  private readonly cleanup: (() => void)[] = [];

  private renderer?: PebbleRenderer;
  private frame?: PebbleFrame;
  private frozen: (() => CompanionPose) | null = null;
  private mood: CompanionMood | null = null;
  private moodSince = 0;
  private destroyed = false;
  private raf = 0;
  private lastTick = 0;
  private clock = 0;
  private sinceDraw = 0;

  // Where the pointer is, relative to Pebble (-1 to 1), and the eased version the head follows.
  private readonly pointer = { x: 0, y: 0 };
  private readonly look = { x: 0, y: 0 };

  constructor(
    private readonly element: HTMLElement,
    private readonly options: StageOptions,
  ) {
    this.timeline = new CompanionTimeline(options.state);

    this.poster.className = 'pebble-companion-poster';
    this.poster.alt = '';
    this.canvas.setAttribute('aria-hidden', 'true');
    element.replaceChildren(this.poster, this.canvas);
    this.layout();

    const sync = () => this.sync();
    const relayout = () => {
      this.layout();
      this.sync();
    };
    const resize = new ResizeObserver(relayout);
    resize.observe(element);
    const onPointer = (event: PointerEvent) => this.trackPointer(event);
    const onContextLost = (event: Event) => event.preventDefault();
    document.addEventListener('visibilitychange', sync);
    addEventListener('pointermove', onPointer, { passive: true });
    this.canvas.addEventListener('webglcontextlost', onContextLost);
    this.canvas.addEventListener('webglcontextrestored', sync);

    this.cleanup.push(
      () => resize.disconnect(),
      () => document.removeEventListener('visibilitychange', sync),
      () => removeEventListener('pointermove', onPointer),
      () => this.canvas.removeEventListener('webglcontextlost', onContextLost),
      () => this.canvas.removeEventListener('webglcontextrestored', sync),
    );

    void this.start();
  }

  /** Change to another section state, with the spin-and-swap transition. */
  go(state: SectionState): void {
    this.timeline.go(state, this.clock);
    this.setPoster();
    this.sync();
  }

  /** A short wave of the leaf. */
  wave(): void {
    this.timeline.wave(this.clock);
  }

  /** Pebble was clicked: the reaction of the current state. Returns whether it started. */
  poke(): boolean {
    return this.timeline.poke(this.clock);
  }

  /** Lay a mood over the section state (while Pebble says something), or `null` to drop it. */
  setMood(mood: CompanionMood | null): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.moodSince = this.clock;
  }

  /** Show one fixed pose instead of playing the timeline, or `null` to play again. For stills. */
  freeze(pose: (() => CompanionPose) | null): void {
    this.frozen = pose;
    this.sync();
    if (pose) this.draw();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((undo) => undo());
    this.renderer?.dispose();
    this.renderer = undefined;
    this.element.replaceChildren();
    this.element.classList.remove('is-live');
  }

  /** Load three.js and start rendering. Without WebGL the poster simply stays. */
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

  /** Size the canvas in whole device pixels per art-pixel; the density follows from the size. */
  private layout(): void {
    const width = this.element.clientWidth;
    if (!width) return;
    const dpr = devicePixelRatio || 1;
    const scale = Math.max(1, Math.round(ART_PIXEL * dpr));
    const grid = Math.floor((width * dpr) / scale / 2) * 2;
    if (grid < 8) return;

    this.frame = companionFrame(grid);
    this.renderer?.setFrame(this.frame);
    this.element.style.setProperty('--companion-canvas', `${(grid * scale) / dpr}px`);
    this.setPoster();
  }

  private setPoster(): void {
    const size = (this.frame?.grid ?? FULL_GRID) >= FULL_GRID ? 'full' : 'scaled';
    const src = `${this.options.sprites}/${this.timeline.target}-${size}.png`;
    if (this.poster.getAttribute('src') !== src) this.poster.src = src;
  }

  /** Start or stop the loop to match the current conditions; draw once when it should stand still. */
  private sync(): void {
    if (!this.renderer || !this.frame || this.destroyed) return;
    const run = !this.frozen && !document.hidden;

    if (run && !this.raf) {
      this.lastTick = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    } else if (!run && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (this.frozen || !this.renderCount) this.draw();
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
    if (!this.renderer || !this.frame) return;

    let pose: CompanionPose;
    if (this.frozen) {
      pose = this.frozen();
    } else {
      pose = this.timeline.pose(this.clock);
      if (this.options.interactive) {
        pose.yaw += this.look.x * 0.45 * pose.held.look;
        pose.pitch += this.look.y * 0.14 * pose.held.look;
      }
      if (this.mood) applyMood(pose, this.mood, this.clock - this.moodSince);
    }
    pose.held.bonsai = this.options.bonsai;

    this.renderer.render(pose);
    this.renderCount++;
    this.element.classList.add('is-live');
  }

  private trackPointer(event: PointerEvent): void {
    const box = this.element.getBoundingClientRect();
    const dx = (event.clientX - (box.left + box.width / 2)) / (innerWidth / 2);
    const dy = (event.clientY - (box.top + box.height / 2)) / (innerHeight / 2);
    this.pointer.x = Math.max(-1, Math.min(1, dx));
    this.pointer.y = Math.max(-1, Math.min(1, dy));
  }
}
