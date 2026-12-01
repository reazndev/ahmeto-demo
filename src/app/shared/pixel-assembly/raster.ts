import { alpha, computeColor, pack, packColor } from './colors';

/** Pixel-UI keys (styles/_pixel-ui.scss). Their look is rebuilt from the same recipe. */
const FACE = '.px-btn, .px-tile';

/** The .px-btn sheen tile (8 x 7 --px-ui pixels), as in the pixel-face mixin. */
const SHEEN: readonly (readonly [number, number])[] = [
  [0, 0], [2, 0], [4, 0], [6, 0],
  [1, 1], [3, 1], [5, 1], [7, 1],
  [0, 2], [2, 2], [4, 2], [6, 2],
  [1, 3], [5, 3],
  [3, 4], [7, 4],
  [1, 5],
  [5, 6],
]; // prettier-ignore

/**
 * Paint what's visible of `root` into ctx, in viewport coordinates: backgrounds, borders,
 * pixel-UI keys, canvases, images and text, in document (= painting) order.
 *
 * Skips subtrees marked data-assemble="off" and <app-pixel-canvas> (those fly in live).
 * Backgrounds that match the page background are skipped, so the page itself isn't a pixel slab.
 */
export function paint(root: Element, ctx: CanvasRenderingContext2D): void {
  const page = packColor(getComputedStyle(document.body).backgroundColor);
  const range = document.createRange();
  const { width, height } = ctx.canvas;
  const onScreen = (r: DOMRect) => r.bottom > 0 && r.right > 0 && r.top < height && r.left < width;

  const visit = (el: Element) => {
    if (el.getAttribute('data-assemble') === 'off' || el.localName === 'app-pixel-canvas') return;
    const style = getComputedStyle(el);
    if (style.display === 'none') return;
    const shown = style.visibility !== 'hidden';
    if (shown) {
      const rect = el.getBoundingClientRect();
      if (onScreen(rect)) paintElement(ctx, el, style, rect, page);
    }
    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) visit(child as Element);
      else if (shown && child.nodeType === Node.TEXT_NODE)
        paintText(ctx, child as Text, style, range);
    }
  };
  visit(root);
}

function paintElement(
  ctx: CanvasRenderingContext2D,
  el: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  page: number,
): void {
  if (el.matches(FACE)) paintFace(ctx, style, rect);
  else paintBox(ctx, style, rect, page);

  const image =
    el instanceof HTMLCanvasElement ||
    (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0);
  if (image) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(el as CanvasImageSource, rect.left, rect.top, rect.width, rect.height);
  }
}

function paintBox(
  ctx: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  r: DOMRect,
  page: number,
): void {
  const bg = packColor(style.backgroundColor);
  if (alpha(bg) > 0 && bg !== page)
    fill(ctx, style.backgroundColor, r.left, r.top, r.width, r.height);

  const side = (name: 'Top' | 'Right' | 'Bottom' | 'Left') => {
    const w = parseFloat(style.getPropertyValue(`border-${name.toLowerCase()}-width`));
    const color = style.getPropertyValue(`border-${name.toLowerCase()}-color`);
    const visible = style.getPropertyValue(`border-${name.toLowerCase()}-style`) !== 'none';
    return w > 0 && visible && alpha(packColor(color)) > 0 ? { w, color } : undefined;
  };
  const top = side('Top');
  const right = side('Right');
  const bottom = side('Bottom');
  const left = side('Left');
  if (top) fill(ctx, top.color, r.left, r.top, r.width, top.w);
  if (bottom) fill(ctx, bottom.color, r.left, r.bottom - bottom.w, r.width, bottom.w);
  if (left) fill(ctx, left.color, r.left, r.top, left.w, r.height);
  if (right) fill(ctx, right.color, r.right - right.w, r.top, right.w, r.height);
}

