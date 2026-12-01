import { DestroyRef, Injectable, inject } from '@angular/core';
import { Localized } from '@core/i18n/i18n';
import { ToastRef, Toasts } from '@core/toast/toasts';

export interface FeedbackPayload {
  rating: 'up' | 'down';
  source: string | null;
  comment: string | null;
  /** Honeypot: always empty for people. */
  website: string;
}

/** Backend route that stores the feedback (see the privacy page for what it keeps). */
const ENDPOINT = '/api/feedback';
/** The unsent submission, so a reload or a later visit can still deliver it. */
const PENDING_KEY = 'feedback-pending';
/** Retries in this visit: 2s, 4s, 8s … capped at a minute; after that, on the next visit. */
const MAX_ATTEMPTS = 8;
const MAX_DELAY = 60_000;

const COPY: Record<'retrying' | 'sent' | 'later' | 'limited' | 'failed', Localized> = {
  retrying: {
    en: 'Feedback not sent yet. Retrying in the background…',
    de: 'Feedback noch nicht gesendet. Neuer Versuch im Hintergrund…',
  },
  sent: { en: 'Feedback sent. Thanks!', de: 'Feedback gesendet. Danke!' },
  later: {
    en: 'Feedback still not sent. It will try again on your next visit.',
    de: 'Feedback noch immer nicht gesendet. Beim nächsten Besuch wird es erneut versucht.',
  },
  limited: {
    en: 'Too many submissions right now, so your feedback was not sent.',
    de: 'Gerade zu viele Einsendungen, dein Feedback wurde nicht gesendet.',
  },
  failed: {
    en: 'Your feedback could not be sent.',
    de: 'Dein Feedback konnte nicht gesendet werden.',
  },
};

function load(): FeedbackPayload | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as FeedbackPayload) : null;
  } catch {
    return null;
  }
}

function store(payload: FeedbackPayload | null): void {
  try {
    if (payload) localStorage.setItem(PENDING_KEY, JSON.stringify(payload));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // Not persisted: retries still run for this visit.
  }
}

/**
 * Delivers feedback without making the visitor wait: the form completes at once, and this keeps
 * sending in the background. Network and server errors retry with backoff (and again as soon as
 * the browser is back online); a warning toast shows while it is not through yet.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackSender {
  private readonly toasts = inject(Toasts);
  private pending: FeedbackPayload | null = null;
  private attempts = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private toast: ToastRef | undefined;
  /** Resumed from an earlier visit: stay silent unless it finally goes through. */
  private quiet = false;
  private readonly onOnline = () => this.retryNow();

  constructor() {
    addEventListener('online', this.onOnline);
    inject(DestroyRef).onDestroy(() => {
      removeEventListener('online', this.onOnline);
      clearTimeout(this.timer);
    });

    const saved = load();
    if (saved) {
      this.pending = saved;
      this.quiet = true;
      void this.attempt();
    }
  }

  send(payload: FeedbackPayload): void {
    clearTimeout(this.timer);
    this.pending = payload;
    this.attempts = 0;
    this.quiet = false;
    store(payload);
    void this.attempt();
  }

  private retryNow(): void {
    if (!this.pending) return;
    clearTimeout(this.timer);
    void this.attempt();
  }

  private async attempt(): Promise<void> {
    const payload = this.pending;
    if (!payload) return;

    let status = 0;
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      status = res.ok ? 200 : res.status;
    } catch {
      // Offline or blocked: retry.
    }
    if (payload !== this.pending) return; // replaced by a newer submission meanwhile

    if (status === 200) return this.finish(this.toast ? { message: COPY.sent, tone: 'success' } : null);
    if (status === 429) return this.finish({ message: COPY.limited, tone: 'warn' });
    // Other client errors will fail the same way every time.
    if (status >= 400 && status < 500 && status !== 408) {
      return this.finish({ message: COPY.failed, tone: 'danger' });
    }

    this.attempts++;
    if (this.attempts >= MAX_ATTEMPTS) {
      // Keep it stored; the next visit picks it up.
      if (!this.quiet) this.say({ message: COPY.later, tone: 'warn' }, 8000);
      this.toast = undefined;
      return;
    }
    if (!this.quiet && !this.toast) {
      this.toast = this.toasts.show({ message: COPY.retrying, tone: 'warn', duration: null });
    }
    const delay = Math.min(MAX_DELAY, 2000 * 2 ** (this.attempts - 1));
    this.timer = setTimeout(() => void this.attempt(), delay);
  }

  /** Done for good (sent or rejected): forget it and tell the visitor how it ended. */
  private finish(notice: { message: Localized; tone: 'success' | 'warn' | 'danger' } | null): void {
    this.pending = null;
    store(null);
    if (notice && (!this.quiet || notice.tone === 'success')) this.say(notice, 5000);
    else this.toast?.dismiss();
    this.toast = undefined;
  }

  /** Turn the retry toast into the outcome, or show a new one. */
  private say(notice: { message: Localized; tone: 'success' | 'warn' | 'danger' }, duration: number): void {
    if (this.toast) this.toast.update({ ...notice, duration });
    else this.toasts.show({ ...notice, duration });
  }
}
