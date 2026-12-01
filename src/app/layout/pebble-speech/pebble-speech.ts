import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { Toast, Toasts } from '@core/toast/toasts';
import { Tr } from '@shared/pipes/tr';
import { PebbleVoice } from './pebble-voice';

/** Every line stays up at least this long before a newer one replaces it. */
const MIN_SHOWN = 2200;
/** Gap between the bubble's tail and the top of Pebble's head. */
const GAP = 4;
/**
 * Where the top of Pebble's head is in the 3D stage, as a share of its height from the top
 * (the stone sits in the lower half, see BODY_BELOW_CENTRE in the engine).
 */
const HEAD = 0.3;
/** The same for the docked sprite on narrow screens: the leaf starts this far down the image. */
const DOCK_HEAD = 0.28;

/**
 * Toasts (core/toast) as Pebble's speech bubble: the newest one, over its head, following it as it
 * drifts. A popover, so it stays above an open modal. Without Pebble on screen it falls back to
 * the bottom-left corner.
 */
@Component({
  selector: 'app-pebble-speech',
  imports: [Tr],
  styleUrl: './pebble-speech.scss',
  templateUrl: './pebble-speech.html',
})
export class PebbleSpeech {
  protected readonly toasts = inject(Toasts);
  protected readonly voice = inject(PebbleVoice);

  private readonly bubble = viewChild.required<ElementRef<HTMLElement>>('bubble');
  private shownAt = 0;
  private switchTimer: ReturnType<typeof setTimeout> | undefined;
  private frame = 0;

  constructor() {
    effect(() => {
      const items = this.toasts.items();
      untracked(() => this.present(items[items.length - 1] ?? null));
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.switchTimer);
      cancelAnimationFrame(this.frame);
    });
  }

  /** Show `next`, but give the current line its minimum time first. Same toast: update in place. */
  private present(next: Toast | null): void {
    clearTimeout(this.switchTimer);
    const current = this.voice.line();
    const wait = MIN_SHOWN - (performance.now() - this.shownAt);
    if (current && next && current.id === next.id) {
      this.voice.line.set(next);
    } else if (current && next && wait > 0 && this.toasts.items().some((t) => t.id === current.id)) {
      this.switchTimer = setTimeout(() => this.present(next), wait);
    } else {
      this.voice.line.set(next);
      this.shownAt = performance.now();
      if (next) this.open();
      else this.close();
    }
  }

  private open(): void {
    const el = this.bubble().nativeElement;
    if (typeof el.showPopover === 'function') {
      // Showing it again puts it on top of anything opened since (a modal).
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    }
    cancelAnimationFrame(this.frame);
    const follow = () => {
      this.place(el);
      this.frame = requestAnimationFrame(follow);
    };
    follow();
  }

  private close(): void {
    cancelAnimationFrame(this.frame);
    const el = this.bubble().nativeElement;
    if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) el.hidePopover();
  }

  /** Over Pebble's head, kept inside the viewport, the tail pointing at Pebble. */
  private place(el: HTMLElement): void {
    const host = document.querySelector<HTMLElement>('.pebble-companion');
    const box = host?.getBoundingClientRect();
    const margin = 8;
    const { offsetWidth: w, offsetHeight: h } = el;

    if (!host || !box || !box.width) {
      el.dataset['anchored'] = 'false';
      el.style.left = `${margin * 2}px`;
      el.style.top = `${innerHeight - h - margin * 2}px`;
      return;
    }
    // Docked, the sprite sits lower than the host and slides; follow the sprite itself.
    const dock = host.dataset['mode'] === 'docked' ? host.querySelector('.pebble-companion-dock') : null;
    const art = dock?.getBoundingClientRect() ?? box;
    const centre = art.left + art.width / 2;
    const head = art.top + art.height * (dock ? DOCK_HEAD : HEAD);
    const left = Math.min(innerWidth - w - margin, Math.max(margin, centre - w / 2));
    const top = Math.max(margin, head - h - GAP);
    el.dataset['anchored'] = 'true';
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.setProperty('--tail-x', `${Math.round(Math.min(w - 14, Math.max(14, centre - left)))}px`);
  }
}
