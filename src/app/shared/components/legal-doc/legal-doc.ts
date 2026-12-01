import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { I18n, Localized } from '@core/i18n/i18n';

export interface LegalSection {
  heading: string;
  /** Trusted, hand-written HTML (links, `<code>`). Internal links (`/privacy`) use the router. */
  paragraphs: string[];
}

export interface LegalDocument {
  title: string;
  sections: LegalSection[];
  updated: string;
}

/** A plain legal text page (legal notice, privacy) in the current language. */
@Component({
  selector: 'app-legal-doc',
  styleUrl: './legal-doc.scss',
  host: { '(click)': 'onClick($event)' },
  template: `
    @let d = current();
    <article>
      <h1>{{ d.title }}</h1>
      @for (section of d.sections; track $index) {
        <section>
          <h2>{{ section.heading }}</h2>
          @for (p of section.paragraphs; track $index) {
            <p [innerHTML]="p"></p>
          }
        </section>
      }
      <p class="updated">{{ d.updated }}</p>
    </article>
  `,
})
export class LegalDoc {
  readonly doc = input.required<Localized<LegalDocument>>();

  private readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  protected readonly current = computed(() => this.doc()[this.i18n.lang()]);

  /** Same-site links inside the HTML paragraphs navigate in-app instead of reloading. */
  protected onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href');
    if (!href?.startsWith('/')) return;
    event.preventDefault();
    void this.router.navigateByUrl(href);
  }
}
