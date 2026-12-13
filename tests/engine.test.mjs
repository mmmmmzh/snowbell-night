import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAX_ANGLE, DT, GIFT_KEYS } from '../src/game.js';
import { PEG, WIDTH, LEVELS, FLOOR, WALL, makeBoard, randomSequence, stageInfo } from '../src/levels.js';

function endShot(g) {
  let n = 0;
  while (g.phase === 'flight' || g.phase === 'settle') {
    g.tick();
    assert.ok(++n <= 1900, 'a shot must finish in fewer than 10.56 seconds');
  }
}
function cleared(g) {
  g.score = g.info.target;
  g.endTurn();
}

test('Eight distinct, nonoverlapping boards with all three power pieces', () => {
  const layouts = new Set();
  for (let i = 0; i < LEVELS.length; i++) {
    const pegs = makeBoard(i);
    layouts.add(JSON.stringify(pegs));
    assert.ok(pegs.length >= 60);
    for (const k of 'sml')
      assert.ok(
        pegs.some(p => p.kind === k),
        'missing ' + k,
      );
    for (const a of pegs) {
      assert.ok(a.x - a.r > WALL && a.x + a.r < WIDTH - WALL && a.y - a.r >= 152 && a.y + a.r < FLOOR - 39);
      assert.equal(a, pegs[a.id]);
      for (const b of pegs.slice(a.id + 1)) {
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        assert.ok(gap >= 7, 'stage ' + (i + 1) + ' peg ' + a.id + ' and ' + b.id + ' gap ' + gap);
      }
    }
  }
  assert.equal(layouts.size, 8);
});

test('Aim guide matches the first physics contact across 3,216 trajectories', () => {
  let n = 0;
  for (let stage = 0; stage < 8; stage++) {
    for (const plush of [false, true]) {
      let impact;
      const g = new Game(1, e => {
        if (e.type === 'hit' && !impact) impact = { x: g.balls[0].x, y: g.balls[0].y, peg: e.p.id };
      });
      if (plush) g.owned.push('plush');
      for (let i = -100; i <= 100; ++i) {
        impact = null;
        g.loadLevel(stage);
        g.angle = (MAX_ANGLE * i) / 100;
        if (i % 3 === 0) for (const p of g.pegs) if (p.id % 3 !== 0) p.lit = true;
        const guide = g.predict();
        g.fire();
        while (g.phase === 'flight' && !impact) g.tick();
        assert.deepEqual(impact, guide.impact, 'stage ' + (stage + 1) + ', ' + g.angle);
        n++;
      }
    }
  }
  assert.equal(n, 3216);
});

test('Clear shots through the pointer land on unobstructed target positions', () => {
  const g = new Game();
  for (const x of [110, 230, 350, 400, 435, 600, 704]) {
    for (const y of [277, 392, 603, 747]) {
      g.pegs = [{ x, y, kind: 'r', id: 0, r: 18, lit: false }];
      g.aimAt(x, y);
      assert.equal(g.predict().impact?.peg, 0);
    }
  }
});
test('A shot consumes one ball, uses one gust, and accepts no overlapping launch', () => {
  const g = new Game();
  assert.equal(g.wind(-1), false);
  assert.equal(g.fire(), true);
  assert.equal(g.fire(), false);
  assert.equal(g.snapshot(), null);
  assert.equal(g.stock, 6);
  assert.equal(g.wind(1), true);
  assert.ok(g.balls.every(b => b.vx > 0 && b.vy < 0));
  assert.equal(g.wind(-1), false);
  endShot(g);
  assert.equal(g.phase, 'ready');
  assert.equal(g.winds, 1);
  assert.equal(g.combo, 0);
  assert.equal(g.mult, 1);
});

test('A sleigh catch scores each ball and only refunds the first one', () => {
  for (const boosted of [false, true]) {
    const g = new Game();
    g.owned = boosted ? ['twin', 'dash'] : ['twin'];
    g.loadLevel(2);
    g.fire();
    assert.equal(g.balls.length, 2);
    for (const b of g.balls) Object.assign(b, { x: g.sledX, y: FLOOR - 1, vx: 0, vy: 500 });
    g.tick();
    assert.equal(g.phase, 'settle');
    assert.equal(g.stock, 7);
    assert.equal(g.catches, 2);
    assert.equal(g.score, boosted ? 360 : 160);
    endShot(g);
    g.fire();
    assert.equal(g.balls.length, 1);
  }
});

test('Bell ignores other magic objects, optional range extension only pays once', () => {
  for (const far of [false, true]) {
    const g = new Game();
    if (far) g.owned.push('bell');
    g.fire();
    g.pegs = [
      ['l', 0],
      ['g', 60],
      ['s', 40],
      ['m', 65],
      ['p', 100],
      ['l', 72],
    ].map(([kind, d], id) => ({ kind, x: 220 + d, y: 330, r: PEG[kind].r, lit: false, id }));
    g.hit(g.pegs[0], g.balls[0]);
    assert.equal(g.combo, far ? 3 : 2);
    assert.equal(g.score, far ? 145 : 80);
    assert.equal(g.balls.length, 1);
    const score = g.score;
    g.hit(g.pegs[0], g.balls[0]);
    assert.equal(g.score, score);
  }
});

