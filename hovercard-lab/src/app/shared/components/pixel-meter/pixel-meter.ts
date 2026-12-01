import { Component, computed, input } from '@angular/core';

/**
 * A row of pixel blocks for "n of max": full blocks for what's done, a dithered blinking block
 * for the one in progress (value 2.4 → two full, the third in progress), empty ones after.
 */
@Component({
  selector: 'app-pixel-meter',
  host: {
    role: 'meter',
    'aria-valuemin': '0',
    '[attr.aria-valuemax]': 'max()',
    '[attr.aria-valuenow]': 'value()',
    '[attr.aria-label]': 'label()',
  },
  template: `
    @for (cell of cells(); track $index) {
      <span class="cell" [class]="cell"></span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: var(--px-ui);
      vertical-align: middle;
    }

    .cell {
      width: calc(var(--px-cell) * 3);
      height: calc(var(--px-cell) * 2);
      background: var(--line);
    }

    .full {
      background: var(--meter, var(--acc));
    }

    // The current block: a 50% checkerboard of --px-ui pixels that blinks like the cursor.
    .part {
      background: repeating-conic-gradient(var(--meter, var(--acc)) 0 25%, var(--line) 0 50%) 0 0 /
        calc(var(--px-ui) * 2) calc(var(--px-ui) * 2);
      animation: blink 1.2s steps(1) infinite;
    }

    @keyframes blink {
      50% {
        background: var(--line);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .part {
        animation: none;
      }
    }
  `,
})
export class PixelMeter {
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  readonly label = input<string>();

  protected readonly cells = computed(() =>
    Array.from({ length: this.max() }, (_, i) =>
      this.value() >= i + 1 ? 'full' : this.value() > i ? 'part' : 'empty',
    ),
  );
}
