import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { I18n, Localized } from '@core/i18n/i18n';
import { ToastTone } from '@core/toast/toasts';
import { CompanionMood } from '@shared/pebble/companion-mood';
import {
  CompanionLabels,
  CompanionSection,
  PebbleCompanion,
} from '@shared/pebble/pebble-companion';
import { PebbleVoice } from '../pebble-speech/pebble-voice';

/** Pebble's face while it says a toast: smiles at good news, worries at a warning, cries at bad. */
const MOODS: Record<ToastTone, CompanionMood | null> = {
  info: null,
  success: 'happy',
  warn: 'worried',
  danger: 'sad',
};

const LABELS: Localized<CompanionLabels> = {
  en: {
    stage: 'Pebble, a small river stone with a leaf on top',
    poke: 'Poke Pebble',
    hide: 'Hide Pebble',
    show: 'Show Pebble',
  },
  de: {
    stage: 'Pebble, ein kleiner Flusskiesel mit einem Blatt obendrauf',
    poke: 'Pebble anstupsen',
    hide: 'Pebble ausblenden',
    show: 'Pebble einblenden',
  },
};

/**
 * Pebble in the margin to the right of the content column, changing its prop to match the
 * section the visitor is reading. The engine is framework-free (shared/pebble/); this only finds
 * the sections and recreates the companion after every navigation.
 *
 * The children are created by PebbleCompanion, so the styles are not encapsulated.
 */
@Component({
  selector: 'app-pebble-companion',
  template: '',
  styleUrl: './pebble-companion.css',
  encapsulation: ViewEncapsulation.None,
})
export class PebbleCompanionHost {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private companion: PebbleCompanion | undefined;
  private readonly i18n = inject(I18n);
  private readonly voice = inject(PebbleVoice);

  constructor() {
    // Relabel in place on a language switch; Pebble keeps its pose.
    effect(() => {
      const labels = LABELS[this.i18n.lang()];
      this.companion?.setLabels(labels);
    });
    // Match the face to what Pebble is saying in its speech bubble (layout/pebble-speech).
    effect(() => {
      const line = this.voice.line();
      this.companion?.mood(line ? MOODS[line.tone] : null);
    });
    afterNextRender(() => this.create());
    const navigation = inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd))
      // The new page renders after NavigationEnd; give it a frame before looking it up. Pebble
      // itself stays: only the sections it follows change (no rebuild, so it never blinks out).
      .subscribe(() =>
        requestAnimationFrame(() => {
          if (this.companion) this.companion.setSections(this.sections());
          else this.create();
        }),
      );
    inject(DestroyRef).onDestroy(() => {
      navigation.unsubscribe();
      this.companion?.destroy();
    });
  }

  private create(): void {
    this.companion?.destroy();
    this.companion = undefined;
    const sections = this.sections();
    if (sections.length === 0) return;
    this.companion = new PebbleCompanion(this.host, {
      sprites: 'pebble/sections',
      sections,
      labels: LABELS[this.i18n.lang()],
      onPoke: (state) => {
        // Watering the bonsai makes it grow anew: half-way through the pour, press "regrow".
        if (state === 'footer') {
          setTimeout(() => document.querySelector<HTMLButtonElement>('app-footer .regrow')?.click(), 900);
        }
      },
    });
    // A new companion (after a navigation) keeps the face of the line still in the bubble.
    const line = this.voice.line();
    this.companion.mood(line ? MOODS[line.tone] : null);
  }

  /** The sections present on the current page, in page order. Add oss / learning when they exist. */
  private sections(): CompanionSection[] {
    const candidates: [string, Omit<CompanionSection, 'element'>][] = [
      ['.intro', { state: 'hello', then: 'about' }],
      ['.projects', { state: 'projects' }],
      ['.skills', { state: 'skills' }],
      ['.open-source', { state: 'oss' }],
      ['.learning', { state: 'learning' }],
      ['app-github-activity', { state: 'github' }],
      // The watering can pours towards the bonsai, so here Pebble lines up with the tree.
      ['app-footer', { state: 'footer', anchor: this.find('app-footer app-pixel-canvas') }],
    ];
    const found = candidates
      .map(([selector, section]) => ({ element: this.find(selector), ...section }))
      .filter((section): section is CompanionSection => section.element !== undefined)
      .sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
    // A page without any of those sections (projects list, legal notice, privacy) still gets
    // Pebble: its whole content is one section, in a state that fits the page.
    const main = this.find('main');
    if (main && !found.some((section) => section.element !== this.find('app-footer'))) {
      found.unshift({ element: main, state: this.pageState() });
    }
    return found;
  }

  /** What Pebble does on a page without known sections, by its URL. */
  private pageState(): CompanionSection['state'] {
    const path = location.pathname;
    if (path.startsWith('/projects')) return 'projects';
    if (path.startsWith('/legal') || path.startsWith('/privacy')) return 'learning';
    return 'about';
  }

  private find(selector: string): Element | undefined {
    return document.querySelector(selector) ?? undefined;
  }
}
