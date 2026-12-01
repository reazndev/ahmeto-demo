import { Lang } from '@core/i18n/i18n';
import { ART_H, ART_W } from './pebble-art';
import { PebbleTraits, backdropFor, drawCardBackdrop } from './pebble-traits';

export interface VisitorCardData {
  visitorNumber: number;
  seed: number;
  visitedAt: string; // ISO date string
  traits: PebbleTraits;
  /** The browser's own seed (visitor-card.ts): picks and lays out the background pattern. */
  backdropSeed: number;
}

export function formatOrdinal(n: number, lang: Lang): string {
  if (lang === 'de') return `${n}. Besucher`;
  const mod100 = n % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : n % 10 === 1
        ? 'st'
        : n % 10 === 2
          ? 'nd'
          : n % 10 === 3
            ? 'rd'
            : 'th';
  return `${n}${suffix} visitor`;
}

export function formatVisitDate(iso: string, lang: Lang): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatPassId(n: number): string {
  return `#${String(n).padStart(4, '0')}`;
}

/** The traits in a few words, for the image's label and the copied text. */
export function traitSummary(traits: PebbleTraits): string {
  const parts = [`${traits.stone.label} Pebble`, traits.mood.label];
  if (traits.hat.id !== 'none') parts.push(traits.hat.label);
  if (traits.item.id !== 'none') parts.push(traits.item.label);
  if (traits.glasses) parts.push('glasses');
  return parts.join(', ');
}

/**
 * Renders the collectible visitor pass onto a crisp 2× canvas (1024×576) ready for
 * Copy-to-Clipboard or Save-as-PNG. Pure Canvas2D — zero external dependencies.
 *
 * The size is exactly 2× the on-page box (512×288 CSS px = 128×72 cells), and everything is laid
 * out in whole cells, so the pixel art maps 1:1 onto device pixels instead of smearing.
 */
export function renderVisitorCardCanvas(
  data: VisitorCardData,
  lang: Lang,
  opts: {
    /** The teaser shown before a visitor has claimed a number: `#????`. */
    masked?: boolean;
    /** The 3D Pebble (pebble-art.ts), ART_W x ART_H art-pixels, or a poster. Without it: no Pebble. */
    art?: CanvasImageSource | null;
  } = {},
): HTMLCanvasElement {
  const W = 1024;
  const H = 576;
  const CELL = 8; // 2× of --px-cell (4px)

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Flat page colour, then the Bayer-dithered backdrop edge to edge.
  ctx.fillStyle = '#101012';
  ctx.fillRect(0, 0, W, H);
  drawCardBackdrop(ctx, backdropFor(data.backdropSeed).id, data.backdropSeed, W, H, CELL);

  // Behind the text, the pattern goes gradually soft and dark towards the right edge, so the
  // text reads clearly. The left (Pebble's side) stays crisp pixels.
  const FADE_FROM = W * 0.5;
  const FADE_TO = W * 0.78;
  const soft = document.createElement('canvas');
  soft.width = W;
  soft.height = H;
  const sctx = soft.getContext('2d')!;
  sctx.filter = 'blur(10px)';
  sctx.drawImage(canvas, 0, 0);
  sctx.filter = 'none';
  const reveal = sctx.createLinearGradient(FADE_FROM, 0, FADE_TO, 0);
  reveal.addColorStop(0, 'rgba(0, 0, 0, 0)');
  reveal.addColorStop(1, 'rgba(0, 0, 0, 1)');
  sctx.globalCompositeOperation = 'destination-in';
  sctx.fillStyle = reveal;
  sctx.fillRect(0, 0, W, H);
  ctx.drawImage(soft, 0, 0);
  const shade = ctx.createLinearGradient(FADE_FROM, 0, W, 0);
  shade.addColorStop(0, 'rgba(16, 16, 18, 0)');
  shade.addColorStop(0.55, 'rgba(16, 16, 18, 0.6)');
  shade.addColorStop(1, 'rgba(16, 16, 18, 0.8)');
  ctx.fillStyle = shade;
  ctx.fillRect(FADE_FROM, 0, W - FADE_FROM, H);

  // The 3D Pebble down the left, the card's full height. One art-pixel is 4 card pixels (2 CSS
  // px on the page); pebble-art.ts already centred it with the same gap above as below.
  const ART_PX = 4;
  if (opts.art) {
    ctx.imageSmoothingEnabled = false;
    if (opts.art instanceof HTMLCanvasElement) {
      ctx.drawImage(opts.art, 0, 0, ART_W * ART_PX, ART_H * ART_PX);
    } else {
      // The square poster (no WebGL): as tall as the card, centred in the same space.
      ctx.drawImage(opts.art, ((ART_W - ART_H) * ART_PX) / 2, 0, H, H);
    }
  }

  // Text down the right, aligned to the right edge.
  const right = W - CELL * 4;
  const mono = '"Paper Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';

  // Big visitor number: the one place the number appears.
  ctx.fillStyle = '#eff0f2';
  ctx.font = `500 104px ${mono}`;
  // Masked: the teaser shown before a visitor has claimed a number.
  ctx.fillText(opts.masked ? '#????' : formatPassId(data.visitorNumber), right, CELL * 18);

  // The card's contents, one per row: the date, then only the things this Pebble has (no
  // category words, and no row for a trait it doesn't have, like no hat).
  const t = data.traits;
  const lines: [string, string][] = [
    [formatVisitDate(data.visitedAt, lang), '#abacaf'],
    [t.stone.label, '#85c08d'],
  ];
  if (t.hat.id !== 'none') lines.push([t.hat.label, '#eff0f2']);
  lines.push([t.item.label, '#eff0f2'], [t.mood.label, '#eff0f2']);
  if (t.glasses) lines.push(['Round Glasses', '#eff0f2']);
  ctx.font = `400 26px ${mono}`;
  lines.forEach(([text, color], i) => {
    ctx.fillStyle = color;
    ctx.fillText(text, right, CELL * (28 + i * 6));
  });

  // Bottom right: where the card is from, in the accent green so it stands out.
  ctx.fillStyle = '#85c08d';
  ctx.font = `500 28px ${mono}`;
  ctx.fillText('ahmet-portfolio.ch', right, H - CELL * 5);
  ctx.textAlign = 'left';

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to render PNG'));
    }, 'image/png');
  });
}
