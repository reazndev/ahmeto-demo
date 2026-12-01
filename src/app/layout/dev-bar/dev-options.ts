import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type IconStyle = 'muted' | 'tint' | 'regular';
export type CardBorderStyle = 'none' | 'dotted';
export type TagStyle = 'boxed' | 'plain';
export type IntroBgStyle = 'on' | 'off';
export type HomeProjectsStyle = 'featured' | 'row';

interface SavedDevOptions {
  icons: IconStyle;
  cardBorder: CardBorderStyle;
  tags: TagStyle;
  introBg: IntroBgStyle;
  homeProjects: HomeProjectsStyle;
}

const STORAGE_KEY = 'ahmeto-dev-options-v2';

const DEFAULTS: SavedDevOptions = {
  icons: 'regular',
  cardBorder: 'none',
  tags: 'plain',
  introBg: 'on',
  homeProjects: 'featured',
};

function readSaved(): SavedDevOptions {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<SavedDevOptions>) };
  } catch {
    return { ...DEFAULTS };
  }
}

/**
 * Dev-only preview toggles for client review. Writes `data-dev-*` attributes onto <html> so
 * component styles react live without reload, and persists choices in localStorage.
 */
@Injectable({ providedIn: 'root' })
export class DevOptions {
  private readonly doc = inject(DOCUMENT);
  private readonly initial = readSaved();

  readonly icons = signal<IconStyle>(this.initial.icons);
  readonly cardBorder = signal<CardBorderStyle>(this.initial.cardBorder);
  readonly tags = signal<TagStyle>(this.initial.tags);
  readonly introBg = signal<IntroBgStyle>(this.initial.introBg);
  readonly homeProjects = signal<HomeProjectsStyle>(this.initial.homeProjects);

  constructor() {
    effect(() => {
      const root = this.doc.documentElement;
      const state: SavedDevOptions = {
        icons: this.icons(),
        cardBorder: this.cardBorder(),
        tags: this.tags(),
        introBg: this.introBg(),
        homeProjects: this.homeProjects(),
      };

      root.dataset['devIcons'] = state.icons;
      root.dataset['devCardBorder'] = state.cardBorder;
      root.dataset['devTags'] = state.tags;
      root.dataset['devIntroBg'] = state.introBg;

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage errors in private browsing.
      }
    });
  }

  reset(): void {
    this.icons.set(DEFAULTS.icons);
    this.cardBorder.set(DEFAULTS.cardBorder);
    this.tags.set(DEFAULTS.tags);
    this.introBg.set(DEFAULTS.introBg);
    this.homeProjects.set(DEFAULTS.homeProjects);
  }
}
