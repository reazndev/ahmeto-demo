// Screenshots the companion and builds one contact sheet per round, next to the reference images.
//
//   node mascot-lab/scripts/companion-sprites.mjs        (first, so the sprites on the sheet are current)
//   node mascot-lab/scripts/shoot-companion.mjs r01      (needs the lab server: node mascot-lab/serve.mjs)
//
// Writes design/mascot/build/companion-contact-<round>.png plus the single shots in
// design/mascot/build/companion-<round>/, and prints the automatic checks: palette, alpha and
// eyes of every state, the scroll behaviour of the demo page (hello → about, activation, fast
// scrolls), the responsive modes, reduced motion, the pause while hidden, and the frame time.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const LAB = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(LAB, '..');
const URL = process.env.PEBBLE_URL ?? 'http://localhost:4300';
const round = process.argv[2] ?? 'latest';
const BUILD = join(ROOT, 'design/mascot/build');
const SHOTS = join(BUILD, `companion-${round}`);

const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const STATES = ['hello', 'about', 'projects', 'skills', 'oss', 'learning', 'footer'];
const REFERENCES = {
  hello: 'hello-a-wave.jpg',
  about: 'about-a-swiss-flag.jpg',
  projects: 'projects-a-laptop.jpg',
  skills: 'skills-a-juggling.jpg',
  oss: 'oss-a-merge-sign.jpg',
  learning: 'learning-b-reading.jpg',
  footer: 'footer-b-bonsai.jpg',
};
// Put away, the spin with the swap in its middle, pull out, settled.
const FILM = [0, 0.14, 0.3, 0.4, 0.475, 0.56, 0.66, 0.78, 0.9, 1.15];

