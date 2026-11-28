// End-to-end checks for Earth Journey.  Run:  npm start  (in one terminal)  then  npm test
// Needs Playwright with Chromium available (npm i -D playwright && npx playwright install chromium).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || 'test-results';
mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`); };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function newPage(viewport) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  // let GSAP run in real time even when the software renderer is slow
  await page.addInitScript(() => window.addEventListener('DOMContentLoaded', () => window.gsap && window.gsap.ticker.lagSmoothing(0)));
  return page;
}
const state = (page) => page.evaluate(() => ({ mode: window.__earth.mode, u: window.__earth.u, playing: window.__earth.playing, stage: window.__earth.stage }));

try {
  // ── desktop flow
  const page = await newPage({ width: 1280, height: 720 });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__earth?.mode === 'intro', null, { timeout: 90000 });
  check('loads and shows the intro', true);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/01-intro.png` });

  await page.evaluate(() => document.querySelector('#begin').click());
  await page.waitForTimeout(3500);
  let s = await state(page);
  check('Begin starts the journey', s.mode === 'globe' && s.playing && s.u > 0, `u=${s.u.toFixed(2)}`);
  check('HUD is visible', await page.isVisible('#hud'));

  await page.click('#play-btn');
  s = await state(page);
  check('Play button pauses', !s.playing);

  // timeline scrub
  const box = await page.locator('#tl-track').boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  s = await state(page);
  check('dragging the timeline scrubs time', Math.abs(s.u - 0.55 * 27) < 1.1, `u=${s.u.toFixed(2)}`);

  // keyboard travel
  const before = Math.round(s.u);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(2500);
  s = await state(page);
  check('→ key moves to the next era', Math.round(s.u) === before + 1, `stage ${before} → ${Math.round(s.u)}`);

  // open an era from its timeline marker
  await page.locator('.marker').nth(16).click();
  await page.waitForFunction(() => window.__earth.mode === 'era', null, { timeout: 15000 });
  await page.waitForTimeout(3000);
  const title = await page.getAttribute('#era-title', 'aria-label');
  const figures = await page.locator('#era-svg .item').count();
  check('clicking a marker opens its era scene', title === 'The Age of Dinosaurs', title);
  check('era scene has animated figures', figures > 5, `${figures} figures`);
  await page.screenshot({ path: `${SHOTS}/02-era-dinosaurs.png` });

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(2500);
  check('→ inside a scene goes to the next era', (await page.getAttribute('#era-title', 'aria-label')) === 'The Chicxulub Impact');
  check('URL hash follows the open era', (await page.evaluate(() => location.hash)) === '#chicxulub');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(1800);
  s = await state(page);
  check('Esc returns to the globe', s.mode === 'globe' && (await page.isHidden('#era')), `stage=${s.stage}`);

  // every era scene builds and renders
  await page.evaluate(() => { window.__earth.u = 0; });
  await page.locator('.marker').nth(0).click();
  await page.waitForFunction(() => window.__earth.mode === 'era', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  const names = [];
  for (let k = 0; k < 28; k++) {
    names.push(await page.getAttribute('#era-title', 'aria-label'));
    if (k < 27) { await page.click('#era-next'); await page.waitForTimeout(1400); }
  }
  check('all 28 era scenes open in order', new Set(names).size === 28, `${names[0]} … ${names[27]}`);
  check('last era disables “next”', await page.isDisabled('#era-next'));
  await page.click('#era-close');
  await page.waitForTimeout(1500);

  // about dialog
  await page.click('#about-btn');
  check('About dialog opens', await page.isVisible('#about'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('About dialog closes', !(await page.isVisible('#about')));
  await page.close();

  // ── deep link
  const deep = await newPage({ width: 1280, height: 720 });
  await deep.goto(BASE + '#snowball');
  await deep.waitForFunction(() => window.__earth?.mode === 'era', null, { timeout: 90000 });
  check('deep link #snowball opens that era', (await deep.getAttribute('#era-title', 'aria-label')) === 'Snowball Earth');
  await deep.close();

  // ── phone layout
  const phone = await newPage({ width: 390, height: 844 });
  await phone.goto(BASE);
  await phone.waitForFunction(() => window.__earth?.mode === 'intro', null, { timeout: 90000 });
  await phone.evaluate(() => document.querySelector('#explore').click());
  await phone.waitForTimeout(5000);
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('phone: no horizontal page overflow', overflow <= 0, `overflow=${overflow}px`);
  await phone.screenshot({ path: `${SHOTS}/03-phone-globe.png` });
  await phone.evaluate(() => document.querySelector('#step-in').click());
  await phone.waitForFunction(() => window.__earth.mode === 'era', null, { timeout: 15000 });
  await phone.waitForTimeout(3000);
  const panel = await phone.locator('#era-panel').boundingBox();
  check('phone: era panel fits the screen', panel && panel.x >= 0 && panel.x + panel.width <= 390, JSON.stringify(panel && { x: Math.round(panel.x), w: Math.round(panel.width) }));
  await phone.screenshot({ path: `${SHOTS}/04-phone-era.png` });
  await phone.close();
} catch (e) {
  check('test run completed without exceptions', false, e.message);
} finally {
  check('no JavaScript errors in the console', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
