import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Ticker } from '@core/animation/ticker';
import { PixelScene, resolvePalette } from '@shared/pixel';
import { PixelAssembly } from '@shared/pixel-assembly/assembly';

/**
 * Renders a PixelScene on the shared page grid (--px-cell / --px-dot).
 *
 * The canvas is one canvas pixel per cell, scaled up by CSS with nearest-neighbour filtering;
 * a CSS mask cuts the gaps between dots. A frame is one Uint32Array fill + one putImageData,
 * so even large grids cost well under a millisecond.
 */
@Component({
  selector: 'app-pixel-canvas',
  styleUrl: './pixel-canvas.scss',
  template: '<canvas #canvas aria-hidden="true"></canvas>',
})
export class PixelCanvas {
  readonly scene = input.required<PixelScene>();
  /** Height in cells, or a function of the width in cells. Width fills the container. */
  readonly rows = input.required<number | ((cols: number) => number)>();
  /** Max redraws per second; pixel motion reads fine (and calmer) below 60. */
  readonly fps = input(30);
  /** Fly the cells in with the page-load / page-switch transition (see PixelAssembly). */
  readonly assemble = input(true);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly ticker = inject(Ticker);
  private readonly assembly = inject(PixelAssembly);

  private ctx!: CanvasRenderingContext2D;
  private image?: ImageData;
  private pixels?: Uint32Array;
  private colors: Uint32Array = new Uint32Array(0);
  private cell = 4;
  private elapsed = 0;
  private stopTicking?: () => void;

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Keep the page transition waiting until the scene has its size and first frame.
    const release = this.assembly.hold();
    destroyRef.onDestroy(release);

    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      this.ctx = canvas.getContext('2d')!;
      this.cell = parseFloat(getComputedStyle(this.host).getPropertyValue('--px-cell')) || 4;
      this.colors = resolvePalette(this.scene().palette, this.host);

      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

      const resize = new ResizeObserver(([entry]) => {
        const cols = Math.max(1, Math.floor(entry.contentRect.width / this.cell));
        const rowsIn = this.rows();
        const rows = typeof rowsIn === 'function' ? rowsIn(cols) : rowsIn;
        if (this.image?.width === cols && this.image.height === rows) return;
        canvas.width = cols;
        canvas.height = rows;
        canvas.style.width = `${cols * this.cell}px`;
        canvas.style.height = `${rows * this.cell}px`;
        this.image = this.ctx.createImageData(cols, rows);
        this.pixels = new Uint32Array(this.image.data.buffer);
        this.scene().resize(cols, rows);
        if (reducedMotion.matches) this.scene().finish();
        this.draw();
        release();
      });
      resize.observe(this.host);

      // Only animate while on screen (and never with reduced motion).
      const visibility = new IntersectionObserver(([entry]) => {
        this.stopTicking?.();
        this.stopTicking = undefined;
        if (entry.isIntersecting && !reducedMotion.matches) {
          this.stopTicking = this.ticker.add((dt) => this.tick(dt));
        }
      });
      visibility.observe(this.host);

      const unregister = this.assemble()
        ? this.assembly.register({
            canvas,
            cell: this.cell,
            dot: parseFloat(getComputedStyle(this.host).getPropertyValue('--px-dot')) || 3,
            scene: () => this.scene(),
            colors: () => this.colors,
          })
        : undefined;

      destroyRef.onDestroy(() => {
        unregister?.();
        resize.disconnect();
        visibility.disconnect();
        this.stopTicking?.();
      });
    });
  }

  /** Redraw after the scene was changed from outside (e.g. regenerated). */
  refresh(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.scene().finish();
    this.draw();
  }

  private tick(dt: number): void {
    this.elapsed += dt;
    if (this.elapsed < 1 / this.fps()) return;
    const changed = this.scene().update(this.elapsed);
    this.elapsed = 0;
    if (changed) this.draw();
  }

  private draw(): void {
    if (!this.image || !this.pixels) return;
    const { cells } = this.scene().grid;
    const { pixels, colors } = this;
    for (let i = 0; i < cells.length; i++) pixels[i] = colors[cells[i]];
    this.ctx.putImageData(this.image, 0, 0);
  }
}
