// Exercise a single loose HTML file with no connection and no asset directory.
import { strict as assert } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { launch } from './harness.mjs';
import { Game } from '../src/game.js';
const directory = resolve(process.argv[2] || 'dist');
const file = resolve(directory, '圣诞弹珠夜.html');
const url = pathToFileURL(file).href;
const exe = await readFile(resolve(directory, 'Windows', '圣诞弹珠夜.exe'));
const game = await readFile(file);
assert.ok(exe.includes(game), 'the native build must contain this exact HTML');
assert.ok(game.equals(await readFile('index.html')), 'browser and packaged files must match');
const browser = await launch();
const errors = [];
async function openGame({ noStorage = false, channel = 'normal' } = {}) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(channel + ': ' + error.message));
  page.on('request', r => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  if (noStorage)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('disabled', 'SecurityError');
        },
      });
      HTMLImageElement.prototype.decode = () => new Promise(() => {});
    });
  await page.goto(url);
  await page.locator('#boot').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#levelName').textContent(), '初雪小镇');
  assert.equal(await page.locator('#pearls span').count(), 7);
  return page;
}
try {
  const p = await openGame({ noStorage: true, channel: 'restricted storage' });
  await p.click('#soundBtn');
  await p.reload();
  await p.locator('#boot').waitFor({ state: 'detached' });
  const box = await p.locator('#board').boundingBox();
  await p.mouse.move(box.x + 150, box.y + 300);
  await p.mouse.down();
  await p.mouse.move(box.x - 12, box.y + 300);
  await p.mouse.up();
  assert.equal(await p.locator('#stock').textContent(), '7');
  await p.keyboard.press('Space');
  await p.waitForFunction(() => document.querySelector('#combo').textContent !== '0');
  assert.equal(await p.locator('#stock').textContent(), '6');
  await p.close();
  const q = await openGame();
  const g = new Game(131);
  g.loadLevel(7);
  g.stock = 1;
  g.turn = 6;
  g.shots = 33;
  // The only two pegs left are at the outer edges, ensuring a miss at the center.
  g.pegs.forEach(peg => {
    peg.lit = peg.x > 75 && peg.x < 725;
  });
  g.angle = 0;
  g.time = 0.85;
  await q.evaluate(s => localStorage.setItem('snowbell-night-v1-game', JSON.stringify(s)), g.snapshot());
  await q.reload();
  await q.locator('#boot').waitFor({ state: 'detached' });
  await q.keyboard.press('Space');
  await q.waitForFunction(
    () =>
      !document.querySelector('#board').classList.contains('inflight') &&
      document.querySelector('#stock').textContent === '0',
  );
  assert.equal(await q.locator('#dialog').getAttribute('data-mode'), 'lost');
  assert.equal(await q.evaluate(() => localStorage.getItem('snowbell-night-v1-game')), null);
  await q.waitForTimeout(220);
  await q.click('[data-do=restart]');
  await q.waitForFunction(() => document.querySelector('#stock').textContent === '7');
  assert.equal(await q.locator('#levelName').textContent(), '初雪小镇');
  await q.close();
  assert.deepEqual(errors, []);
  console.log(
    'PASS. Matching builds, standalone offline play, unavailable storage, deferred image decode, cancelled drag, defeat and restart.',
  );
} finally {
  await browser.close();
}
