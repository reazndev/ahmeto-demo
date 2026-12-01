import { Component, computed, input } from '@angular/core';

/** Lab-only helper: draws a tiny icon from rows of characters, one SVG rect per pixel. */
@Component({
  selector: 'lab-pixel-glyph',
  template: `
    <svg [attr.viewBox]="viewBox()" shape-rendering="crispEdges" aria-hidden="true">
      @for (p of pixels(); track $index) {
        <rect [attr.x]="p.x" [attr.y]="p.y" width="1" height="1" [attr.fill]="p.fill" />
      }
    </svg>
  `,
  styles: `
    svg {
      display: block;
      width: calc(var(--px-ui) * var(--w));
      height: calc(var(--px-ui) * var(--h));
    }
  `,
  host: { '[style.--w]': 'width()', '[style.--h]': 'rows().length' },
})
export class PixelGlyph {
  readonly rows = input.required<string[]>();
  /** Character → colour. `.` and space are transparent. */
  readonly colors = input<Record<string, string>>({ '#': 'currentColor' });

  protected readonly width = computed(() => Math.max(...this.rows().map((r) => r.length)));
  protected readonly viewBox = computed(() => `0 0 ${this.width()} ${this.rows().length}`);
  protected readonly pixels = computed(() =>
    this.rows().flatMap((row, y) =>
      [...row].flatMap((ch, x) => {
        const fill = this.colors()[ch];
        return fill ? [{ x, y, fill }] : [];
      }),
    ),
  );
}
