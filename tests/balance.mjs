// Seeded playthroughs for tuning. Adjust budgets in src/levels.js, not here.
import { Game, MAX_ANGLE, GIFT_KEYS } from '../src/game.js';
import { randomSequence, LEVELS } from '../src/levels.js';
const trials = +(process.argv[2] || 100);
const rng = randomSequence(120921);
const mode = process.argv[3] || 'all';
const stats = arr => {
  const sorted = arr.toSorted((a, b) => a - b);
  return [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]
    .map(p => Math.round(sorted[Math.floor((sorted.length - 1) * p)] * 10) / 10)
    .join(' / ');
};
function play(g, wind = false) {
  g.angle = (rng() - 0.5) * MAX_ANGLE * 2;
  g.time += rng() * 2;
  g.fire();
  let ticks = 0,
    nudge = 0.3 + rng() * 2.4;
  while (g.phase === 'flight') {
    if (wind && g.elapsed >= nudge && g.winds) {
      const b = g.balls[0];
      const target = b.y > 600 ? g.sledX : 400;
      g.wind(Math.sign(target - b.x));
      nudge += 0.8 + rng();
    }
    g.tick();
    ticks++;
  }
  const res = { score: g.gain, combo: g.combo, seconds: g.elapsed };
  while (g.phase === 'settle') g.tick();
  return res;
}
for (const key of ['single', 'budget', 'campaign']) {
  if (mode !== key && mode !== 'all') continue;
  console.log(key, 'min / p10 / p25 / p50 / p75 / p90 / max');
  if (key === 'campaign') {
    let results = LEVELS.map(() => ({ started: 0, passed: 0, turn: [], total: [], dur: [] }));
    for (let i = 0; i < trials; i++) {
      const g = new Game(Math.round(rng() * 1e9));
      for (const stat of results) {
        stat.started++;
        let dur = 0;
        while (g.phase === 'ready' && g.turn < 60) dur += play(g, rng() < 0.5).seconds;
        stat.total.push(g.score);
        stat.turn.push(g.turn);
        stat.dur.push(dur);
        if (g.phase === 'lost') break;
        stat.passed++;
        if (g.phase === 'draft') g.choose(g.cards[0]);
      }
    }
    for (const [i, s] of results.entries())
      console.log(i + 1, s.passed + '/' + s.started, 'turn', stats(s.turn), 'time', stats(s.dur));
    continue;
  }
  for (let i = 0; i < LEVELS.length; i++) {
    const scores = [],
      seconds = [],
      combos = [];
    for (let j = 0; j < trials; j++) {
      const g = new Game(1);
      if (key === 'budget') {
        const pool = GIFT_KEYS.slice();
        while (g.owned.length < i) g.owned.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      }
      g.loadLevel(i);
      g.info = { ...g.info, target: 1e9 };
      let dur = 0,
        combo = 0;
      do {
        const res = play(g, key === 'budget' && rng() < 0.5);
        dur += res.seconds;
        combo += res.combo;
      } while (key === 'budget' && g.phase === 'ready' && g.turn < 60);
      scores.push(g.score);
      seconds.push(dur);
      combos.push(combo);
    }
    console.log(i + 1, stats(scores), 'sec', stats(seconds), 'hits', stats(combos));
  }
}
