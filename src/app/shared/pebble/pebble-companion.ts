import { CompanionMood } from './companion-mood';
import { CompanionPose, SectionState } from './companion-pose';
import {
  ACTIVATION_MARGIN,
  CompanionMode,
  SectionTracker,
  companionMode,
  sectionAtLine,
} from './companion-tracker';
import { CompanionStage } from './companion-view';

export interface CompanionSection {
  /** The section on the page. */
  element: Element;
  /** The state Pebble takes while the visitor reads it. */
  state: SectionState;
  /**
   * For the intro: `{ state: 'hello', then: 'about' }` greets on load, changes to `then` after
   * `greetingMs` or on the first scroll, and from then on only ever shows `then`.
   */
  then?: SectionState;
  /** What Pebble drifts towards while this section is active. Defaults to the section itself. */
  anchor?: Element;
  /**
   * How far Pebble follows the anchor away from the middle of the viewport, 0 (stays put) to 1
   * (centres on it). Defaults to `stickiness` in the options.
   */
  stick?: number;
}

export interface CompanionOptions {
  sections: CompanionSection[];
  /** Folder of the static images: `{state}-64.png`, `{state}-full.png`, `{state}-scaled.png`. */
  sprites: string;
  /** Turn towards the pointer. */
  interactive: boolean;
  /** The active section has to stay put for this long before Pebble reacts. */
  debounceMs: number;
  /** How long `hello` lasts when the visitor does not scroll. */
  greetingMs: number;
  /** Show the little bonsai under the watering can. Lab demo only. */
  bonsai: boolean;
  /** Default share of the way Pebble moves towards the active section (1: right beside it). */
  stickiness: number;
  /** Called when a click on Pebble starts a reaction, with the state it reacted in. */
  onPoke?: (state: SectionState) => void;
  /** Accessible names, so the host can pass them in the page language. */
  labels: CompanionLabels;
}

export interface CompanionLabels {
  /** The picture of Pebble. */
  stage: string;
  /** The button on Pebble's body that starts a reaction. */
  poke: string;
  /** The docked sprite, while Pebble is visible / hidden. */
  hide: string;
  show: string;
}

const LABELS: CompanionLabels = {
  stage: 'Pebble, a small river stone with a leaf on top',
  poke: 'Poke Pebble',
  hide: 'Hide Pebble',
  show: 'Show Pebble',
};

const DEFAULTS: Omit<CompanionOptions, 'sections'> = {
  sprites: 'output/sections',
  interactive: true,
  debounceMs: 250,
  greetingMs: 2500,
  bonsai: false,
  stickiness: 1,
  labels: LABELS,
};

/** Whether the page cannot scroll any further down. */
const atBottomOfPage = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 2;

/** How far below the middle of the stage Pebble's body is, as a share of the stage. */
const BODY_BELOW_CENTRE = 0.17;
/** Pixels Pebble keeps from the top and bottom of the viewport. */
const EDGE = 12;
/** Seconds for the drift to cover about two thirds of the way: soft, a little behind the page. */
const FOLLOW_LAG = 0.35;

/** How the docked sprite ducks while it changes: milliseconds below the edge. */
const DOCK_SWAP = 160;

/**
 * Pebble as a companion that follows the page: it sits in the margin to the right of the content
 * column and changes its prop to match the section the visitor is reading. Framework-free; a
 * component only has to create one with the section elements and destroy it again.
 *
 * - The active section is the one crossing a line 40% down the viewport, after it has stayed
 *   there for `debounceMs` (companion-tracker.ts). At the very bottom the last section wins.
 * - Window 1360px or wider: the live 3D view. 1180 to 1360px: the same, smaller and coarser.
 *   Narrower: the 3D view at 112px, docked bottom-right; tap it to hide it.
 * - prefers-reduced-motion: a static image per section, no spin.
 * - Rendering stops while the tab is hidden.
 *
 * The host must be an empty element outside the content column. It is `position: fixed` and
 * ignores the pointer, except for the docked sprite (companion.css).
 */
export class PebbleCompanion {
  private readonly options: CompanionOptions;
  private tracker!: SectionTracker<SectionState>;
  private observer?: IntersectionObserver;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly cleanup: (() => void)[] = [];

