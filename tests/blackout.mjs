// Cover the entire playfield instead of sampling a single quiet corner.
// Read frames AFTER browser compositing, so this test does not change the
// canvas backing store or force a graphics-backend switch by reading it.
import { strict as assert } from 'node:assert';
import sharp from 'sharp';
import { launch, gameURL } from './harness.mjs';

const browser = await launch();
try {
  for (const [w, h, dpr] of [
    [1920, 1080, 1],
    [1536, 864, 1.25],
    [390, 844, 3],
  ]) {
    const p = await browser.newPage({
      offline: true,
      viewport: { width: w, height: h },
      deviceScaleFactor: dpr,
    });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const draw = proto.drawImage,
        clear = proto.clearRect;
      const stats = (window.audit = { present: 0, clears: 0, partial: 0, fault: '', dropped: 0 });
      proto.clearRect = function (...args) {
        if (this.canvas.id === 'board') stats.clears++;
        return clear.apply(this, args);
      };
      proto.drawImage = function (...args) {
        const name = this.canvas.id;
        if (name === 'board') {
          stats.present++;
          if (
            args[0].id !== 'frame' ||
            this.globalCompositeOperation !== 'copy' ||
            args[0].width !== this.canvas.width ||
            args[0].height !== this.canvas.height
          )
            stats.partial++;
        }
        const result = draw.apply(this, args);
        // A single bad back buffer must never reach the visible surface.
        if (name === 'frame' && args[0].id === 'playfx' && stats.fault) {
          this.save();
          this.resetTransform();
          if (stats.fault === 'black') {
            this.fillStyle = '#000';
            this.fillRect(0, 0, this.canvas.width, this.canvas.height);
          } else clear.call(this, 0, 0, this.canvas.width, this.canvas.height);
          this.restore();
          stats.fault = '';
          stats.dropped++;
        }
        return result;
      };
    });
    await p.goto(gameURL);
    await p.locator('#boot').waitFor({ state: 'detached' });
    await p.evaluate(() => document.fonts.ready);
    const board = p.locator('#board');
    const r = await board.boundingBox();
    const shape = await p.evaluate(() => {
      const b = document.querySelector('#board');
      return [
        document.querySelectorAll('#playfield canvas').length,
        getComputedStyle(b).filter,
        b.getContext('2d').getContextAttributes().desynchronized,
      ];
    });
    assert.deepEqual(shape, [1, 'none', false]);
    const crop = {
      x: Math.ceil(r.x + r.width * 0.077),
      y: Math.ceil(r.y + r.height * 0.142),
      width: Math.floor(r.width * 0.846),
      height: Math.floor(r.height * 0.77),
    };
    const grab = async () => p.screenshot({ clip: crop, scale: 'css' });
    const assess = async (data, region) => {
      const raw = await sharp(data);
      let shot = raw;
      if (region) {
        const { width, height } = await raw.metadata();
        shot = raw.extract({
          left: Math.round((crop.x * width) / w),
          top: Math.round((crop.y * height) / h),
          width: Math.floor((crop.width * width) / w),
          height: Math.floor((crop.height * height) / h),
        });
      }
      const rgb = await shot.resize(84, 80, { fit: 'fill' }).removeAlpha().raw().toBuffer();
      let dark = 0,
        sum = 0;
      for (let i = 0; i < rgb.length; i += 3) {
        const max = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]);
        sum += max;
        if (max < 22) dark++;
      }
      return { dark: dark / (rgb.length / 3), light: sum / (rgb.length / 3) };
    };
    // The exact same screen should remain in place when the context is lost.
    const handle = await p.evaluateHandle(() => {
      const b = document.getElementById('board');
      b.dispatchEvent(new Event('contextlost'));
      return b;
    });
    await p.locator('#standby').evaluate(img => img.decode());
    const backup = await grab();
    await handle.evaluate(c => {
      c.width = c.width;
    });
    const lost = await grab();
    assert.ok((await assess(lost)).light > 63);
    assert.ok(lost.equals(backup), 'restoring an empty surface must not flash the play area');
    await handle.evaluate(c => c.dispatchEvent(new Event('contextrestored')));
    await p.locator('#standby').waitFor({ state: 'hidden' });
    // Pause on the two deliberately invalid frames at the next paint boundary.
    for (const fault of ['black', 'transparent']) {
      const held = await p.evaluate(
        fault =>
          new Promise(ok =>
            requestAnimationFrame(() => {
              const previous = window.audit.present;
              window.audit.fault = fault;
              requestAnimationFrame(() => ok([previous, window.audit.present, window.audit.fault]));
            }),
          ),
        fault,
      );
      assert.equal(held[2], '');
      assert.equal(held[0], held[1], 'invalid buffer committed');
    }
    // Record unmodified aiming and impact frames from the browser compositor.
    const client = await p.context().newCDPSession(p);
    const captures = [];
    client.on('Page.screencastFrame', ev => {
      captures.push(Buffer.from(ev.data, 'base64'));
      client.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
    });
    await client.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 76,
      maxWidth: 700,
      maxHeight: 650,
      everyNthFrame: 1,
    });
    for (let i = 0; i < 48; i++) {
      const x = i < 32 ? 400 + 325 * Math.sin(i * 0.55) : i % 2 ? 305 : 308;
      await p.mouse.move(r.x + (r.width * x) / 800, r.y + (r.height * 375) / 900);
    }
    await p.mouse.click(r.x + r.width / 2, r.y + (r.height * 375) / 900);
    await p.waitForFunction(() => Number(document.getElementById('combo').textContent) >= 6, null, {
      timeout: 8500,
    });
    await p.waitForTimeout(500);
    await client.send('Page.stopScreencast');
    const audit = await p.evaluate(() => window.audit);
    assert.ok(audit.present > 15 && audit.clears === 0 && audit.partial === 0 && audit.dropped === 2);
    assert.ok(captures.length > 8, 'need real display captures for this test');
    const views = [];
    for (let i = 0; i < captures.length; i += 6) {
      views.push(...(await Promise.all(captures.slice(i, i + 6).map(data => assess(data, true)))));
    }
    const darkest = Math.min(...views.map(o => o.light)),
      worst = Math.max(...views.map(o => o.dark));
    console.log(w, h, dpr, {
      ...audit,
      samples: captures.length,
      darkest: darkest.toFixed(1),
      black: worst.toFixed(4),
    });
    assert.ok(darkest > 63 && worst < 0.035, 'black or missing playfield');
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
