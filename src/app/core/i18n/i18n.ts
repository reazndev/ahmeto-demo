import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';

export type Lang = 'en' | 'de';
export const LANGS: readonly Lang[] = ['en', 'de'];

/** A value in every site language: `{ en: 'Projects', de: 'Projekte' }`. Read it with the `tr` pipe. */
export type Localized<T = string> = Record<Lang, T>;

const STORAGE_KEY = 'lang';

const isLang = (v: unknown): v is Lang => v === 'en' || v === 'de';

/** `?lang=` wins (shareable links), then the last choice, then the browser language. */
function initialLang(): Lang {
  try {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (isLang(fromUrl)) return fromUrl;
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // Storage can be blocked; fall through to the browser language.
  }
  return navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** The current site language. Switching it re-renders every `tr` pipe and the page title. */
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(initialLang());

  constructor() {
    const doc = inject(DOCUMENT);
    effect(() => {
      const lang = this.lang();
      doc.documentElement.lang = lang;
      try {
        localStorage.setItem(STORAGE_KEY, lang);
      } catch {
        // Not persisted; the choice still holds for this visit.
      }
    });
  }

  set(lang: Lang): void {
    this.lang.set(lang);
  }

  /** Pick the current language's value outside templates. Reading it tracks the signal. */
  pick<T>(value: Localized<T>): T {
    return value[this.lang()];
  }
}
