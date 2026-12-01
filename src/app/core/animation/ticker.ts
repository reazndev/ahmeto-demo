import { DestroyRef, Injectable, inject } from '@angular/core';

export type TickFn = (dt: number) => void;

/**
 * One requestAnimationFrame loop for the whole app. Animations subscribe while they are
 * visible and unsubscribe when not, so the loop only runs when something needs it.
 * rAF already stops in background tabs; dt is clamped so nothing jumps on return.
 */
@Injectable({ providedIn: 'root' })
export class Ticker {
  private readonly subscribers = new Set<TickFn>();
  private frame = 0;
  private last = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  /** Subscribe; returns the unsubscribe function. */
  add(fn: TickFn): () => void {
    this.subscribers.add(fn);
    if (this.subscribers.size === 1) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.loop);
    }
    return () => {
      this.subscribers.delete(fn);
      if (this.subscribers.size === 0) cancelAnimationFrame(this.frame);
    };
  }

  private readonly loop = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    for (const fn of this.subscribers) fn(dt);
    if (this.subscribers.size > 0) this.frame = requestAnimationFrame(this.loop);
  };
}
