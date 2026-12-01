// Which section the visitor is reading, and so which state Pebble should be in. Pure logic: the
// DOM side (IntersectionObserver, scroll events) lives in pebble-companion.ts and only reports
// what it sees. The spec is "Knowing where the visitor is" in design/mascot/companion-plan.md.

/** The line a section has to cross to be the active one, as a share of the viewport height. */
export const ACTIVATION_LINE = 0.4;
/** The same line as an IntersectionObserver `rootMargin`: a band one percent tall at 40%. */
export const ACTIVATION_MARGIN = '-40% 0px -59% 0px';

/** Index of the section that crosses the activation line, or -1 when none does. */
export function sectionAtLine(
  rects: readonly { top: number; bottom: number }[],
  viewportHeight: number,
  line = ACTIVATION_LINE,
): number {
  const y = viewportHeight * line;
  for (let i = rects.length - 1; i >= 0; i--) {
    if (rects[i].top <= y && rects[i].bottom > y) return i;
  }
  return -1;
}

export type CompanionMode = 'full' | 'scaled' | 'docked';

/** Window widths at which the companion changes shape. */
export const FULL_FROM = 1420;
export const SCALED_FROM = 1240;

/** How the companion shows itself in a window `width` CSS pixels wide. */
export const companionMode = (width: number): CompanionMode =>
  width >= FULL_FROM ? 'full' : width >= SCALED_FROM ? 'scaled' : 'docked';

export interface TrackedSection<S> {
  state: S;
  /**
   * The state this section settles into after the greeting. The intro is `hello`, `then: about`:
   * hello on load, about after a moment or on the first scroll, and never hello again.
   */
  then?: S;
}

export interface TrackerHooks<S> {
  /** Pebble should change to this state. */
  state(state: S): void;
  /** The visitor is back at the very top: wave. */
  wave(): void;
}

export interface TrackerOptions {
  /** Section that is active when the page loads. */
  initial: number;
  /** Scroll position when the page loads. */
  scrollY: number;
  /** The active section has to stay put for this long before Pebble reacts. */
  debounceMs: number;
  /** How long the greeting lasts if the visitor does not scroll. */
  greetingMs: number;
  /** Injectable for tests. */
  timers: {
    set(callback: () => void, ms: number): unknown;
    clear(handle: unknown): void;
  };
}

const DEFAULTS: TrackerOptions = {
  initial: 0,
  scrollY: 0,
  debounceMs: 250,
  greetingMs: 2500,
  timers: {
    set: (callback, ms) => setTimeout(callback, ms),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
};

/** Scrolled this far, the visitor has started to read: the greeting is over. */
const SCROLL_START = 4;
/** Scrolled this far, the visitor has left the top; coming back to it earns a wave. */
const AWAY_FROM_TOP = 80;
const TOP = 1;

export class SectionTracker<S> {
  /** The state Pebble should be in right now. */
  current: S;

  private readonly options: TrackerOptions;
  private readonly crossing = new Set<number>();
  private atBottom = false;
  private atTop = false;
  /** The section under the line, and the one Pebble has reacted to. */
  private candidate: number;
  private committed: number;
  private greeted: boolean;
  private away: boolean;
  private debounce: unknown;
  private greeting: unknown;

  constructor(
    private readonly sections: readonly TrackedSection<S>[],
    private readonly hooks: TrackerHooks<S>,
    options: Partial<TrackerOptions> = {},
  ) {
    this.options = { ...DEFAULTS, ...options };
    const { initial, scrollY, greetingMs, timers } = this.options;
    this.candidate = this.committed = Math.min(sections.length - 1, Math.max(0, initial));

    // Greet only on a page that opens at its top, in a section that has a greeting.
    const first = sections[this.committed];
    this.greeted = first.then === undefined || scrollY > SCROLL_START;
    this.away = scrollY > AWAY_FROM_TOP;
    this.atTop = !this.away;
    this.current = this.stateOf(this.committed);
    if (!this.greeted) this.greeting = timers.set(() => this.endGreeting(), greetingMs);
  }

  /** Section `index` started or stopped crossing the activation line. */
  setCrossing(index: number, crossing: boolean): void {
    if (crossing) this.crossing.add(index);
    else this.crossing.delete(index);
    this.refresh();
  }

  /**
   * The page scrolled. `atBottom` is true when it cannot scroll any further: the last section
   * then counts as active even if it is too short to ever reach the line.
   */
  scroll(y: number, atBottom = false): void {
    this.atBottom = atBottom;
    // Near the top the first section wins, even when it is too short to reach the line.
    this.atTop = y <= AWAY_FROM_TOP;
    if (!this.greeted && y > SCROLL_START) this.endGreeting();

    if (y > AWAY_FROM_TOP) {
      this.away = true;
    } else if (y <= TOP && this.away) {
      this.away = false;
      this.hooks.wave();
    }
    this.refresh();
  }

  destroy(): void {
    this.options.timers.clear(this.debounce);
    this.options.timers.clear(this.greeting);
  }

  private stateOf(index: number): S {
    const section = this.sections[index];
    return section.then !== undefined && this.greeted ? section.then : section.state;
  }

  private refresh(): void {
    // Between two sections nothing crosses the line: stay with the last one.
    let next = this.candidate;
    if (this.atTop) next = 0;
    else if (this.atBottom) next = this.sections.length - 1;
    else if (this.crossing.size) next = Math.max(...this.crossing);
    if (next === this.candidate) return;

    // A new candidate restarts the wait, so a fast scroll only ever reports where it ended.
    const { timers, debounceMs } = this.options;
    this.candidate = next;
    timers.clear(this.debounce);
    this.debounce = next === this.committed ? undefined : timers.set(() => this.commit(), debounceMs);
  }

  private commit(): void {
    this.debounce = undefined;
    this.committed = this.candidate;
    // Reading any other section ends the greeting for good.
    if (this.sections[this.committed].then === undefined && !this.greeted) {
      this.options.timers.clear(this.greeting);
      this.greeting = undefined;
      this.greeted = true;
    }
    this.emit();
  }

  private endGreeting(): void {
    this.options.timers.clear(this.greeting);
    this.greeting = undefined;
    this.greeted = true;
    this.emit();
  }

  private emit(): void {
    const state = this.stateOf(this.committed);
    if (state === this.current) return;
    this.current = state;
    this.hooks.state(state);
  }
}
