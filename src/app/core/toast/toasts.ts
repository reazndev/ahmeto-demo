import { Injectable, signal } from '@angular/core';
import { Localized } from '@core/i18n/i18n';

export type ToastTone = 'info' | 'success' | 'warn' | 'danger';

export interface ToastOptions {
  message: Localized;
  tone?: ToastTone;
  /** Milliseconds until it hides itself; `null` keeps it until it is dismissed or updated. */
  duration?: number | null;
}

export interface Toast {
  id: number;
  message: Localized;
  tone: ToastTone;
}

/** A shown toast: change it in place (e.g. "retrying…" → "sent") or take it away. */
export interface ToastRef {
  update(options: Partial<ToastOptions>): void;
  dismiss(): void;
}

const DEFAULT_DURATION = 5000;

/**
 * Small notices in the bottom-left corner, rendered by <app-toaster> (layout/toaster).
 * `inject(Toasts).show({ message: { en, de }, tone: 'warn' })` from anywhere.
 */
@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly items = signal<readonly Toast[]>([]);

  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  show(options: ToastOptions): ToastRef {
    const id = this.nextId++;
    this.items.update((list) => [
      ...list,
      { id, message: options.message, tone: options.tone ?? 'info' },
    ]);
    this.schedule(id, options.duration === undefined ? DEFAULT_DURATION : options.duration);

    return {
      update: (next) => {
        if (!this.items().some((t) => t.id === id)) return;
        this.items.update((list) =>
          list.map((t) =>
            t.id === id
              ? { ...t, message: next.message ?? t.message, tone: next.tone ?? t.tone }
              : t,
          ),
        );
        if (next.duration !== undefined) this.schedule(id, next.duration);
      },
      dismiss: () => this.dismiss(id),
    };
  }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.items.update((list) => list.filter((t) => t.id !== id));
  }

  private schedule(id: number, duration: number | null): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    if (duration !== null) this.timers.set(id, setTimeout(() => this.dismiss(id), duration));
  }
}