test('Colored bonuses, stars, fourth-hit multiplier, cookies, mint and seventh-hit box stack', () => {
  const g = new Game();
  g.owned = ['glow', 'moon', 'cookie', 'pine', 'heart', 'frost', 'box'];
  g.loadLevel(0);
  g.fire();
  const hit = kind =>
    g.hit(
      g.pegs.find(p => p.kind === kind && !p.lit),
      g.balls[0],
    );
  assert.equal(g.mult, 1.25);
  assert.equal(g.winds, 2);
  hit('s');
  assert.equal(g.mult, 2.25);
  const base = g.score;
  hit('g');
  assert.equal(g.score - base, 180);
  hit('r');
  assert.equal(g.score - base - 180, 158);
  hit('b');
  assert.equal(g.mult, 2.5);
  assert.equal(g.score - base - 338, 138);
  const before = g.score;
  hit('r');
  assert.equal(g.score - before, 275);
  hit('m');
  assert.equal(g.balls.length, 2);
  hit('g');
  assert.equal(g.balls.length, 3);
  assert.ok(g.wind(1));
  assert.ok(!g.wind(-1));
  for (let i = 0; i < 48; i++) g.tick();
  assert.ok(g.wind(-1));
  endShot(g);
});

test('Failure, last-ball victory and board refresh have the correct priority', () => {
  const miss = new Game();
  miss.stock = 1;
  miss.fire();
  Object.assign(miss.balls[0], { x: 53, y: FLOOR - 1, vx: 0, vy: 500 });
  endShot(miss);
  assert.equal(miss.phase, 'lost');
  assert.equal(miss.fire(), false);
  assert.equal(miss.snapshot(), null);
  const win = new Game();
  win.stock = 0;
  cleared(win);
  assert.equal(win.phase, 'draft');
  assert.equal(win.bonus, 0);
  const fill = new Game();
  fill.pegs.slice(0, 66).forEach(p => (p.lit = true));
  fill.endTurn();
  assert.ok(fill.pegs.every(p => !p.lit));
  assert.equal(fill.refreshed, true);
});

test('Draft offers are unique, stable on reload, never double-count a bonus and allow endless play', () => {
  const g = new Game(145);
  let expected = 0;
  for (let stage = 0; stage < 24; stage++) {
    assert.equal(g.level, stage);
    assert.equal(g.turn, 0);
    assert.equal(g.stock, g.has('spare') ? 9 : 7);
    cleared(g);
    if (stage === 7) {
      assert.equal(g.phase, 'won');
      assert.ok(g.endless());
      assert.ok(!g.endless());
    }
    assert.equal(g.phase, 'draft');
    const res = Game.restore(g.snapshot());
    assert.deepEqual(res.cards, g.cards);
    assert.equal(g.cards.length, Math.min(3, Math.max(0, GIFT_KEYS.length - stage)));
    assert.equal(new Set(g.cards).size, g.cards.length);
    assert.ok(g.cards.every(k => !g.owned.includes(k)));
    expected += g.info.target + g.bonus;
    assert.ok(!g.choose('wrong'));
    const key = g.cards[0];
    assert.ok(g.choose(key));
    assert.ok(!g.choose(key));
    assert.equal(g.total, expected);
    assert.equal(g.owned.length, Math.min(stage + 1, GIFT_KEYS.length));
    if (stage >= 7) assert.ok(g.info.target > stageInfo(stage).target);
  }
});

test('Invalid saves are rejected and a stored shot boundary reproduces the next flight', () => {
  const g = new Game(712);
  g.fire();
  endShot(g);
  const snap = g.snapshot();
  for (const bad of [
    null,
    {},
    5,
    { ...snap, owned: ['n/a'] },
    { ...snap, stock: -1 },
    { ...snap, time: NaN },
    { ...snap, phase: 'flight' },
    { ...snap, v: 0 },
  ]) {
    assert.equal(Game.restore(bad), null);
  }
  const reloaded = Game.restore(JSON.parse(JSON.stringify(snap)));
  assert.deepEqual(g.snapshot(), reloaded.snapshot());
  for (const item of [g, reloaded]) {
    item.aimAt(616, 310);
    item.fire();
    for (let i = 0; i < 90; i++) item.tick();
    item.wind(1);
    endShot(item);
  }
  assert.deepEqual(g.snapshot(), reloaded.snapshot());
  assert.equal(g.score, reloaded.score);
});

test('Stress runs with random gifts always settle with finite positions, legal stock and scores', () => {
  const rng = randomSequence(8670);
  for (let i = 0; i < 300; i++) {
    const g = new Game(i);
    g.owned = GIFT_KEYS.filter(() => rng() < 0.56);
    g.loadLevel(Math.floor(rng() * 19));
    g.aimAt(-5 + rng() * 810, rng() * 875);
    g.time = rng() * 5;
    g.fire();
    const gust = 1 + rng() * 3;
    let ticks = 0;
    while (g.phase === 'flight') {
      if (g.elapsed >= gust && g.winds > 0) g.wind(rng() < 0.5 ? -1 : 1);
      g.tick(DT);
      for (const b of g.balls) {
        assert.ok(Number.isFinite(b.x + b.y + b.vx + b.vy));
        assert.ok(b.x >= 0 && b.x <= 800);
      }
      assert.ok(++ticks < 1700);
    }
    endShot(g);
    assert.ok(g.stock >= 0 && g.stock <= g.levelBalls);
    assert.ok(Number.isSafeInteger(g.score) && g.score >= 0);
    assert.ok(g.last.combo <= g.pegs.length);
  }
});
