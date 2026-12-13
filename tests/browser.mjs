// Real-time, offline browser playthrough. No changes to the app clock, trajectory,
// RNG, scores or session. The player picks an aim by sampling reachable shots.
import { strict as assert } from 'node:assert';
import { Game } from '../src/game.js';
import { launch, newPage, shot } from './harness.mjs';
const b = await launch();
let page;
const readCheckpoint = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem('snowbell-night-v1-game')));
const readScore = async id => Number((await page.locator('#' + id).innerText()).replaceAll(',', ''));
const waitReady = () =>
  page.waitForFunction(
    () =>
      !document.querySelector('#board').classList.contains('inflight') ||
      !document.querySelector('#overlay').hidden,
    null,
    { timeout: 20000 },
  );
const waitFrame = () =>
  page.waitForFunction(
    () =>
      document.querySelector('#board').classList.contains('inflight') ||
      !document.querySelector('#overlay').hidden,
  );
const screen = async name => {
  await page.waitForTimeout(275);
  await shot(page, name);
};
async function findAim(saved, rect) {
  let best = -1,
    result;
  const candidates = [];
  for (let k = 0; k < 46; k++) {
    const x = Math.round(rect.x + rect.width * (0.058 + (0.884 * k) / 45));
    const y = Math.round(rect.y + rect.height * (0.21 + 0.12 * (k % 4)));
    candidates.push([x, y]);
  }
  for (const [x, y] of candidates) {
    const game = saved ? Game.restore(saved) : new Game(1);
    game.aimAt(((x - rect.x) * 800) / rect.width, ((y - rect.y) * 900) / rect.height);
    game.fire();
    while (game.phase === 'flight') game.tick();
    const quality = game.gain - game.elapsed * 30;
    if (quality > best) {
      best = quality;
      result = { x, y, expected: game.gain };
    }
  }
  return result;
}
async function fullRun() {
  page = await newPage(b, 1366, 768);
  await screen('open');
  await page.click('#soundBtn');
  assert.equal(await page.locator('#soundBtn').getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('m');
  await page.click('#helpBtn');
  await screen('help-page');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await waitFrame();
  await page.waitForTimeout(690);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(310);
  await page.keyboard.press('Escape');
  const pausedScore = await readScore('score');
  await screen('pause-page');
  await page.waitForTimeout(220);
  assert.equal(await readScore('score'), pausedScore, 'the score moved while paused');
  await page.click('[data-do="toggle-reduced"]');
  await page.click('[data-do="toggle-reduced"]');
  await page.click('[data-do="guide"]');
  await page.locator('.dialogClose').click();
  assert.equal(await page.locator('#dialog').getAttribute('data-mode'), 'pause');
  await page.click('#dialog .action');
  await waitReady();
  const snap = await readCheckpoint();
  assert.ok(snap?.turn === 1);
  await page.reload();
  await page.locator('#boot').waitFor({ state: 'detached' });
  assert.equal(await readScore('score'), snap.score);
  assert.equal(await readScore('stock'), snap.stock);
  console.log('Resumed correctly after shot 1', snap.phase, snap.score);
  let last = -1,
    first = true,
    won = false;
  for (let turn = 0; turn < 120; ++turn) {
    await waitReady();
    const modal = await page.locator('#overlay').isVisible();
    if (modal) {
      const mode = await page.locator('#dialog').getAttribute('data-mode');
      if (mode === 'lost') {
        await screen('lost-early');
        throw Error('Campaign lost during browser test');
      }
      if (mode === 'won') {
        console.log('All eight boards cleared');
        await screen('won');
        won = true;
        const saved = await readCheckpoint();
        assert.equal(saved.level, 7);
        assert.equal(saved.phase, 'won');
        await page.click('[data-do="endless"]');
      }
      await page.locator('.giftChoice').first().waitFor();
      const choiceList = await page.locator('.giftChoice').evaluateAll(ns => ns.map(n => n.dataset.do));
      assert.equal(new Set(choiceList).size, 3);
      const preferences = [
        'box',
        'moon',
        'cookie',
        'spare',
        'dash',
        'heart',
        'twin',
        'pine',
        'frost',
        'plush',
        'bell',
        'glow',
      ];
      const choice = preferences.map(k => 'pick-' + k).find(k => choiceList.includes(k));
      await page.waitForTimeout(240);
      if (first) {
        await screen('rewards');
        await page.reload();
        await page.locator('.giftChoice').first().waitFor();
        assert.deepEqual(
          await page.locator('.giftChoice').evaluateAll(ns => ns.map(n => n.dataset.do)),
          choiceList,
        );
        await page.waitForTimeout(300);
      }
      await page.click('[data-do="' + choice + '"]');
      await page.waitForTimeout(580);
      if (first) {
        first = false;
        await page.click('#inventory');
        await screen('owned');
        await page.keyboard.press('Escape');
      }
      continue;
    }
    const save = await readCheckpoint();
    assert.ok(save);
    assert.equal(await readScore('score'), save.score);
    if (save.level !== last) {
      last = save.level;
      console.log('Stage', last + 1, 'total', save.total, save.owned.join(','));
      await screen('board-' + (last + 1));
    }
    if (won && last === 8) {
      await page.keyboard.press('p');
      await page.click('[data-do="confirm"]');
      await page.locator('[data-do="restart"]').click();
      await page.waitForTimeout(230);
      assert.equal(await readScore('score'), 0);
      assert.equal(await readScore('stock'), 7);
      assert.equal(await readCheckpoint(), null);
      assert.ok((await readScore('bestValue')) > 0);
      break;
    }
    const rect = await page.locator('#board').boundingBox();
    const { x, y, expected } = await findAim(save, rect);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    await waitFrame();
    if (save.turn === 0) {
      await page.waitForTimeout(1200);
      await shot(page, 'chain-' + (last + 1));
    }
    await waitReady();
    const score = await readScore('score');
    console.log('Shot', save.turn + 1, 'gain', score - save.score, 'predicted', expected);
  }
  assert.ok(won, 'no victory result');
  assert.deepEqual(page.errors, []);
  await page.close();
}

async function touchTest() {
  page = await newPage(b, 390, 844, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await screen('phone-ready');
  const area = await page.locator('#board').boundingBox();
  await page.touchscreen.tap(area.x + 0.24 * area.width, area.y + 0.4 * area.height);
  await waitFrame();
  await page.waitForTimeout(525);
  await page.touchscreen.tap(area.x + 0.8 * area.width, area.y + 0.73 * area.height);
  await screen('phone-flying');
  assert.equal(await readScore('stock'), 6);
  await page.tap('#pauseBtn');
  await screen('phone-pause');
  await page.tap('[data-do=confirm]');
  await page.tap('[data-do=restart]');
  await page.waitForTimeout(180);
  assert.equal(await readScore('stock'), 7);
  await page.tap('#helpBtn');
  await screen('phone-guide');
  await page.tap('#dialog .action');
  assert.deepEqual(page.errors, []);
  await page.close();
}
try {
  if (process.argv[2] !== 'campaign') await touchTest();
  if (process.argv[2] !== 'touch') await fullRun();
  console.log('UI tests passed');
} finally {
  await b.close();
}
