// Exports the static images of the companion's section states with the same renderer the live
// view uses, driven headlessly.
//
//   node mascot-lab/scripts/companion-sprites.mjs     (needs the lab server: node mascot-lab/serve.mjs)
//
// Writes into mascot-lab/output/sections/:
//   {state}-64.png, {state}-48.png, {state}-24.png   sprites; the 64px one is the docked mobile mode
//   {state}-full.png                                 120 art-pixels: poster of the full companion, shown at 240px
//   {state}-scaled.png                               84 art-pixels: poster of the scaled companion, shown at 168px
//
// The posters stand in until WebGL is up, and are all there is with prefers-reduced-motion.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const LAB = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(LAB, 'output/sections');
const URL = process.env.PEBBLE_URL ?? 'http://localhost:4300';

// Software WebGL: this machine has no GPU.
const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = { 64: 64, 48: 48, 24: 24, full: 120, scaled: 84 };

const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (error) => console.error('page error:', error.message));
await page.goto(`${URL}/?view=sections`);
await page.waitForFunction(() => 'companionLab' in window, null, { timeout: 60_000 });

const images = await page.evaluate((sizes) => {
  const { still, states } = window.companionLab;
  return states.flatMap((state) =>
    Object.entries(sizes).map(([name, grid]) => [`${state}-${name}.png`, still(state, null, grid)]),
  );
}, SIZES);

await mkdir(OUT, { recursive: true });
for (const [name, dataUrl] of images) {
  await writeFile(join(OUT, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
}
await browser.close();
console.log(`wrote ${images.length} files to mascot-lab/output/sections/`);
