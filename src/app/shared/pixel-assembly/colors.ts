/** Packed RGBA, little-endian, ready for a Uint32Array view of ImageData (as in palette.ts). */
export const pack = (r: number, g: number, b: number, a: number) =>
  ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

export const alpha = (packed: number) => packed >>> 24;

let probe: HTMLElement | undefined;
let ctx: CanvasRenderingContext2D | undefined;
const packed = new Map<string, number>();

/**
 * Resolve any CSS colour expression (var(), color-mix(), oklch(), ...) to the value
 * getComputedStyle reports for it, which a canvas fillStyle understands.
 */
export function computeColor(css: string): string {
  if (!probe) {
    probe = document.createElement('span');
    probe.style.display = 'none';
    document.body.appendChild(probe);
  }
  probe.style.color = '';
  probe.style.color = css;
  return getComputedStyle(probe).color;
}

/** A computed colour string as packed RGBA. 0 when transparent or not understood. */
export function packColor(css: string): number {
  const cached = packed.get(css);
  if (cached !== undefined) return cached;
  ctx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = 'transparent';
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  const value = a === 0 ? 0 : pack(r, g, b, a);
  packed.set(css, value);
  return value;
}
