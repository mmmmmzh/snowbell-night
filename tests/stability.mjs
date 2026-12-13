// Drive the actual shipping HTML with a reproducible high-contrast aim boundary.
// Pixel comparisons include the table, foreground and effects, without a private game hook.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { launch, gameURL } from './harness.mjs';

const baseline = process.argv[2];
const browser = await launch();
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    let callbacks = [];
    let ms = 1000;
    window.requestAnimationFrame = fn => callbacks.push(fn);
    window.advanceFrame = (hz = 60) => {
      ms += 1000 / hz;
      const list = callbacks;
      callbacks = [];
      list.forEach(cb => cb(ms));
    };
    let n = 7;
    Math.random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 2 ** 32;
    Date.now = () => 7;
  });
  await page.goto(baseline ? pathToFileURL(resolve(baseline)).href : gameURL);
  await page.waitForFunction(() => !document.querySelector('#boot'), null, { polling: 20 });
  await page.evaluate(() => document.fonts.ready);
  const metrics = await page.evaluate(() => {
    const board = document.querySelector('#board');
    const layers = [...document.querySelectorAll('#playfield canvas')];
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    context.canvas.width = 800;
    context.canvas.height = 900;
    const r = board.getBoundingClientRect();
    function point(x, y) {
      board.dispatchEvent(
        new PointerEvent('pointermove', {
          isPrimary: true,
          pointerType: 'mouse',
          clientX: r.x + (r.width * x) / 800,
          clientY: r.y + (r.height * y) / 900,
        }),
      );
    }
    function sample(...box) {
      const [x, y, w, h] = box;
      context.clearRect(x, y, w, h);
      for (const canvas of layers) context.drawImage(canvas, 0, 0, 800, 900);
      return context.getImageData(...box).data;
    }
    const diff = (a, b) => {
      let count = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 95)
          count++;
      }
      return count;
    };
    let minAlpha = 255;
    function stars() {
      for (const [x, y] of [
        [74, 191],
        [192, 225],
        [73, 388],
        [65, 546],
        [132, 215],
      ]) {
        let pixel = board
          .getContext('2d')
          .getImageData(
            Math.round((x * board.width) / 800),
            Math.round((y * board.height) / 900),
            1,
            1,
          ).data;
        minAlpha = Math.min(minAlpha, pixel[3]);
      }
    }
    let resets = 0;
    for (const canvas of layers)
      for (const key of ['width', 'height']) {
        const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, key);
        Object.defineProperty(canvas, key, {
          get: d.get,
          set(v) {
            resets++;
            d.set.call(this, v);
          },
        });
      }
    advanceFrame();
    for (let i = 0; i < 6; i++) window.dispatchEvent(new Event('resize'));
    advanceFrame();
    const corner = [39, 532, 200, 252];
    let ref = sample(...corner),
      farDuringAim = 0,
      worstAim = 0;
    for (let i = 0; i < 100; i++) {
      point(250 + 212 * Math.sin(i / 23), 375);
      advanceFrame(120);
      stars();
      farDuringAim = Math.max(farDuringAim, diff(ref, sample(...corner)));
    }
    let prior;
    for (let i = 0; i < 70; i++) {
      // Two neighboring screen positions at the boundary of the top star.
      point(i % 2 ? 305 : 308, 375);
      advanceFrame();
      const now = sample(280, 147, 170, 171);
      if (i > 12) worstAim = Math.max(worstAim, diff(prior, now));
      prior = now;
    }
    point(400, 400);
    for (let i = 0; i < 24; i++) advanceFrame();
    ref = sample(...corner);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    let worstImpact = 0;
    for (let i = 0; i < 128; i++) {
      advanceFrame();
      stars();
      const now = sample(...corner);
      worstImpact = Math.max(worstImpact, diff(ref, now));
    }
    const combo = Number(document.querySelector('#combo').textContent);
    return { farDuringAim, worstAim, worstImpact, minAlpha, combo, resets };
  });
  console.log('Frame stability', metrics);
  if (!baseline) {
    assert.deepEqual(errors, []);
    assert.ok(metrics.combo >= 4, 'expected real star and bell impacts during simulation');
    assert.ok(metrics.minAlpha >= 250, 'stationary pegs must remain opaque');
    assert.ok(metrics.worstImpact < 45, 'unhit pegs moved on impact');
    assert.ok(metrics.worstAim < 250, 'aim boundary flashes too brightly');
    assert.ok(metrics.farDuringAim < 40, 'unrelated pegs changed when aiming');
    assert.equal(metrics.resets, 0, 'same-size resize cleared backing buffers');
  }
} finally {
  await browser.close();
}
