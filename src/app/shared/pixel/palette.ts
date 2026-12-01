/**
 * Palette entries are CSS colours or custom property names ("--sakura-2"), so graphics follow
 * the theme tokens. Entry 0 is always rendered transparent, whatever it says.
 */
export type Palette = readonly string[];

/** Resolves a palette to packed RGBA (little-endian, ready for a Uint32Array view of ImageData). */
export function resolvePalette(palette: Palette, el: Element): Uint32Array {
  const styles = getComputedStyle(el);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const out = new Uint32Array(palette.length);

  palette.forEach((entry, i) => {
    if (i === 0) return;
    const css = entry.startsWith('--') ? styles.getPropertyValue(entry).trim() : entry;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css || 'transparent';
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    out[i] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  });
  return out;
}
