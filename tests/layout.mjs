import { launch, newPage, shot } from './harness.mjs';
import { Game } from '../src/game.js';
import assert from 'node:assert/strict';
const b = await launch();
try {
  const page = await newPage(b, 390, 844, { hasTouch: true, isMobile: true });
  // Use an isolated late-stage fixture for narrow layout checks.
  const g = new Game(1945);
  g.owned = ['pine', 'twin', 'dash', 'spare', 'glow', 'cookie', 'bell'];
  g.loadLevel(7);
  g.score = 21950;
  g.shots = 39;
  g.total = 146321;
  const sizes = [
    [390, 844],
    [360, 650],
    [375, 590],
    [768, 1024],
    [810, 810],
    [1024, 785],
    [1024, 768],
    [1280, 800],
    [1200, 1000],
    [844, 390],
    [320, 570],
    [1366, 768],
    [932, 430],
    [1920, 840],
  ];
  await page.evaluate(s => localStorage.setItem('snowbell-night-v1-game', JSON.stringify(s)), g.snapshot());
  await page.reload();
  await page.locator('#boot').waitFor({ state: 'detached' });
  await page.waitForTimeout(1600);
  function boxes() {
    const ids = [
      'title',
      'board',
      'stockRow',
      'score',
      'targetLine',
      'levelHead',
      'nav',
      'helper',
      'goal',
      'inventory',
      'smallCombo',
      'bubble',
      'buddy',
      'pearls',
      'magic',
      'mobGifts',
      'comboPanel',
      'pauseBtn',
      'best',
    ];
    const areas = {};
    const trouble = [];
    for (const k of ids) {
      const r = document.getElementById(k).getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (
        r.x < -1 ||
        r.y < -1 ||
        r.right > document.documentElement.clientWidth + 1 ||
        r.bottom > document.documentElement.clientHeight + 1
      )
        trouble.push('offscreen ' + k);
      areas[k] = r;
    }
    for (const [a, b] of [
      ['board', 'nav'],
      ['board', 'title'],
      ['board', 'stockRow'],
      ['board', 'buddy'],
      ['board', 'bubble'],
      ['score', 'goal'],
      ['goal', 'smallCombo'],
      ['levelHead', 'targetLine'],
      ['targetLine', 'stockRow'],
      ['levelHead', 'score'],
      ['nav', 'mobGifts'],
      ['mobGifts', 'bubble'],
      ['nav', 'magic'],
      ['magic', 'inventory'],
      ['inventory', 'bubble'],
      ['nav', 'comboPanel'],
      ['comboPanel', 'bubble'],
    ]) {
      const r = areas[a],
        s = areas[b];
      if (r && s && r.x < s.right - 1 && s.x < r.right - 1 && r.y < s.bottom - 1 && s.y < r.bottom - 1)
        trouble.push(a + ' overlaps ' + b);
    }
    return { mode: document.body.dataset.layout, trouble };
  }
  const errors = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(90);
    const res = await page.evaluate(boxes);
    if (res.trouble.length) errors.push([width, height, res.mode, res.trouble]);
    if (![1920, 1366].includes(width)) await shot(page, 'layout-' + width + 'x' + height);
  }
  console.log('Viewport issues', errors);
  assert.deepEqual(errors, []);
  assert.deepEqual(page.errors, []);
} finally {
  await b.close();
}
