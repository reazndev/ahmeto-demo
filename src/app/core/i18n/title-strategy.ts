import { Injectable, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18n, Localized } from './i18n';

const SITE = 'Ahmet Ilhan';

/**
 * Page titles in the current language. A route sets `data: { title: { en, de } }`; a plain
 * `title: '...'` still works. Re-applied whenever the language changes.
 */
@Injectable({ providedIn: 'root' })
export class I18nTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18n);
  private readonly current = signal<Localized | string | undefined>(undefined);

  constructor() {
    super();
    effect(() => {
      const t = this.current();
      const text = typeof t === 'string' ? t : t?.[this.i18n.lang()];
      this.title.setTitle(text ? `${text} | ${SITE}` : SITE);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    let route = snapshot.root;
    let localized: Localized | undefined;
    while (route) {
      localized = (route.data['title'] as Localized | undefined) ?? localized;
      route = route.firstChild!;
    }
    this.current.set(localized ?? this.buildTitle(snapshot));
  }
}
