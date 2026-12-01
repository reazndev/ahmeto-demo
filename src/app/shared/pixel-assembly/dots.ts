import { computeColor, packColor } from './colors';
import { View } from './particles';

/**
 * Grid-dot decorations drawn with CSS gradients (no DOM to paint), declared with
 * data-assemble="dot-…" so their dots can fly in too. All use --line on --px-cell / --px-dot.
 *
 * - dot-row:   one row of dots along the top edge (<app-pixel-divider>)
 * - dot-ring:  one dot per cell around the outermost ring of cells (project card border)
 * - dot-rails: a column of dots just outside the left and right edges, counted from the bottom
 *              (the page rails)
 */
export function sampleDots(
  root: Element,
  view: View,
  scrollX: number,
  scrollY: number,
  push: (x: number, y: number, size: number, step: number, color: number) => void,
): void {
  const marked = [root, ...root.querySelectorAll('[data-assemble^="dot-"]')];
  for (const el of marked) {
    const kind = el.getAttribute('data-assemble');
    if (!kind?.startsWith('dot-')) continue;
    const style = getComputedStyle(el);
    const cell = parseFloat(style.getPropertyValue('--px-cell')) || 4;
    const dot = parseFloat(style.getPropertyValue('--px-dot')) || 3;
    const color = packColor(computeColor(style.getPropertyValue('--line').trim()));
    const r = el.getBoundingClientRect();
    const add = (x: number, y: number) => {
      if (x + dot > 0 && y + dot > 0 && x < view.width && y < view.height)
        push(Math.round(x + scrollX), Math.round(y + scrollY), dot, cell, color);
    };

    if (kind === 'dot-row') {
      for (let x = r.left; x < r.right; x += cell) add(x, r.top);
    } else if (kind === 'dot-ring') {
      const cols = Math.round(r.width / cell);
      const rows = Math.round(r.height / cell);
      for (let c = 0; c < cols; c++) {
        add(r.left + c * cell, r.top);
        add(r.left + c * cell, r.top + (rows - 1) * cell);
      }
      for (let row = 1; row < rows - 1; row++) {
        add(r.left, r.top + row * cell);
        add(r.left + (cols - 1) * cell, r.top + row * cell);
      }
    } else if (kind === 'dot-rails') {
      // Only the stretch inside the viewport: start at the first dot above its bottom edge.
      const first = Math.max(0, Math.floor((r.bottom - view.height) / cell));
      for (let k = first, y = r.bottom - (k + 1) * cell; y > -cell && y >= r.top; k++, y -= cell) {
        add(r.left - cell, y);
        add(r.right, y);
      }
    }
  }
}
