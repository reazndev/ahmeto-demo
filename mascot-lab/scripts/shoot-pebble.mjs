// Screenshots Pebble and builds one contact sheet to compare against the references.
//
//   node mascot-lab/scripts/shoot-pebble.mjs [label]   (needs the lab server: node mascot-lab/serve.mjs)
//
// Writes design/mascot/build/contact-<label>.png plus the single shots in
// design/mascot/build/<label>/, and prints the automatic checks (palette, eyes, density,
// reduced motion, off-screen pause, frame time).
//
// Run pebble-sprites.mjs first if the sprites should be up to date on the sheet.

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const LAB = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(LAB, '..');
const URL = process.env.PEBBLE_URL ?? 'http://localhost:4300';
const label = process.argv[2] ?? 'latest';
const BUILD = join(ROOT, 'design/mascot/build');
const SHOTS = join(BUILD, label);

const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const STATES = ['idle', 'loading', 'happy', 'sleeping', 'thinking'];
const REFERENCES = [
  'design/mascot/round-1/08-pebble.jpg',
  'design/mascot/pebble/poses/01-logo.jpg',
  'design/mascot/pebble/poses/02-loading.jpg',
  'design/mascot/pebble/poses/03-peeking.jpg',
  'design/mascot/pebble/poses/04-sleeping.jpg',
  'design/mascot/pebble/poses/05-happy.jpg',
  'design/mascot/pebble/poses/06-thinking.jpg',
  'design/mascot/pebble/pixelation/pebble-px08.png',
  'design/mascot/pebble/pixelation/pebble-px10.png',
];

await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const dataUrl = async (path) => {
  const type = path.endsWith('.png') ? 'png' : 'jpeg';
  return `data:image/${type};base64,${(await readFile(path)).toString('base64')}`;
};
/** Wait until the lab API is up and `count` live views have drawn their first frame. */
const pebblesLive = (count) => (page) =>
  page.waitForFunction(
    (n) => 'pebbleLab' in window && document.querySelectorAll('.pebble.is-live').length >= n,
    count,
    { timeout: 60_000 },
  );
/** Frames the first live view on the page has drawn. */
const renderCount = (page) => page.evaluate(() => window.pebbleLab.views[0].renderCount);

// --- 1. The hero, in context ---------------------------------------------------------------------

const HERO_CLIP = { x: 0, y: 0, width: 1440, height: 420 };
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const hero = await desktop.newPage();
hero.on('pageerror', (error) => console.error('page error:', error.message));
await hero.goto(`${URL}/?view=hero&state=idle&t=0.75`);
await pebblesLive(1)(hero);
await hero.screenshot({ path: join(SHOTS, 'hero.png'), clip: HERO_CLIP });

// Animation and the pause when off screen, measured on the real view.
await hero.goto(`${URL}/?live=1`);
await pebblesLive(6)(hero);
const before = await renderCount(hero);
await hero.waitForTimeout(1000);
const after = await renderCount(hero);
check('animates on screen', after > before, `${after - before} frames in 1 s on software WebGL`);

await hero.evaluate(() => scrollTo(0, document.body.scrollHeight));
await hero.waitForTimeout(400);
const hidden = await renderCount(hero);
await hero.waitForTimeout(800);
check('pauses off screen', (await renderCount(hero)) === hidden);
await desktop.close();

const calm = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const still = await calm.newPage();
await still.goto(`${URL}/?view=hero`);
await pebblesLive(1)(still);
const stillBefore = await renderCount(still);
await still.waitForTimeout(800);
check('reduced motion shows a static frame', (await renderCount(still)) === stillBefore);
await still.screenshot({ path: join(SHOTS, 'hero-reduced-motion.png'), clip: HERO_CLIP });
await calm.close();

// --- 2. The lab: every state at each density, peeking, film strip -------------------------------

// Wide enough for five 320px Pebbles side by side inside the 45% column.
const wide = await browser.newContext({ viewport: { width: 3840, height: 1400 } });
const lab = await wide.newPage();
lab.on('pageerror', (error) => console.error('page error:', error.message));

for (const px of [5, 8, 10]) {
  await lab.goto(`${URL}/?px=${px}`);
  await pebblesLive(6)(lab);
  await lab.waitForSelector('#frames .row:nth-of-type(5) img');
  await lab.locator('#live .row').screenshot({ path: join(SHOTS, `live-px${px}.png`) });
  if (px === 5) {
    await lab.locator('#peek .edge').screenshot({ path: join(SHOTS, 'peek.png') });
    await lab.locator('#frames').screenshot({ path: join(SHOTS, 'frames.png') });
  }
}

// --- 3. Automatic checks on the rendered pixels --------------------------------------------------

const spriteDir = join(LAB, 'output');
const spriteFiles = (await readdir(spriteDir).catch(() => [])).filter((name) => name.endsWith('.png')).sort();
const sprites = Object.fromEntries(
  await Promise.all(spriteFiles.map(async (name) => [name, await dataUrl(join(spriteDir, name))])),
);