/** A pixel-UI key: stepped corners, light top row, two shade rows, dithered sheen. */
function paintFace(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration, r: DOMRect): void {
  const p = parseFloat(style.getPropertyValue('--px-ui')) || 2;
  const token = (name: string) => computeColor(style.getPropertyValue(name).trim());
  const { left: x, top: y, width: w, height: h } = r;

  ctx.save();
  ctx.beginPath();
  const corners: [number, number][] = [
    [0, 2 * p], [p, 2 * p], [p, p], [2 * p, p], [2 * p, 0],
    [w - 2 * p, 0], [w - 2 * p, p], [w - p, p], [w - p, 2 * p], [w, 2 * p],
    [w, h - 2 * p], [w - p, h - 2 * p], [w - p, h - p], [w - 2 * p, h - p], [w - 2 * p, h],
    [2 * p, h], [2 * p, h - p], [p, h - p], [p, h - 2 * p], [0, h - 2 * p],
  ]; // prettier-ignore
  for (const [cx, cy] of corners) ctx.lineTo(x + cx, y + cy);
  ctx.closePath();
  ctx.clip();

  fill(ctx, style.backgroundColor, x, y, w, h);
  fill(ctx, token('--hl'), x, y, w, p);
  fill(ctx, token('--shade-soft'), x, y + h - 2 * p, w, p);
  fill(ctx, token('--shade'), x, y + h - p, w, p);
  ctx.fillStyle = token('--sheen');
  for (let tx = 0; tx < w; tx += 8 * p) {
    for (const [dx, dy] of SHEEN) ctx.fillRect(x + tx + dx * p, y + p + dy * p, p, p);
  }
  ctx.restore();
}

/** Text, glyph by glyph at the exact spot the browser laid each one out. */
function paintText(
  ctx: CanvasRenderingContext2D,
  node: Text,
  style: CSSStyleDeclaration,
  range: Range,
): void {
  const text = node.data;
  if (!text.trim()) return;
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = style.color;
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText('Hg');
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  const transform =
    style.textTransform === 'uppercase'
      ? (s: string) => s.toUpperCase()
      : style.textTransform === 'lowercase'
        ? (s: string) => s.toLowerCase()
        : (s: string) => s;
  const { width, height } = ctx.canvas;

  let i = 0;
  for (const ch of text) {
    const start = i;
    i += ch.length;
    if (/\s/.test(ch)) continue;
    range.setStart(node, start);
    range.setEnd(node, i);
    const r = range.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.right < 0 || r.top > height || r.left > width) continue;
    // The glyph's box is its font's content area: centre the font's ascent + descent in it.
    const baseline = r.top + (r.height - ascent - descent) / 2 + ascent;
    ctx.fillText(transform(ch), r.left, baseline);
  }
}

function fill(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Cut the painted viewport into block x block pixels on the document grid. A block becomes a
 * pixel when enough of it is covered, in the colour of its most opaque sample.
 */
export function quantize(
  ctx: CanvasRenderingContext2D,
  block: number,
  scrollX: number,
  scrollY: number,
  push: (x: number, y: number, color: number) => void,
): void {
  const { width, height } = ctx.canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const mod = (a: number) => ((a % block) + block) % block;
  const ox = mod(-scrollX);
  const oy = mod(-scrollY);
  const threshold = block * block * 255 * 0.35;

  for (let by = oy; by + block <= height; by += block) {
    for (let bx = ox; bx + block <= width; bx += block) {
      let sum = 0;
      let best = 0;
      let bestAlpha = 0;
      for (let dy = 0; dy < block; dy++) {
        for (let dx = 0; dx < block; dx++) {
          const k = ((by + dy) * width + bx + dx) * 4;
          const a = data[k + 3];
          sum += a;
          if (a > bestAlpha) {
            bestAlpha = a;
            best = k;
          }
        }
      }
      if (sum < threshold) continue;
      push(bx + scrollX, by + scrollY, pack(data[best], data[best + 1], data[best + 2], 255));
    }
  }
}
