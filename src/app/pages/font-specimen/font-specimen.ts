import { Component } from '@angular/core';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';

// Pixel button mockups and a type specimen for the site font (Paper Mono).
@Component({
  selector: 'app-font-specimen',
  imports: [PixelLogo],
  styleUrl: './font-specimen.scss',
  templateUrl: './font-specimen.html',
})
export class FontSpecimen {
  readonly fonts = ['Paper Mono'];
}
