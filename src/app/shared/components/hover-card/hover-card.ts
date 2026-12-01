import { Component, input } from '@angular/core';

/**
 * The card a [appHoverCard] trigger shows. Profile-preview layout, adapted to the site:
 * an optional dithered banner, a pixel tile overlapping it, a title row, mono metadata, a short
 * text and fastfetch-style `key → value` rows.
 *
 *   <app-hover-card tone="var(--acc)">
 *     <svg hcBanner>…optional pixel art over the banner, drawn in the tone…</svg>
 *     <span hcMedia class="px-tile">…icon…</span>
 *     <span hcTitle>IMS</span>
 *     <span hcBadge>year 3</span>
 *     <span hcSubtitle>Informatikmittelschule</span>
 *     <span hcAction>…a link or button…</span>
 *     <p>Body text.</p>
 *     <dl class="hc-stats"><div><dt>key</dt><dd>value</dd></div></dl>
 *     <span hcFooter>small print</span>
 *   </app-hover-card>
 *
 * Every slot is optional. Styles live in styles/_hover-card.scss (global, so the trigger is
 * styled before the first card ever opens).
 */
@Component({
  selector: 'app-hover-card',
  host: {
    class: 'hc',
    '[class.hc--banner]': '!!tone()',
    '[style.--hc-tone]': 'tone()',
    '[style.--hc-dither]': 'tone() ? dither : null',
  },
  template: `
    @if (tone()) {
      <div class="hc-banner"><ng-content select="[hcBanner]" /></div>
    }
    <div class="hc-top">
      <div class="hc-media"><ng-content select="[hcMedia]" /></div>
      <div class="hc-action"><ng-content select="[hcAction]" /></div>
    </div>
    <div class="hc-id">
      <div class="hc-title"><ng-content select="[hcTitle]" /><ng-content select="[hcBadge]" /></div>
      <div class="hc-subtitle"><ng-content select="[hcSubtitle]" /></div>
    </div>
    <div class="hc-body"><ng-content /></div>
    <div class="hc-footer"><ng-content select="[hcFooter]" /></div>
  `,
})
export class HoverCard {
  /** Colour of the dithered banner (a CSS colour, ideally a token). No tone, no banner. */
  readonly tone = input<string>();

  protected readonly dither = BANNER_DITHER;
}

/**
 * A 4×24 mask that fades from dense at the top to empty at the bottom with ordered (Bayer 4×4)
 * dithering, drawn with --px-ui pixels. Built once, shared by every card.
 */
const BANNER_DITHER = (() => {
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const rows = 24;
  let rects = '';
  for (let y = 0; y < rows; y++) {
    const density = 0.7 * (1 - y / (rows - 1)) ** 1.3;
    for (let x = 0; x < 4; x++) {
      if ((bayer[y % 4][x] + 0.5) / 16 < density) {
        rects += `<rect x='${x}' y='${y}' width='1' height='1'/>`;
      }
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 ${rows}' shape-rendering='crispEdges'>${rects}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();