  private shown: SectionState;
  private forced: SectionState | null = null;
  private layoutMode?: CompanionMode;
  private live = false;
  /** Docked, with the live 3D stage inside the corner button (not reduced motion). */
  private dockLive = false;
  private stage?: CompanionStage;
  private still?: HTMLImageElement;
  private dock?: HTMLButtonElement;
  private dockTimer = 0;
  private frozen: (() => CompanionPose) | null = null;
  private currentMood: CompanionMood | null = null;
  private drift = 0;
  private driftFrame = 0;
  private driftTime = 0;

  constructor(
    private readonly host: HTMLElement,
    options: Partial<CompanionOptions> & Pick<CompanionOptions, 'sections'>,
  ) {
    this.options = { ...DEFAULTS, ...options };
    const { sections, debounceMs, greetingMs } = this.options;
    host.classList.add('pebble-companion');

    this.track(sections, true);
    this.shown = this.tracker.current;

    const onScroll = () => this.tracker.scroll(scrollY, atBottomOfPage());
    const relayout = () => this.layout();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', relayout);
    this.reducedMotion.addEventListener('change', relayout);
    this.cleanup.push(
      () => removeEventListener('scroll', onScroll),
      () => removeEventListener('resize', relayout),
      () => this.reducedMotion.removeEventListener('change', relayout),
    );

    this.layout();
    this.follow();
  }

  /**
   * Follow other sections, e.g. after a navigation, without rebuilding anything: the 3D stage,
   * its canvas and WebGL context stay, so Pebble never disappears. It drifts to the new section
   * and changes state with the usual spin. The greeting does not play again.
   */
  setSections(sections: CompanionSection[]): void {
    if (sections.length === 0) return;
    this.options.sections = sections;
    this.track(sections, false);
    if (!this.forced) this.show(this.tracker.current);
  }

