/** One SVG path for a pixel drawing: every non-`.` character in `rows` becomes a 1×1 square. */
export function pixelPath(rows: string[]): string {
  let d = '';
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== '.' && ch !== ' ') d += `M${x} ${y}h1v1h-1z`;
    });
  });
  return d;
}
