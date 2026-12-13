// Compare the persistent (incremental) bauble layer with an independent full
// raster after real hits, resize events and restoration of the backing store.
import assert from 'node:assert/strict';
import { launch, gameURL } from './harness.mjs';
import { Game } from '../src/game.js';
const b = await launch();
try {
  for (const [width, height, deviceScaleFactor, level] of [
    [1536, 864, 1.25, 0],
    [393, 852, 3, 4],
    [1600, 986, 1.5, 5],
    [1280, 720, 1, 7],
  ]) {
    const game = new Game(7);
    if (level) game.owned = ['twin', 'plush', 'box'];
    game.loadLevel(level);
    const page = await b.newPage({ offline: true, viewport: { width, height }, deviceScaleFactor });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(save => {
      localStorage.setItem('snowbell-night-v1-game', JSON.stringify(save));
      const callbacks = [];
      let ms = 2000;
      window.requestAnimationFrame = fn => callbacks.push(fn);
      window.frame = dt => {
        ms += dt;
        for (const fn of callbacks.splice(0)) fn(ms);
      };
    }, game.snapshot());
    await page.goto(gameURL);
    await page.waitForFunction(() => !document.querySelector('#boot'), null, { polling: 35 });
    await page.evaluate(() => document.fonts.ready);
    const state = await page.evaluate(() => {
      const b = document.querySelector('#baubles'),
        fx = document.querySelector('#playfx'),
        w = b.width,
        h = b.height;
      // Read a mirror. Readbacks on the live canvas itself can force a
      // renderer switch and change the antialiasing the test is measuring.
      const mirror = document.createElement('canvas');
      mirror.width = w;
      mirror.height = h;
      const ctx = mirror.getContext('2d', { willReadFrequently: true });
      frame(0);
      const key = name =>
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      key(' ');
      let maxChanged = 0,
        checks = 0,
        peak = 0,
        minOpaque = Infinity;
      const snapshot = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(b, 0, 0);
        return ctx.getImageData(0, 0, w, h).data;
      };
      for (let i = 0; i < 175; i++) {
        if (i === 42) key('ArrowRight');
        frame(1000 / 30);
        const combo = Number(document.querySelector('#combo').textContent);
        peak = Math.max(combo, peak);
        if (i % 29 !== 15 || !combo) continue;
        const before = snapshot();
        b.dispatchEvent(new Event('contextrestored'));
        frame(0);
        const after = snapshot();
        let changes = 0,
          solid = 0;
        for (let j = 0; j < before.length; j += 4) {
          if (before[j + 3] > 247) solid++;
          if (
            Math.abs(before[j + 3] - after[j + 3]) > 24 ||
            (before[j + 3] > 90 &&
              Math.abs(before[j] - after[j]) +
                Math.abs(before[j + 1] - after[j + 1]) +
                Math.abs(before[j + 2] - after[j + 2]) >
                100)
          )
            changes++;
        }
        minOpaque = Math.min(minOpaque, solid);
        maxChanged = Math.max(changes, maxChanged);
        checks++;
      }
      return { w, h, maxChanged, checks, peak, minOpaque, same: fx.width === w && fx.height === h };
    });
    console.log(width, height, deviceScaleFactor, level + 1, state);
    assert.equal(state.same, true);
    assert.ok(state.checks > 0 && state.peak > 0);
    assert.ok(state.minOpaque > 1000);
    assert.ok(state.maxChanged < 24, 'persistent layer differs from full repaint');
    await page.setViewportSize({ width: height, height: width });
    const after = await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
      frame(1000 / 120);
      const layers = ['#board', '#baubles', '#frame', '#playfx', '#table'].map(sel =>
        document.querySelector(sel),
      );
      const rgb = layers[0]
        .getContext('2d')
        .getImageData(layers[0].width / 2, layers[0].height / 2, 1, 1).data;
      return (
        rgb[3] === 255 && layers.every(c => c.width === layers[0].width && c.height === layers[0].height)
      );
    });
    assert.equal(after, true);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await b.close();
}