const audit = await lab.evaluate(
  async ({ states, sprites }) => {
    const { still, palette, bench } = window.pebbleLab;
    const allowed = new Set(palette.map((hex) => parseInt(hex.slice(1), 16)));
    const eye = parseInt(palette[7].slice(1), 16);
    const body = new Set(palette.slice(0, 7).map((hex) => parseInt(hex.slice(1), 16)));

    const inspect = async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      let offPalette = 0;
      let softAlpha = 0;
      let eyes = 0;
      let top = Infinity;
      let bottom = -1;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha === 0) continue;
        if (alpha !== 255) softAlpha++;
        const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        if (!allowed.has(rgb)) offPalette++;
        if (rgb === eye) eyes++;
        if (body.has(rgb)) {
          const y = Math.floor(i / 4 / image.width);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      return { offPalette, softAlpha, eyes, bodyHeight: bottom - top + 1 };
    };

    const results = [];
    for (const state of states) {
      for (const px of [5, 8, 10]) {
        results.push({ name: `${state} hero px${px}`, ...(await inspect(still(state, null, 'hero', px))) });
      }
    }
    for (const [name, url] of Object.entries(sprites)) results.push({ name, ...(await inspect(url)) });

    return { results, frameMs: bench(90) };
  },
  { states: STATES, sprites },
);

const worst = (key) => audit.results.filter((result) => result[key] > 0).map((result) => result.name);
check('only palette colours', worst('offPalette').length === 0, worst('offPalette').join(', '));
check('alpha is binary', worst('softAlpha').length === 0, worst('softAlpha').join(', '));
const blind = audit.results.filter((result) => result.eyes < 2).map((result) => result.name);
check('eyes survive everywhere', blind.length === 0, blind.join(', ') || `${audit.results.length} images`);
const density = audit.results.find((result) => result.name === 'idle hero px5').bodyHeight;
check('default density is about 100 art-pixels', Math.abs(density - 100) <= 6, `body is ${density} art-pixels tall`);
const coarse = [8, 10].map((px) => audit.results.find((result) => result.name === `idle hero px${px}`).bodyHeight);
check('pixelSize 8 and 10 are coarser', coarse[0] < density && coarse[1] < coarse[0], `${coarse.join(' and ')} art-pixels tall`);
console.log(`frame time: ${audit.frameMs.toFixed(2)} ms per frame (software WebGL, 160x160 art-pixels)`);
await wide.close();

// --- 4. The contact sheet --------------------------------------------------------------------------

const shot = async (name) => dataUrl(join(SHOTS, name));
const figure = (src, caption, style = '') =>
  `<figure><img src="${src}" style="${style}"><figcaption>${caption}</figcaption></figure>`;

const references = await Promise.all(
  REFERENCES.map(async (path) => figure(await dataUrl(join(ROOT, path)), path.split('/').slice(-2).join('/'), 'width:300px')),
);
const spriteFigures = spriteFiles
  .filter((name) => !name.includes('hero'))
  .map((name) => {
    const zoom = name.includes('favicon-16') ? 8 : name.includes('favicon') ? 6 : name.includes('-24') ? 6 : 3;
    return `<figure><div class="sprite"><img src="${sprites[name]}"><img src="${sprites[name]}" style="zoom:${zoom}"></div><figcaption>${name} · 1× and ${zoom}×</figcaption></figure>`;
  });

const html = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #101012; color: #abacaf; font: 13px ui-monospace, monospace; }
  h1 { margin: 0 0 4px; font-size: 18px; font-weight: 500; color: #eff0f2; }
  h2 { margin: 32px 0 12px; padding-top: 16px; border-top: 1px solid #444547; font-size: 14px; font-weight: 500; color: #eff0f2; }
  .row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
  figure { margin: 0; } figcaption { margin-top: 4px; font-size: 11px; }
  img { display: block; image-rendering: pixelated; }
  .sprite { display: flex; align-items: flex-end; gap: 8px; }
  .ok { color: #85c08d; } .fail { color: #e59799; }
  ul { margin: 0; padding: 0; list-style: none; line-height: 1.7; }
</style>
<h1>Pebble contact sheet: ${label}</h1>
<div>${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</div>
<h2>References</h2><div class="row">${references.join('')}</div>
<h2>Hero in context (1440 wide)</h2><div class="row">${figure(await shot('hero.png'), 'lab hero mock, idle, frozen at 0.75 s', 'width:1440px')}</div>
<h2>Every state at the default density (pixelSize 5, 2 screen pixels per art-pixel)</h2><div class="row">${figure(await shot('live-px5.png'), 'live view')}</div>
<h2>Coarser: pixelSize 8 and 10</h2><div class="row">${figure(await shot('live-px8.png'), 'pixelSize 8')}</div><div class="row" style="margin-top:12px">${figure(await shot('live-px10.png'), 'pixelSize 10')}</div>
<h2>Peeking (the view cropped by its container)</h2><div class="row">${figure(await shot('peek.png'), 'overflow: hidden on the parent')}</div>
<h2>Film strip</h2><div class="row">${figure(await shot('frames.png'), 'five moments of every state')}</div>
<h2>Sprites and favicons (mascot-lab/output/)</h2><div class="row">${spriteFigures.join('')}</div>
<h2>Checks</h2><ul>${checks.map((c) => `<li class="${c.ok ? 'ok' : 'fail'}">${c.ok ? 'ok' : 'FAIL'} · ${c.name}${c.detail ? ` · ${c.detail}` : ''}</li>`).join('')}<li>frame time · ${audit.frameMs.toFixed(2)} ms per frame on software WebGL (SwiftShader, no GPU)</li></ul>`;

const sheetPage = await browser.newPage({ viewport: { width: 1760, height: 1000 } });
await sheetPage.setContent(html);
const sheet = join(BUILD, `contact-${label}.png`);
await sheetPage.screenshot({ path: sheet, fullPage: true });
await writeFile(join(SHOTS, 'checks.json'), JSON.stringify({ checks, frameMs: audit.frameMs, images: audit.results }, null, 2));
await browser.close();

console.log(`contact sheet: ${sheet}`);
if (checks.some((c) => !c.ok)) process.exitCode = 1;
