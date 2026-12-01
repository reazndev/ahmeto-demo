// Exports Pebble's static sprites with the same renderer the site uses, driven headlessly.
//
//   node mascot-lab/scripts/pebble-sprites.mjs     (needs the lab server: node mascot-lab/serve.mjs)
//   PEBBLE_URL=http://localhost:4301 node mascot-lab/scripts/pebble-sprites.mjs
//
// Writes into mascot-lab/output/:
//   {state}-64.png, {state}-48.png, {state}-24.png   small sprites of every state
//   {state}-hero.png                                 poster / no-WebGL fallback of the live view
//   favicon-32.png, favicon-16.png                   the logo (idle, front view)
//
// The favicons are too small for a renderer to get right on its own, so they are corrected
// pixel by pixel below (FAVICON_FIXES).

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const LAB = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(LAB, 'output');
const URL = process.env.PEBBLE_URL ?? 'http://localhost:4300';

// Software WebGL: this machine has no GPU.
const CHROMIUM_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

const STATES = ['idle', 'loading', 'happy', 'sleeping', 'thinking'];
const SPRITE_SIZES = [64, 48, 24];

// Hand corrections for the favicons, applied on top of the render: rows of the full image, one
// character per pixel. `.` keeps the rendered pixel, `_` clears it, a digit or letter sets a
// palette colour (0-6 body dark to light, 7 eyes, 8 leaf, 9 leaf shadow).
const FAVICON_FIXES = {
  // 32px: the render holds up. Only the crown is widened by a pixel each side, so the stem does
  // not sit on a bump.
  32: ['', '', '', '', '............6.....6.............'],
  // 16px: redrawn completely. At this size dithering is noise, so the shadow is plain bands; the
  // eyes are one pixel each, and the leaf is four rows so it still reads as a leaf.
  16: [
    '__________88____',
    '________8888____',
    '_______9988_____',
    '_______9________',
    '_____666666_____',
    '___5666666666___',
    '__566666666666__',
    '__566676676666__',
    '_4566666666666__',
    '_4566666666666__',
    '_3566666666666__',
    '_3456666666666__',
    '_2345666666665__',
    '__23455555554___',
    '___122333332____',
    '________________',
  ],
};

const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (error) => console.error('page error:', error.message));

await page.goto(`${URL}/`);
await page.waitForFunction(() => 'pebbleLab' in window, null, { timeout: 60_000 });

/** Render one still in the page, optionally patch pixels, and return the PNG bytes. */
async function still(state, kind, size, fixes = []) {
  const dataUrl = await page.evaluate(
    async ([state, kind, size, fixes]) => {
      const { still, palette } = window.pebbleLab;
      const url = still(state, null, kind, size);
      if (!fixes.length) return url;

      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      fixes.forEach((row, y) => {
        [...row].forEach((cell, x) => {
          if (cell === '.') return;
          context.clearRect(x, y, 1, 1);
          if (cell === '_') return;
          context.fillStyle = palette[parseInt(cell, 36)];
          context.fillRect(x, y, 1, 1);
        });
      });
      return canvas.toDataURL('image/png');
    },
    [state, kind, size, fixes],
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

await mkdir(OUT, { recursive: true });
const written = [];
const save = async (name, bytes) => {
  await writeFile(join(OUT, name), bytes);
  written.push(name);
};

for (const state of STATES) {
  for (const size of SPRITE_SIZES) await save(`${state}-${size}.png`, await still(state, 'sprite', size));
  await save(`${state}-hero.png`, await still(state, 'hero', 5));
}
for (const size of [32, 16]) {
  await save(`favicon-${size}.png`, await still('idle', 'icon', size, FAVICON_FIXES[size]));
}

await browser.close();
console.log(`wrote ${written.length} files to mascot-lab/output/`);
