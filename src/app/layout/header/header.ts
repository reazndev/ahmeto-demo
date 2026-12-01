import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18n, LANGS, Lang } from '@core/i18n/i18n';
import { FlagName, PixelFlag } from '@shared/components/pixel-flag/pixel-flag';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { LogoName } from '@shared/pixel';
import { Tr } from '@shared/pipes/tr';

/** 9x9 one-bit glyph rows (`#` = pixel) as one SVG path of unit squares. */
function glyphPath(rows: string[]): string {
  let d = '';
  rows.forEach((row, y) => [...row].forEach((c, x) => c === '#' && (d += `M${x} ${y}h1v1h-1z`)));
  return d;
}

// home / projects have no brand logo, so they get plain pixel glyphs in currentColor.
const GLYPHS = {
  home: glyphPath([
    '....#....',
    '...###...',
    '..##.##..',
    '.##...##.',
    '##.....##',
    '.#.....#.',
    '.#.##..#.',
    '.#.##..#.',
    '.#######.',
  ]),
  projects: glyphPath([
    '.........',
    '###......',
    '#..#.....',
    '#...####.',
    '#########',
    '#.......#',
    '#.......#',
    '#.......#',
    '#########',
  ]),
};

interface Social {
  label: string;
  href: string;
  icon: LogoName;
}

/**
 * Wordmark, then three groups of pixel keys (the same .px-btn as the rest of the site):
 * pages, socials (the footer's logos) and the language as flags. The current page and the
 * current language are a lit key (green bottom edge); keys only press down while clicked.
 * Sticky; a row of grid dots appears under it once the page scrolls.
 */
@Component({
  selector: 'app-header',
  host: {
    '[class.stuck]': 'stuck()',
    '(window:scroll)': 'onScroll()',
  },
  imports: [RouterLink, RouterLinkActive, Tr, PixelLogo, PixelFlag],
  styleUrl: './header.scss',
  template: `
    <header>
      <a class="brand" routerLink="/"
        ><img class="logo" src="pebble-logo.svg" alt="" width="36" height="36" />ahmet</a
      >

      <nav class="keys" [attr.aria-label]="label.nav | tr">
        <a
          class="px-btn"
          routerLink="/"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          <svg class="glyph" viewBox="0 0 9 9" aria-hidden="true"><path [attr.d]="glyphs.home" /></svg>
          <span class="lbl">{{ label.home | tr }}</span>
        </a>
        <a class="px-btn" routerLink="/projects" routerLinkActive="active" ariaCurrentWhenActive="page">
          <svg class="glyph" viewBox="0 0 9 9" aria-hidden="true"><path [attr.d]="glyphs.projects" /></svg>
          <span class="lbl">{{ label.projects | tr }}</span>
        </a>
      </nav>

      <div class="keys">
        @for (social of socials; track social.icon) {
          <a
            class="px-btn sq"
            [href]="social.href"
            [attr.target]="social.icon === 'mail' ? null : '_blank'"
            rel="noopener"
            [attr.aria-label]="social.label"
            [title]="social.label"
          >
            <app-pixel-logo [name]="social.icon" />
          </a>
        }
      </div>

      <div class="keys lang" role="group" [attr.aria-label]="label.lang | tr">
        @for (lang of langs; track lang) {
          <button
            type="button"
            class="px-btn sq"
            [class.active]="i18n.lang() === lang"
            [attr.aria-pressed]="i18n.lang() === lang"
            [attr.aria-label]="langName[lang]"
            [title]="langName[lang]"
            (click)="i18n.set(lang)"
          >
            <app-pixel-flag [name]="flags[lang]" />
          </button>
        }
      </div>
    </header>
  `,
})
export class Header {
  protected readonly stuck = signal(false);

  protected onScroll(): void {
    this.stuck.set(window.scrollY > 0);
  }

  protected readonly i18n = inject(I18n);
  protected readonly langs = LANGS;
  protected readonly glyphs = GLYPHS;
  protected readonly flags: Record<Lang, FlagName> = { en: 'uk', de: 'germany' };
  protected readonly langName: Record<Lang, string> = { en: 'English', de: 'Deutsch' };
  protected readonly label = {
    nav: { en: 'Main', de: 'Hauptnavigation' },
    home: { en: 'home', de: 'start' },
    projects: { en: 'projects', de: 'projekte' },
    lang: { en: 'Language', de: 'Sprache' },
  };

  // TODO: real addresses (same placeholders as the footer).
  protected readonly socials: Social[] = [
    { label: 'GitHub', href: 'https://github.com/ahmojo', icon: 'github' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/ahmet-faruk-ilhan/', icon: 'linkedin' },
    { label: 'Email', href: 'mailto:ahmetfarukilhan@proton.me', icon: 'mail' },
  ];
}
