import { Component } from '@angular/core';
import { pixelPath } from './pixel-path';

/**
 * A small inline padlock that pops open while its [appTextFx] word is active: the shackle lifts
 * two pixels and the body turns green. Styles in styles/_text-fx.scss.
 */
@Component({
  selector: 'app-pixel-lock',
  host: { class: 'fx-icon fx-lock', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 -2 8 12" shape-rendering="crispEdges">
      <path class="fx-lock-shackle" [attr.d]="shackle" />
      <path class="fx-lock-body" [attr.d]="body" fill-rule="evenodd" />
    </svg>
  `,
})
export class PixelLock {
  protected readonly shackle = pixelPath(['..####..', '.#....#.', '.#....#.', '.#....#.']);
  protected readonly body = pixelPath([
    '',
    '',
    '',
    '',
    '########',
    '########',
    '###..###',
    '###..###',
    '########',
    '########',
  ]);
}
