import { Lang } from '@core/i18n/i18n';
import { mulberry32 } from '@shared/pixel';
import { PebbleTraits, drawCardBackdrop, drawPebbleSprite } from './pebble-traits';

export interface VisitorCardData {
  visitorNumber: number;
  seed: number;
  visitedAt: string; // ISO date string
  traits: PebbleTraits;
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

export function traitList(traits: PebbleTraits): string[] {
  const out = [traits.stone.label, traits.topper.label];
  if (traits.face.id !== 'none') out.push(traits.face.label);
  if (traits.prop.id !== 'none') out.push(traits.prop.label);
  return out;
}

/**
 * Renders the collectible visitor pass onto a crisp 2× canvas (960×540) ready for
 * Copy-to-Clipboard or Save-as-PNG. Pure Canvas2D — zero external dependencies.
 */
export function renderVisitorCardCanvas(data: VisitorCardData, lang: Lang): HTMLCanvasElement {
  const W = 960;
  const H = 540;
  const CELL = 8; // 2× of --px-cell (4px)
  const DOT = 6; // 2× of --px-dot (3px)

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Outer card fill
  ctx.fillStyle = '#101012';
  ctx.fillRect(0, 0, W, H);

  // Inner surface glow subtle gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#16181a');
  grad.addColorStop(1, '#101012');
  ctx.fillStyle = grad;
  ctx.fillRect(CELL, CELL, W - CELL * 2, H - CELL * 2);

  // Full Bayer-dithered backdrop inside the border ring
  ctx.save();
  ctx.beginPath();
  ctx.rect(CELL * 2, CELL * 2, W - CELL * 4, H - CELL * 4);
  ctx.clip();
  drawCardBackdrop(ctx, data.traits.backdrop.id, data.seed, W, H, CELL);
  // Subtle dark readability vignette on the right (text column)
  const vig = ctx.createLinearGradient(W * 0.34, 0, W * 0.56, 0);
  vig.addColorStop(0, 'rgba(16, 16, 18, 0.15)');
  vig.addColorStop(1, 'rgba(16, 16, 18, 0.88)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Outer 1-cell dotted grid ring (signature page border)
  ctx.fillStyle = '#444547';
  const cols = Math.floor(W / CELL);
  const rows = Math.floor(H / CELL);
  for (let c = 0; c < cols; c++) {
    ctx.fillRect(c * CELL, 0, DOT, DOT);
    ctx.fillRect(c * CELL, (rows - 1) * CELL, DOT, DOT);
  }
  for (let r = 1; r < rows - 1; r++) {
    ctx.fillRect(0, r * CELL, DOT, DOT);
    ctx.fillRect((cols - 1) * CELL, r * CELL, DOT, DOT);
  }

  // Left portrait well
  const wellX = CELL * 5;
  const wellY = CELL * 6;
  const wellW = CELL * 44; // 352px
  const wellH = H - CELL * 12; // 444px
  ctx.fillStyle = 'rgba(16, 16, 18, 0.62)';
  ctx.fillRect(wellX, wellY, wellW, wellH);

  // Subtle dotted divider between portrait & info
  ctx.fillStyle = '#2d3133';
  for (let y = wellY; y < wellY + wellH; y += CELL) {
    ctx.fillRect(wellX + wellW, y, DOT, DOT);
  }

  // Draw the unique layered Pebble centered in the portrait well (48×48 @ 6× = 288×288)
  const spriteScale = 6;
  const spriteSize = 48 * spriteScale;
  drawPebbleSprite(
    ctx,
    data.traits,
    wellX + Math.round((wellW - spriteSize) / 2),
    wellY + Math.round((wellH - spriteSize) / 2) + 8,
    spriteScale,
  );

  // Right column metadata
  const rx = wellX + wellW + CELL * 6; // 440px
  const maxRight = W - CELL * 6;
  const mono = '"Paper Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  // Top header tag
  ctx.fillStyle = '#85c08d';
  ctx.font = `500 20px ${mono}`;
  ctx.fillText('AHMET // VISITOR PASS', rx, CELL * 10);

  // Small live-dot indicator next to header
  ctx.fillStyle = '#85c08d';
  ctx.fillRect(maxRight - 14, CELL * 8 + 2, 12, 12);

  // Big visitor number
  ctx.fillStyle = '#eff0f2';
  ctx.font = `500 76px ${mono}`;
  ctx.fillText(formatPassId(data.visitorNumber), rx, CELL * 24);

  // Ordinal line ("142nd visitor" / "142. Besucher")
  ctx.fillStyle = '#abacaf';
  ctx.font = `400 24px ${mono}`;
  ctx.fillText(formatOrdinal(data.visitorNumber, lang), rx, CELL * 30);

  // Dotted horizontal rule
  ctx.fillStyle = '#333638';
  for (let x = rx; x < maxRight; x += CELL) {
    ctx.fillRect(x, CELL * 34, DOT, DOT);
  }

  // Fastfetch-style metadata rows
  const drawStat = (label: string, value: string, y: number, valueColor = '#eff0f2') => {
    ctx.fillStyle = '#727376';
    ctx.font = `400 20px ${mono}`;
    ctx.fillText(label, rx, y);
    ctx.fillStyle = valueColor;
    ctx.fillText(value, rx + 148, y);
  };

  drawStat(lang === 'de' ? 'besucht' : 'visited', formatVisitDate(data.visitedAt, lang), CELL * 41);
  drawStat('pebble', data.traits.stone.label, CELL * 46, '#85c08d');

  // Trait pills line
  const traits = traitList(data.traits).slice(1);
  ctx.fillStyle = '#727376';
  ctx.font = `400 18px ${mono}`;
  ctx.fillText(traits.join(' · '), rx, CELL * 52);

  // Procedural pixel barcode + seed hex at bottom right
  const barY = H - CELL * 11;
  const rng = mulberry32((data.seed ^ data.visitorNumber) >>> 0);
  ctx.fillStyle = '#444547';
  let bx = rx;
  while (bx < rx + 220) {
    const bw = rng() > 0.55 ? 6 : 3;
    if (rng() > 0.35) ctx.fillRect(bx, barY, bw, 28);
    bx += bw + 4;
  }

  const hex = (data.seed >>> 0).toString(16).padStart(8, '0').toUpperCase();
  ctx.fillStyle = '#727376';
  ctx.font = `400 16px ${mono}`;
  ctx.textAlign = 'right';
  ctx.fillText(`ID ${hex}`, maxRight, barY + 22);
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
