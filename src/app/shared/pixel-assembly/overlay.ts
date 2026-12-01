import { View } from './particles';

/** A fixed canvas over the viewport, one canvas pixel per CSS pixel, that pixels fly on. */
export class Overlay {
  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D;
  private image?: ImageData;
  private pixels?: Uint32Array;

  constructor(private readonly document: Document) {}

  /** Show the overlay and return a cleared buffer the size of the viewport. */
  begin(view: View): { pixels: Uint32Array; width: number; height: number } {
    const canvas = this.ensure();
    canvas.hidden = false;
    if (!this.image || this.image.width !== view.width || this.image.height !== view.height) {
      canvas.width = view.width;
      canvas.height = view.height;
      canvas.style.width = `${view.width}px`;
      canvas.style.height = `${view.height}px`;
      this.image = this.ctx!.createImageData(view.width, view.height);
      this.pixels = new Uint32Array(this.image.data.buffer);
    }
    this.pixels!.fill(0);
    return { pixels: this.pixels!, width: view.width, height: view.height };
  }

  present(): void {
    if (this.image) this.ctx!.putImageData(this.image, 0, 0);
  }

  hide(): void {
    if (this.canvas) this.canvas.hidden = true;
  }

  private ensure(): HTMLCanvasElement {
    if (this.canvas) return this.canvas;
    const canvas = this.document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      zIndex: '100',
      pointerEvents: 'none',
      imageRendering: 'pixelated',
    });
    this.document.body.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    return canvas;
  }
}
