// Capture pixels after CSS transforms, the page compositor and device scaling.
// A region away from the shot should stay unchanged through pointer capture,
// the launch and multiple star/bell hits. No reading the game's canvases.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { launch, gameURL } from './harness.mjs';

const browser = await launch();
try {
  for (const [w, h, dpr, touch] of [
    [1536, 864, 1.25, false],
    [393, 852, 3, true],
  ]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: w, height: h },
      deviceScaleFactor: dpr,
      hasTouch: touch,
      isMobile: touch,
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const queue = [];
      let now = 1000,
        seed = 7;
      Date.now = () => 7;
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      window.requestAnimationFrame = fn => queue.push(fn);
      window.stepFrames = n => {
        for (let i = 0; i < n; i++) {
          now += 1000 / 60;
          for (const cb of queue.splice(0)) cb(now);
        }
      };
    });
    await page.goto(gameURL);
    await page.waitForFunction(() => !document.querySelector('#boot'), null, { polling: 25 });
    await page.evaluate(() => document.fonts.ready);
    const step = n => page.evaluate(n => stepFrames(n), n);
    await step(2);
    const r = await page.locator('#board').boundingBox();
    const xy = (x, y) => ({ x: r.x + (r.width * x) / 800, y: r.y + (r.height * y) / 900 });
    const clip = {
      ...xy(68, 551),
      width: Math.floor((r.width * 153) / 800),
      height: Math.floor((r.height * 192) / 900),
    };
    const capture = async () =>
      sharp(await page.screenshot({ clip }))
        .removeAlpha()
        .raw()
        .toBuffer();
    const ref = await capture();
    // Ensure the sampled region actually has colored ornaments, not a
    // constant blank screenshot.
    let reds = 0;
    for (let i = 0; i < ref.length; i += 3)
      if (ref[i] > 142 && ref[i] > ref[i + 1] * 1.64 && ref[i] > ref[i + 2] * 1.38) reds++;
    assert.ok(reds > 100, 'empty or wrong capture area');
    const diff = async () => {
      const after = await capture();
      assert.equal(after.length, ref.length);
      let moved = 0;
      for (let i = 0; i < ref.length; i += 3)
        if (
          Math.abs(after[i] - ref[i]) +
            Math.abs(after[i + 1] - ref[i + 1]) +
            Math.abs(after[i + 2] - ref[i + 2]) >
          95
        )
          moved++;
      return moved;
    };
    const session = touch ? await page.context().newCDPSession(page) : null;
    async function drag(type, x = 400) {
      const p = xy(x, 375);
      if (touch) {
        return session.send('Input.dispatchTouchEvent', {
          type: 'touch' + type,
          touchPoints: type === 'End' ? [] : [p],
        });
      }
      await page.mouse.move(p.x, p.y);
      if (type === 'Start') await page.mouse.down();
      if (type === 'End') await page.mouse.up();
    }
    await drag('Start');
    let aim = 0,
      hit = 0;
    for (let i = 0; i < 20; i++) {
      await drag('Move', i < 12 ? 400 + Math.sin(i * 1.42) * 304 : i % 2 ? 305 : 308);
      await step(1);
      aim = Math.max(aim, await diff());
    }
    await drag('Move');
    await step(8);
    await drag('End');
    for (let i = 0; i < 32; i++) {
      await step(4);
      hit = Math.max(hit, await diff());
    }
    const combo = Number(await page.locator('#combo').textContent());
    console.log({ w, h, dpr, touch, reds, aim, hit, combo });
    assert.ok(combo >= 4, 'shot must hit several ornaments');
    assert.ok(aim < 28 && hit < 28, 'unrelated ornaments shifted on the composited page');
    assert.deepEqual(await page.locator('#board').boundingBox(), r);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