await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail: String(detail) });
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`);
};
const dataUrl = async (path) =>
  `data:image/${path.endsWith('.png') ? 'png' : 'jpeg'};base64,${(await readFile(path)).toString('base64')}`;
const save = (name, url) => writeFile(join(SHOTS, name), Buffer.from(url.split(',')[1], 'base64'));

const open = async (context, query) => {
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('page error:', error.message));
  await page.goto(`${URL}/?${query}`);
  await page.waitForFunction(() => 'companionLab' in window, null, { timeout: 60_000 });
  return page;
};
/** The demo page, once the companion is up (and, where there is one, the 3D view has drawn). */
const openDemo = async (context, query = '', live = true) => {
  const page = await open(context, `view=companion${query}`);
  await page.waitForFunction(() => window.companionLab.companion !== undefined);
  if (live) await page.waitForSelector('.pebble-companion-stage.is-live', { timeout: 60_000 });
  return page;
};
const companion = (page, key) => page.evaluate((k) => window.companionLab.companion[k], key);
/** Scroll so that the section `name` crosses the activation line (the footer: to the very end). */
const scrollToSection = (page, name) =>
  page.evaluate((n) => {
    const section = document.querySelector(`.mock.${n}`);
    const y = n === 'footer' ? document.documentElement.scrollHeight : section.offsetTop - innerHeight * 0.4 + 60;
    scrollTo(0, Math.max(0, y));
  }, name);

// --- 1. Every state as a still, and one transition as a film strip ---------------------------------

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const lab = await open(desktop, 'view=sections');

const stills = await lab.evaluate(
  async ({ states, film }) => {
    const { still, transition, gridAt, palette, bench } = window.companionLab;
    const allowed = new Set(palette.map((hex) => parseInt(hex.slice(1), 16)));
    const eye = parseInt(palette[7].slice(1), 16);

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
      let edge = 0;
      const used = new Set();
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha === 0) continue;
        if (alpha !== 255) softAlpha++;
        const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        if (!allowed.has(rgb)) offPalette++;
        if (rgb === eye) eyes++;
        used.add(palette.findIndex((hex) => parseInt(hex.slice(1), 16) === rgb));
        // Anything on the outermost column or the top row means a prop is cut off by the canvas.
        const x = (i / 4) % image.width;
        const y = Math.floor(i / 4 / image.width);
        if (x === 0 || x === image.width - 1 || y === 0) edge++;
      }
      return { offPalette, softAlpha, eyes, edge, extras: [...used].filter((index) => index >= 10).sort() };
    };

    const grids = { px5: gridAt(5), px12: gridAt(12) };
    const images = {};
    const audit = [];
    for (const state of states) {
      for (const [name, grid] of Object.entries(grids)) {
        const url = still(state, null, grid, true);
        images[`${state}-${name}`] = url;
        audit.push({ name: `${state} ${name}`, ...(await inspect(url)) });
      }
      for (const size of [64, 48, 24, 120, 84]) {
        audit.push({ name: `${state} ${size}`, ...(await inspect(still(state, null, size))) });
      }
    }
    film.forEach((u, i) => (images[`film-${i}`] = transition('projects', 'skills', u, 120)));
    for (let i = 0; i < film.length; i++) audit.push({ name: `film ${film[i]}`, film: true, ...(await inspect(images[`film-${i}`])) });

    return { images, audit, grids, frameMs: { full: bench(128, 120), scaled: bench(128, 84), px5: bench(64, grids.px5) } };
  },
  { states: STATES, film: FILM },
);
for (const [name, url] of Object.entries(stills.images)) await save(`${name}.png`, url);

const names = (list) => list.map((item) => item.name).join(', ');
const offPalette = stills.audit.filter((image) => image.offPalette > 0);
check('only palette colours and the four documented extras', offPalette.length === 0, names(offPalette) || `${stills.audit.length} images`);
const soft = stills.audit.filter((image) => image.softAlpha > 0);
check('alpha is binary', soft.length === 0, names(soft));
// During the spin the back faces the viewer, so the film strip may hide the eyes.
const blind = stills.audit.filter((image) => !image.film && image.eyes < 2);
check('eyes visible in every state at every size', blind.length === 0, names(blind));
const cut = stills.audit.filter((image) => image.edge > 0);
check('no prop is cut off by the canvas', cut.length === 0, names(cut));
const extras = Object.fromEntries(STATES.map((state) => [state, stills.audit.find((image) => image.name === `${state} px5`).extras]));
// As documented in the README. The footer's bark is the trunk of the lab's bonsai.
const DOCUMENTED = { hello: '', about: '10 11', projects: '', skills: '', oss: '11', learning: '12 13 14', footer: '13' };
check(
  'extra colours only where documented',
  STATES.every((state) => extras[state].join(' ') === DOCUMENTED[state]),
  Object.entries(extras).map(([state, list]) => `${state}: ${list.join(' ') || 'none'}`).join(' · '),
);
await lab.close();

// --- 2. The demo page: scrolling ----------------------------------------------------------------------

const demo = await openDemo(desktop);
check('starts with hello at the top of the page', (await companion(demo, 'state')) === 'hello');
await demo.waitForTimeout(2900);
check('changes to about after 2.5 s', (await companion(demo, 'state')) === 'about');

const followed = [];
for (const [section, state] of [['projects', 'projects'], ['skills', 'skills'], ['oss', 'oss'], ['learning', 'learning'], ['footer', 'footer']]) {
  await scrollToSection(demo, section);
  await demo.waitForTimeout(600);
  followed.push(`${section}: ${await companion(demo, 'state')}`);
  if (section === 'skills') {
    await demo.waitForTimeout(1500);
    await demo.screenshot({ path: join(SHOTS, 'demo-1440.png') });
  }
}
check('follows the section under the 40% line', followed.join(', ') === 'projects: projects, skills: skills, oss: oss, learning: learning, footer: footer', followed.join(', '));

// A fast scroll through everything: Pebble only reacts to where it ends.
await demo.waitForTimeout(1500);
const before = await companion(demo, 'transitions');
for (const section of ['learning', 'oss', 'skills', 'projects']) {
  await scrollToSection(demo, section);
  await demo.waitForTimeout(90);
}
await demo.waitForTimeout(2000);
const after = await companion(demo, 'transitions');
check('a fast scroll plays one transition, to where it ended', after - before === 1 && (await companion(demo, 'state')) === 'projects', `${after - before} transition, state ${await companion(demo, 'state')}`);

// Back at the top it is about, never hello again.
await demo.evaluate(() => scrollTo(0, 0));
await demo.waitForTimeout(700);
check('back at the top it stays about', (await companion(demo, 'state')) === 'about');

// Hidden tab: no frames.
await demo.waitForTimeout(1300);
const running = await companion(demo, 'renderCount');
await demo.waitForTimeout(500);
const stillRunning = await companion(demo, 'renderCount');
await demo.evaluate(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
});
await demo.waitForTimeout(200);
const paused = await companion(demo, 'renderCount');
await demo.waitForTimeout(700);
check('animates, and pauses while the tab is hidden', stillRunning > running && (await companion(demo, 'renderCount')) === paused, `${stillRunning - running} frames in 0.5 s, then 0`);
await demo.close();

// The first scroll inside the intro ends the greeting at once.
const eager = await openDemo(desktop);
await eager.evaluate(() => scrollTo(0, 60));
await eager.waitForTimeout(150);
check('the first scroll inside the intro changes hello to about', (await companion(eager, 'state')) === 'about');
await eager.close();

// The debug hook: one moment of one transition, the same every time.
const frozen = await openDemo(desktop, '&state=skills&from=projects&t=0.3&debug=0');
await frozen.locator('.pebble-companion').screenshot({ path: join(SHOTS, 'debug-hook.png'), omitBackground: true });
const frozenFrames = await companion(frozen, 'renderCount');
await frozen.waitForTimeout(500);
check('?state&from&t freezes one frame of a transition', (await companion(frozen, 'renderCount')) === frozenFrames);
await frozen.close();
await desktop.close();

// --- 3. Responsive modes and reduced motion ------------------------------------------------------------

const laptop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const scaled = await openDemo(laptop);
await scrollToSection(scaled, 'oss');
await scaled.waitForTimeout(2200);
const scaledBox = await scaled.locator('.pebble-companion').boundingBox();
const scaledColumn = await scaled.locator('.page').boundingBox();
check(
  '1280 wide: scaled, live, inside the right margin',
  (await companion(scaled, 'mode')) === 'scaled' && (await companion(scaled, 'is3d')) && scaledBox.x >= scaledColumn.x + scaledColumn.width && scaledBox.x + scaledBox.width <= 1280,
  `${scaledBox.width}px wide at x ${scaledBox.x}, column ends at ${scaledColumn.x + scaledColumn.width}`,
);
await scaled.screenshot({ path: join(SHOTS, 'demo-1280.png') });
await laptop.close();

const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const docked = await openDemo(phone, '', false);
await scrollToSection(docked, 'projects');
await docked.waitForTimeout(900);
const sprite = await docked.locator('.pebble-companion-dock img').getAttribute('src');
check(
  '390 wide: docked 64px sprite, no 3D, swaps per section',
  (await companion(docked, 'mode')) === 'docked' && !(await companion(docked, 'is3d')) && (await docked.locator('.pebble-companion canvas').count()) === 0 && sprite.endsWith('projects-64.png'),
  sprite,
);
await docked.screenshot({ path: join(SHOTS, 'demo-390.png') });
await docked.locator('.pebble-companion-dock').tap();
await docked.waitForTimeout(400);
const hiddenBox = await docked.locator('.pebble-companion-dock').boundingBox();
check('tap hides the docked sprite', (await docked.locator('.pebble-companion.is-hidden').count()) === 1 && hiddenBox.y > 844 - 30, `top edge at ${hiddenBox.y} of 844`);
await phone.close();

const calm = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const quiet = await openDemo(calm, '', false);
await scrollToSection(quiet, 'learning');
await quiet.waitForTimeout(700);
const poster = await quiet.locator('.pebble-companion-poster').getAttribute('src');
check(
  'reduced motion: a static image per section, no 3D',
  !(await companion(quiet, 'is3d')) && (await quiet.locator('.pebble-companion canvas').count()) === 0 && poster.endsWith('learning-full.png'),
  poster,
);
await quiet.screenshot({ path: join(SHOTS, 'demo-reduced-motion.png') });
await calm.close();

const { full, scaled: scaledMs, px5 } = stills.frameMs;
const frameTime = `${full.toFixed(2)} ms at 120 art-pixels (full), ${scaledMs.toFixed(2)} ms at 84 (scaled), ${px5.toFixed(2)} ms at ${stills.grids.px5} (pixelSize 5)`;
console.log(`frame time on software WebGL: ${frameTime}`);

// --- 4. The contact sheet --------------------------------------------------------------------------------

const shot = (name) => dataUrl(join(SHOTS, name));
const figure = (src, caption, style = '') =>
  `<figure><img src="${src}" style="${style}"><figcaption>${caption}</figcaption></figure>`;
const spriteDir = join(LAB, 'output/sections');

const rows = [];
for (const state of STATES) {
  const sprites = [];
  for (const [size, zoom] of [[64, 2], [48, 2], [24, 4]]) {
    const src = await dataUrl(join(spriteDir, `${state}-${size}.png`)).catch(() => '');
    sprites.push(figure(src, `${size}px · ${zoom}×`, `width:${size * zoom}px`));
  }
  rows.push(`<div class="row state" id="row-${state}">
    ${figure(await dataUrl(join(ROOT, 'design/mascot/sections', REFERENCES[state])), `reference · ${REFERENCES[state]}`, 'width:320px')}
    ${figure(await shot(`${state}-px5.png`), `${state} · pixelSize 5 · 2×`, `width:${stills.grids.px5 * 2}px`)}
    ${figure(await shot(`${state}-px12.png`), `${state} · pixelSize 12 · 4×`, `width:${stills.grids.px12 * 4}px`)}
    ${sprites.join('')}
  </div>`);
}
const film = [];
for (let i = 0; i < FILM.length; i++) film.push(figure(await shot(`film-${i}.png`), `${FILM[i].toFixed(2)} s`, 'width:180px'));

const html = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #101012; color: #abacaf; font: 13px ui-monospace, monospace; }
  h1 { margin: 0 0 4px; font-size: 18px; font-weight: 500; color: #eff0f2; }
  h2 { margin: 32px 0 12px; padding-top: 16px; border-top: 1px solid #444547; font-size: 14px; font-weight: 500; color: #eff0f2; }
  .row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
  .state { margin-bottom: 16px; padding: 8px; }
  figure { margin: 0; } figcaption { margin-top: 4px; font-size: 11px; }
  img { display: block; image-rendering: pixelated; }
  .ok { color: #85c08d; } .fail { color: #e59799; }
  ul { margin: 0; padding: 0; list-style: none; line-height: 1.7; }
</style>
<h1>Pebble companion contact sheet: ${round}</h1>
<div>${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</div>
<h2>The seven states next to their references</h2>${rows.join('')}
<h2>Transition projects → skills (put away 0.25 s, spin 0.45 s with the swap at 180°, pull out 0.35 s)</h2><div class="row" id="film">${film.join('')}${figure(await shot('debug-hook.png'), '?state=skills&from=projects&t=0.3 on the demo page', 'width:240px')}</div>
<h2>The demo page at 1440, 1280 and 390 wide, and with reduced motion</h2>
<div class="row" id="demos">${figure(await shot('demo-1440.png'), '1440: full, live 3D', 'width:760px;image-rendering:auto')}${figure(await shot('demo-1280.png'), '1280: scaled, coarser', 'width:676px;image-rendering:auto')}</div>
<div class="row" style="margin-top:12px">${figure(await shot('demo-390.png'), '390: docked 64px sprite', 'width:292px;image-rendering:auto')}${figure(await shot('demo-reduced-motion.png'), '1440 with prefers-reduced-motion: static image', 'width:760px;image-rendering:auto')}</div>
<h2>Checks</h2><ul>${checks.map((c) => `<li class="${c.ok ? 'ok' : 'fail'}">${c.ok ? 'ok' : 'FAIL'} · ${c.name}${c.detail ? ` · ${c.detail}` : ''}</li>`).join('')}<li>frame time on software WebGL (SwiftShader, no GPU) · ${frameTime}</li></ul>`;

const sheetPage = await browser.newPage({ viewport: { width: 1640, height: 1000 } });
await sheetPage.setContent(html);
const sheet = join(BUILD, `companion-contact-${round}.png`);
await sheetPage.screenshot({ path: sheet, fullPage: true });
// The rows again as single images, which are easier to look at closely than the whole sheet.
for (const state of STATES) await sheetPage.locator(`#row-${state}`).screenshot({ path: join(SHOTS, `row-${state}.png`) });
await sheetPage.locator('#film').screenshot({ path: join(SHOTS, 'row-film.png') });
await writeFile(join(SHOTS, 'checks.json'), JSON.stringify({ checks, frameMs: stills.frameMs, images: stills.audit }, null, 2));
await browser.close();

console.log(`contact sheet: ${sheet}`);
if (checks.some((c) => !c.ok)) process.exitCode = 1;
