import { DestroyRef, Directive, ElementRef, afterNextRender, inject, signal } from '@angular/core';

/**
 * Pads an element's block end so its content height is a whole number of grid cells
 * (--px-cell). Sets `--snap` on the element; include it in your padding:
 * `padding-bottom: calc(<base> + var(--snap, 0px))`, with <base> itself a multiple of the cell.
 *
 * Text has whatever height it has; this tops it up so everything below stays on the page grid.
 */
@Directive({
  selector: '[appSnapToGrid]',
  host: { '[style.--snap.px]': 'snap()' },
})
export class SnapToGrid {
  protected readonly snap = signal(0);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const cell = parseFloat(getComputedStyle(el).getPropertyValue('--px-cell')) || 4;
      // contentRect excludes padding, so adding padding never feeds back into the measurement.
      const observer = new ResizeObserver(([entry]) => {
        const h = entry.contentRect.height;
        this.snap.set(Math.ceil(h / cell - 0.001) * cell - h);
      });
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