  /** Track `sections`: which one the visitor is reading. Replaces any earlier tracking. */
  private track(sections: CompanionSection[], greet: boolean): void {
    this.observer?.disconnect();
    this.tracker?.destroy();
    const { debounceMs, greetingMs } = this.options;

    // Where the page is right now, so a reload half-way down does not start with a greeting.
    const rects = sections.map((section) => section.element.getBoundingClientRect());
    const under = sectionAtLine(rects, innerHeight);
    // Near the top the intro wins, even when it is too short to reach the activation line.
    const initial =
      scrollY <= 80 ? 0 : under >= 0 ? under : atBottomOfPage() && scrollY > 0 ? sections.length - 1 : 0;

    this.tracker = new SectionTracker<SectionState>(
      // After a navigation the intro goes straight to its `then` state: no second hello.
      sections.map(({ state, then }) => (greet ? { state, then } : { state: then ?? state })),
      {
        state: (state) => {
          if (!this.forced) this.show(state);
        },
        wave: () => this.stage?.wave(),
      },
      { initial, scrollY, debounceMs, greetingMs },
    );

    const index = new Map(sections.map((section, i) => [section.element, i]));
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const i = index.get(entry.target);
          if (i !== undefined) this.tracker.setCrossing(i, entry.isIntersecting);
        }
      },
      { rootMargin: ACTIVATION_MARGIN, threshold: 0 },
    );
    sections.forEach((section) => this.observer!.observe(section.element));
  }

  /** The state Pebble is in, or on its way to. */
  get state(): SectionState {
    return this.shown;
  }

  /** `full`, `scaled` or `docked`, by the width of the window. */
  get mode(): CompanionMode {
    return this.layoutMode!;
  }

  /** Whether the full-size 3D view is up (not docked, no reduced motion). */
  get is3d(): boolean {
    return this.live;
  }

  /** Frames drawn and transitions started so far. For tests and the screenshot script. */
  get renderCount(): number {
    return this.stage?.renderCount ?? 0;
  }

  get transitions(): number {
    return this.stage?.timeline.transitions ?? 0;
  }

  /** Pin Pebble to one state whatever the page does, or pass `null` to follow the page again. */
  force(state: SectionState | null): void {
    this.forced = state;
    this.show(state ?? this.tracker.current);
  }

  /** Show one fixed pose in the 3D view, or `null` to play again. For reproducible screenshots. */
  freeze(pose: (() => CompanionPose) | null): void {
    this.frozen = pose;
    this.stage?.freeze(pose);
  }

  /** Smile, worry or cry over whatever the section shows, or `null` to stop. Only the 3D view. */
  mood(mood: CompanionMood | null): void {
    this.currentMood = mood;
    this.stage?.setMood(mood);
  }

  wave(): void {
    this.stage?.wave();
  }

  /** What a click on Pebble does: the current state's reaction. */
  poke(): void {
    if (this.stage?.poke()) this.options.onPoke?.(this.shown);
  }

  /** Switch the accessible names (e.g. on a language change) without rebuilding Pebble. */
  setLabels(labels: CompanionLabels): void {
    this.options.labels = labels;
    this.host.querySelector('.pebble-companion-stage')?.setAttribute('aria-label', labels.stage);
    this.host.querySelector('.pebble-companion-hit')?.setAttribute('aria-label', labels.poke);
    this.dock?.setAttribute('aria-label', this.host.classList.contains('is-hidden') ? labels.show : labels.hide);
  }

  destroy(): void {
    cancelAnimationFrame(this.driftFrame);
    this.host.style.removeProperty('translate');
    this.observer?.disconnect();
    this.tracker.destroy();
    this.cleanup.forEach((undo) => undo());
    clearTimeout(this.dockTimer);
    this.stage?.destroy();
    this.host.replaceChildren();
    this.host.classList.remove('pebble-companion');
    delete this.host.dataset['mode'];
    delete this.host.dataset['state'];
  }

  private show(state: SectionState): void {
    if (state === this.shown) return;
    this.shown = state;
    this.host.dataset['state'] = state;
    this.stage?.go(state);
    if (this.still) this.still.src = this.image(this.layoutMode === 'full' ? 'full' : 'scaled');
    if (this.dock && !this.stage) this.swapDocked();
  }

  /**
   * Drift towards the active section: Pebble's resting place is the middle of the margin, and it
   * moves a share (`stick`) of the way towards the section's anchor, eased so it trails the page a
   * little. Only beside the column; the docked sprite stays in its corner.
   */
  private follow(): void {
    this.driftFrame = requestAnimationFrame((now) => {
      this.follow();
      const dt = this.driftTime ? Math.min(0.1, (now - this.driftTime) / 1000) : 1;
      this.driftTime = now;
      const target = this.layoutMode === 'docked' ? 0 : this.driftTarget();
      const ease = this.reducedMotion.matches ? 1 : 1 - Math.exp(-dt / FOLLOW_LAG);
      const next = this.drift + (target - this.drift) * ease;
      if (Math.round(next) !== Math.round(this.drift) || this.drift === 0) {
        this.host.style.translate = `0 ${Math.round(next)}px`;
      }
      this.drift = Math.abs(target - next) < 0.25 ? target : next;
    });
  }

  /**
   * Where Pebble should be, as an offset from its resting place in the middle of the viewport:
   * its body lined up with the middle of the part of the active section (or its anchor) that is
   * on screen, `stick` of the way, and never so close to an edge that it gets cut off.
   */
  private driftTarget(): number {
    const { sections, stickiness } = this.options;
    const section =
      sections.find(({ state, then }) => state === this.shown || then === this.shown) ?? sections[0];
    if (!section) return 0;
    const target = section.anchor ?? section.element;
    // Between pages the old sections are already gone: hold still until the new ones arrive.
    if (!target.isConnected) return this.drift;
    const rect = target.getBoundingClientRect();
    const top = Math.max(rect.top, 0);
    const bottom = Math.min(rect.bottom, innerHeight);
    const middle = bottom > top ? (top + bottom) / 2 : (rect.top + rect.bottom) / 2;
    // The body sits in the lower half of the stage: line the body up, not the empty air above it.
    const size = this.host.offsetHeight;
    const centre = middle - size * BODY_BELOW_CENTRE;
    const half = size / 2;
    const clamped = Math.min(innerHeight - half - EDGE, Math.max(half + EDGE - size * 0.2, centre));
    return (clamped - innerHeight / 2) * (section.stick ?? stickiness);
  }

  private image(size: 'full' | 'scaled' | 64): string {
    return `${this.options.sprites}/${this.shown}-${size}.png`;
  }

  /** Build the view that fits the window: the 3D stage, a static image, or the docked sprite. */
  private layout(): void {
    const mode = companionMode(innerWidth);
    const live = mode !== 'docked' && !this.reducedMotion.matches;
    const dockLive = mode === 'docked' && !this.reducedMotion.matches;
    if (mode === this.layoutMode && live === this.live && dockLive === this.dockLive) return;
    const kept = live && this.live;
    this.layoutMode = mode;
    this.live = live;
    this.dockLive = dockLive;
    this.host.dataset['mode'] = mode;
    this.host.dataset['state'] = this.shown;
    // Between full and scaled the stage stays; its ResizeObserver takes care of the new size.
    if (kept) return;

    clearTimeout(this.dockTimer);
    this.stage?.destroy();
    this.stage = this.still = this.dock = undefined;
    this.host.replaceChildren();

    if (mode === 'docked') {
      // The live 3D stage, small, inside the corner button; with reduced motion a static sprite.
      const dock = document.createElement('button');
      dock.type = 'button';
      dock.className = 'pebble-companion-dock';
      dock.setAttribute('aria-label', this.options.labels.hide);
      dock.setAttribute('aria-pressed', 'false');
      if (dockLive) {
        const stage = document.createElement('div');
        stage.className = 'pebble-companion-stage';
        stage.setAttribute('aria-hidden', 'true');
        dock.append(stage);
        const { sprites, interactive, bonsai } = this.options;
        this.stage = new CompanionStage(stage, { state: this.shown, sprites, interactive, bonsai });
        if (this.frozen) this.stage.freeze(this.frozen);
        this.stage.setMood(this.currentMood);
      } else {
        const sprite = document.createElement('img');
        sprite.alt = '';
        sprite.width = sprite.height = 64;
        sprite.src = this.image(64);
        dock.append(sprite);
      }
      dock.addEventListener('click', () => {
        const hidden = this.host.classList.toggle('is-hidden');
        const { show, hide } = this.options.labels;
        dock.setAttribute('aria-label', hidden ? show : hide);
        dock.setAttribute('aria-pressed', String(hidden));
      });
      this.host.append(dock);
      this.dock = dock;
      return;
    }
    this.host.classList.remove('is-hidden');

    const stage = document.createElement('div');
    stage.className = 'pebble-companion-stage';
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', this.options.labels.stage);
    this.host.append(stage);

    if (live) {
      const { sprites, interactive, bonsai } = this.options;
      this.stage = new CompanionStage(stage, { state: this.shown, sprites, interactive, bonsai });
      if (this.frozen) this.stage.freeze(this.frozen);
      this.stage.setMood(this.currentMood);
      // The host ignores the pointer so it never blocks the page; only Pebble's body is clickable.
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'pebble-companion-hit';
      hit.setAttribute('aria-label', this.options.labels.poke);
      hit.addEventListener('click', () => this.poke());
      this.host.append(hit);
    } else {
      // Reduced motion: one static image per section, swapped without a spin.
      const still = document.createElement('img');
      still.className = 'pebble-companion-poster';
      still.alt = '';
      still.src = this.image(mode === 'full' ? 'full' : 'scaled');
      stage.append(still);
      stage.classList.add('is-static');
      this.still = still;
    }
  }

  /** The docked sprite ducks below the edge, changes, and comes back up. */
  private swapDocked(): void {
    const sprite = this.dock!.querySelector('img')!;
    clearTimeout(this.dockTimer);
    if (this.reducedMotion.matches) {
      sprite.src = this.image(64);
      return;
    }
    this.host.classList.add('is-swapping');
    this.dockTimer = window.setTimeout(() => {
      sprite.src = this.image(64);
      this.host.classList.remove('is-swapping');
    }, DOCK_SWAP);
  }
}
