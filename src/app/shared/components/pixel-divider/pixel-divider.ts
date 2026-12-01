import { Component } from '@angular/core';

/**
 * A horizontal separator drawn as one row of page-grid dots (--px-dot every --px-cell),
 * matching the dotted rails beside the page. Use it instead of a 1px border.
 *
 * Place it so it spans the full page width: the dots count from its left edge, and the page
 * itself is snapped to whole cells, so they line up with the rails and pixel graphics.
 */
@Component({
  selector: 'app-pixel-divider',
  host: { role: 'separator', 'data-assemble': 'dot-row' },
  template: '',
  styles: `
    :host {
      display: block;
      height: var(--px-dot);
      background: linear-gradient(to right, var(--line) var(--px-dot), transparent var(--px-dot)) 0
        0 / var(--px-cell) 100% repeat-x;
    }
  `,
})
export class PixelDivider {}
