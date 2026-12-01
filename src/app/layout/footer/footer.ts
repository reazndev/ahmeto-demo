import { Component, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PixelCanvas } from '@shared/components/pixel-canvas/pixel-canvas';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { LogoName } from '@shared/pixel';
import { Tr } from '@shared/pipes/tr';
import { BonsaiScene } from './bonsai/bonsai-scene';
import { VisitorCard } from '@layout/visitor-card/visitor-card';

interface Social {
  label: string;
  href: string;
  icon: LogoName;
}

@Component({
  selector: 'app-footer',
  imports: [PixelCanvas, PixelLogo, RouterLink, Tr, VisitorCard],
  styleUrl: './footer.scss',
  templateUrl: './footer.html',
})
export class Footer {
  protected readonly label = {
    pages: { en: 'Pages', de: 'Seiten' },
    legal: { en: 'legal notice', de: 'impressum' },
    privacy: { en: 'privacy', de: 'datenschutz' },
    regrow: { en: 'regrow', de: 'neu wachsen' },
  };

  // TODO: real addresses.
  protected readonly socials: Social[] = [
    { label: 'email', href: 'mailto:ahmetfarukilhan@proton.me', icon: 'mail' },
    { label: 'github', href: 'https://github.com/ahmojo', icon: 'github' },
    { label: 'linkedin', href: 'https://www.linkedin.com/in/ahmet-faruk-ilhan/', icon: 'linkedin' },
  ];

  /** A new random tree on every visit and every "regrow"; sits 18% right of centre. */
  protected readonly bonsai = new BonsaiScene({ center: 0.68 });
  /**
   * 72 rows, unless the window is narrow: the tree is scaled to the width there (bonsai-tree.ts:
   * min(rows / 68, cols / 130)), so the canvas only gets as tall as that tree plus a little air,
   * instead of a band of empty sky above it.
   */
  protected readonly rows = (cols: number) => Math.min(72, Math.ceil(68 * Math.max(0.4, cols / 130)) + 4);
  private readonly canvas = viewChild.required(PixelCanvas);

  protected regrow(): void {
    this.bonsai.regrow();
    this.canvas().refresh();
  }
}
