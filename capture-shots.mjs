// Capture Starfall Defender screenshots with headless Chrome (puppeteer).
// Reads shots.json next to the repo root; writes JPEGs into screenshots/.
// Run from ~/workspace/makefun/tools/shots (puppeteer lives there).
import puppeteer from 'puppeteer';
import { mkdirSync, readFileSync } from 'node:fs';

const REPO = '/home/hatch/workspace/makefun/repos/arcade-game';
const BASE = 'file://' + REPO + '/game/index.html';
const shots = JSON.parse(readFileSync(REPO + '/shots.json', 'utf8'));
mkdirSync(REPO + '/screenshots', { recursive: true });

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('request', (r) => { if (r.url().startsWith('http')) errors.push('network request: ' + r.url()); });

for (const shot of shots) {
  await page.goto(BASE + shot.query, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 900));
  const info = await page.evaluate(() => window.STARFALL.state());
  await page.screenshot({ path: REPO + '/screenshots/' + shot.name, type: 'jpeg', quality: 82 });
  console.log(shot.name, JSON.stringify(info));
}
console.log('console/network errors:', errors.length ? errors : 'none');
await browser.close();
console.log('done');
