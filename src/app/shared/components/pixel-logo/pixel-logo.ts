import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { LOGOS, LogoName } from '@shared/pixel';
import { PixelAssembly } from '@shared/pixel-assembly/assembly';

/**
 * A real vector logo run through a pixel "shader":
 *   1. rasterise the SVG straight onto a tiny canvas (size / pixel cells),
 *   2. snap every cell to fully opaque or fully transparent (hard pixel edges, no soft fringe),
 *   3. scale the canvas back up with nearest-neighbour filtering.
 * The pixelation level is fixed: it does not change on hover, focus or any other state.
 */
@Component({
  selector: 'app-pixel-logo',
  styleUrl: './pixel-logo.scss',
  host: { '[style.--size.px]': 'size()' },
  template: '<canvas #canvas aria-hidden="true"></canvas>',
})
export class PixelLogo {
  readonly name = input.required<LogoName>();
  /** Displayed size in CSS pixels. */
  readonly size = input(20);
  /** Size of one logo pixel in CSS pixels. */
  readonly pixel = input(1.5);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    // Keep the page transition waiting until the logo is drawn, so its pixels can fly in.
    const release = inject(PixelAssembly).hold();
    inject(DestroyRef).onDestroy(release);

    afterNextRender(() => {
      const image = new Image();
      image.onload = () => {
        this.draw(image);
        release();
      };
      image.onerror = release;
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGOS[this.name()])}`;
    });
  }

  private draw(image: HTMLImageElement): void {
    const resolution = Math.max(4, Math.round(this.size() / this.pixel()));
    const canvas = this.canvas().nativeElement;
    canvas.width = resolution;
    canvas.height = resolution;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, resolution, resolution);

    // Hard alpha: a cell is either the logo or empty.
    const data = ctx.getImageData(0, 0, resolution, resolution);
    const px = data.data;
    for (let i = 3; i < px.length; i += 4) px[i] = px[i] >= 110 ? 255 : 0;
    ctx.putImageData(data, 0, 0);
  }
}
