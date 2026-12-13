import { PEG, START, WALL, ROOF, FLOOR, LEVELS, makeBoard, stageInfo, randomSequence } from './levels.js';

export const DT = 1 / 180;
export const MAX_ANGLE = 1.54;
export const FIRST_AIM = -0.81;
const GRAVITY = 1160,
  SPEED = 744,
  MAX_SPEED = 1080;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const GIFTS = {
  twin: { icon: 'mint', name: '双倍薄荷', desc: '每关第一发同时射出两颗雪球。' },
  glow: { icon: 'star', name: '星光许愿', desc: '金星的倍率加成从 0.5 提高到 1。' },
  bell: { icon: 'bell', name: '钟声回荡', desc: '金铃能点亮更远的彩球。' },
  plush: { icon: 'mitten', name: '暖绒手套', desc: '雪球半径增大 35%，更容易碰到彩球。' },
  spare: { icon: 'stocking', name: '惊喜长袜', desc: '每关多带 2 颗雪球。' },
  pine: { icon: 'tree', name: '常青祝福', desc: '每个绿色彩球额外加 45 分。' },
  heart: { icon: 'red', name: '红莓糖霜', desc: '每个红色彩球得分翻倍。' },
  frost: { icon: 'blue', name: '冰晶风铃', desc: '每次出手可以再吹一次风，蓝球多加 20 分。' },
  dash: { icon: 'sled', name: '雪橇加长', desc: '雪橇接球范围增加 55%，接住时多得 100 分。' },
  cookie: { icon: 'cookie', name: '姜饼派对', desc: '每 5 次连击，额外获得 100 分。' },
  moon: { icon: 'purple', name: '月光魔法', desc: '每球起始倍率增加 0.25。' },
  box: { icon: 'gift', name: '神秘礼盒', desc: '每次发射达到 7 连击时，多分裂一颗雪球。' },
};
export const GIFT_KEYS = Object.keys(GIFTS);

function draftCards(seed, level, owned) {
  const rng = randomSequence(seed + level * 9973);
  const pool = GIFT_KEYS.filter(k => !owned.includes(k));
  const cards = [];
  while (pool.length && cards.length < 3) {
    cards.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return cards;
}

function spawn(x, y, vx, vy, r) {
  return { x, y, vx, vy, r, trail: [], done: false };
}

function stepBall(b, dt, pegs, elapsed) {
  b.vy += GRAVITY * dt;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) {
    b.vx *= MAX_SPEED / speed;
    b.vy *= MAX_SPEED / speed;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const side = WALL + b.r;
  if (b.x < side) {
    b.x = side;
    b.vx = Math.abs(b.vx) * 0.93;
  }
  if (b.x > 800 - side) {
    b.x = 800 - side;
    b.vx = -Math.abs(b.vx) * 0.93;
  }
  if (b.y < ROOF + b.r) {
    b.y = ROOF + b.r;
    b.vy = Math.abs(b.vy) * 0.82;
  }
  // After long chains, let the snowball melt through the remaining ornaments.
  const melting = elapsed > 4.65;
  for (const p of pegs) {
    if (p.lit) continue;
    const dx = b.x - p.x,
      dy = b.y - p.y,
      sum = p.r + b.r;
    if (Math.abs(dx) > sum || Math.abs(dy) > sum) continue;
    const d2 = dx * dx + dy * dy;
    if (d2 > sum * sum) continue;
    if (!melting) {
      const d = Math.sqrt(d2) || 1;
      const nx = dx / d,
        ny = dy / d;
      b.x = p.x + nx * (sum + 0.1);
      b.y = p.y + ny * (sum + 0.1);
      const dot = Math.min(0, b.vx * nx + b.vy * ny);
      const restitution = elapsed < 2.5 ? 0.7 : 0.45;
      b.vx = (b.vx - (1 + restitution) * dot * nx) * 0.995;
      b.vy = (b.vy - (1 + restitution) * dot * ny) * 0.995;
      // Break the dead vertical line of an exactly centered strike.
      if (Math.abs(b.vx) < 38) b.vx = (p.id % 2 ? 1 : -1) * 92;
      if (Math.hypot(b.vx, b.vy) < 170 && elapsed < 2.5) {
        b.vx += (b.vx > 0 ? 1 : -1) * 100;
        b.vy -= 78;
      }
    }
    return p;
  }
  return null;
}

export class Game {
  constructor(seed = Date.now(), send = () => {}) {
    this.send = send;
    this.seed = seed >>> 0;
    this.owned = [];
    this.total = 0;
    this.highCombo = 0;
    this.shots = 0;
    this.catches = 0;
    this.level = 0;
    this.cards = [];
    this.loadLevel(0);
  }

  has(key) {
    return this.owned.includes(key);
  }
  get maxWinds() {
    return this.has('frost') ? 2 : 1;
  }
  get radius() {
    return this.has('plush') ? 18.9 : 14;
  }
  get sledWidth() {
    return this.has('dash') ? 277 : 179;
  }
  get sledX() {
    const range = 400 - WALL - this.sledWidth / 2 - 7;
    return 400 + range * Math.sin(this.time * (0.85 + 0.033 * Math.min(this.level, 9)));
  }
  get startMultiplier() {
    return this.has('moon') ? 1.25 : 1;
  }
  get scoreTotal() {
    return this.total + this.score;
  }
  get bonus() {
    return this.stock * 100;
  }
  get levelBalls() {
    return this.info.balls + (this.has('spare') ? 2 : 0);
  }
  get isLast() {
    return this.level === LEVELS.length - 1;
  }
  get firstTwin() {
    return this.has('twin') && this.turn === 0;
  }
  emit(type, props = {}) {
    this.send({ type, ...props });
  }

  loadLevel(index) {
    this.level = index;
    this.info = stageInfo(index);
    this.pegs = makeBoard(index, this.seed);
    this.angle = FIRST_AIM;
    this.time = 0;
    this.stock = this.levelBalls;
    this.turn = 0;
    this.score = 0;
    this.peak = 0;
    this.balls = [];
    this.phase = 'ready';
    this.cards = [];
    this.last = null;
    this.resetShot();
  }
  resetShot() {
    this.combo = 0;
    this.gain = 0;
    this.mult = this.startMultiplier;
    this.winds = this.maxWinds;
    this.elapsed = 0;
    this.spawned = 0;
    this.caught = false;
    this.refreshed = false;
    this.cooldown = 0;
    this.surpassed = false;
  }

  // Aiming and flying share the same integrator and collision geometry.
  aimAt(x, y) {
    if (this.phase !== 'ready') return;
    // Solve for the shallow ballistic arc through the pointer. The half-step
    // correction matches semi-implicit Euler used by stepBall, even at the rails.
    const dx = Math.abs(x - START.x),
      dy = Math.max(y - START.y, 30);
    if (dx < 0.01) {
      this.angle = 0;
      return;
    }
    const drop = (GRAVITY * dx * dx) / (2 * SPEED * SPEED);
    const slope = v => (2 * (v - drop)) / (dx + Math.sqrt(Math.max(0, dx * dx + 4 * drop * (v - drop))));
    const corrected = dy - (GRAVITY * DT * 0.5 * dx * Math.hypot(1, slope(dy))) / SPEED;
    this.angle = Math.sign(x - START.x) * Math.min(MAX_ANGLE, Math.atan2(1, slope(corrected)));
  }

  starter(offset = 0) {
    const a = clamp(this.angle + offset, -MAX_ANGLE, MAX_ANGLE);
    return spawn(START.x, START.y, Math.sin(a) * SPEED, Math.cos(a) * SPEED, this.radius);
  }

  predict(offset = 0) {
    const b = this.starter(offset),
      dots = [],
      after = [];
    let distance = 0,
      prevX = b.x,
      prevY = b.y,
      impact = null;
    let total = 0;
    for (let n = 0; n < 300; n++) {
      const hit = stepBall(b, DT, this.pegs, n * DT);
      const ds = Math.hypot(b.x - prevX, b.y - prevY);
      distance += ds;
      total += ds;
      prevX = b.x;
      prevY = b.y;
      if (hit) {
        impact = { x: b.x, y: b.y, peg: hit.id };
        // Show a short dashed outgoing tangent, ending before the next peg.
        const rest = this.pegs.filter(p => p !== hit);
        for (let i = 0; i < 24; i++) {
          if (stepBall(b, DT, rest, (n + i) * DT) || b.y > FLOOR) break;
          if (i % 5 === 4) after.push({ x: b.x, y: b.y });
        }
        break;
      }
      if (b.y >= FLOOR || total > 1600) break;
      if (distance > 17) {
        distance -= 17;
        dots.push({ x: b.x, y: b.y });
      }
    }
    return { dots, impact, after };
  }

  fire() {
    if (this.phase !== 'ready' || this.stock < 1) return false;
    this.resetShot();
    this.balls = [this.starter()];
    if (this.firstTwin) this.balls.push(this.starter(this.angle > 0 ? -0.32 : 0.32));
    this.turn++;
    this.shots++;
    this.stock--;
    this.phase = 'flight';
    this.spawned = this.balls.length;
    this.emit('launch');
    return true;
  }

  wind(dir) {
    if (this.phase !== 'flight' || this.winds < 1 || this.cooldown > 0 || !dir) return false;
    this.winds--;
    this.cooldown = 0.25;
    const side = Math.sign(dir);
    for (const b of this.balls) {
      b.vx = side * clamp(side * 0.52 * b.vx + 488, 152, 770);
      b.vy = Math.min(b.vy * 0.46 - 245, -138);
    }
    this.emit('wind', { dir: side });
    return true;
  }

  // Score the primary hit and the bell’s neighbors, exactly once per ornament.
  hit(first, ball) {
    const queue = [first];
    const bellRange = this.has('bell') ? 125 : 82;
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (p.lit) continue;
      p.lit = true;
      this.combo++;
      this.peak = Math.max(this.peak, this.combo);
      this.highCombo = Math.max(this.highCombo, this.combo);
      let points = PEG[p.kind].points;
      if (this.combo % 4 === 0) this.mult += 0.25;
      if (p.kind === 's') this.mult += this.has('glow') ? 1 : 0.5;
      if (p.kind === 'g' && this.has('pine')) points += 45;
      if (p.kind === 'r' && this.has('heart')) points *= 2;
      if (p.kind === 'b' && this.has('frost')) points += 20;
      const cookie = this.combo % 5 === 0 && this.has('cookie');
      const value = Math.round(points * this.mult) + (cookie ? 100 : 0);
      this.add(value);
      this.emit('hit', { p, value, combo: this.combo, mult: this.mult, secondary: i > 0, cookie });
      if (p.kind === 'l') {
        this.emit('bell', { x: p.x, y: p.y, range: bellRange });
        for (const other of this.pegs) {
          if (
            !other.lit &&
            !['m', 'l', 's'].includes(other.kind) &&
            (other.x - p.x) ** 2 + (other.y - p.y) ** 2 <= bellRange ** 2
          )
            queue.push(other);
        }
      }
      const extra = this.combo === 7 && this.has('box');
      if (extra) this.split(ball.x, ball.y, ball);
      if (p.kind === 'm') this.split(p.x, p.y, ball);
    }
  }

  add(value) {
    this.score += value;
    this.gain += value;
    if (!this.surpassed && this.score >= this.info.target) {
      this.surpassed = true;
      this.emit('target');
    }
  }

  split(x, y, b) {
    if (this.spawned >= 10 || this.elapsed > 7.65) return;
    this.spawned++;
    const sign = b.vx > 0 ? -1 : 1;
    this.balls.push(spawn(x, y, sign * (345 + Math.abs(b.vx) * 0.23), -215, this.radius));
    this.emit('split', { x, y });
  }

  tick(dt = DT) {
    if (this.phase === 'ready') {
      this.time += dt;
      return;
    }
    if (this.phase === 'settle') {
      this.time += dt;
      this.wait -= dt;
      if (this.wait <= 0) this.endTurn();
      return;
    }
    if (this.phase !== 'flight') return;
    this.time += dt;
    this.elapsed += dt;
    this.cooldown -= dt;
    const count = this.balls.length;
    for (let i = 0; i < count; i++) {
      const b = this.balls[i];
      const peg = stepBall(b, dt, this.pegs, this.elapsed);
      if (peg) this.hit(peg, b);
      if (b.y >= FLOOR || this.elapsed >= 9.25) {
        b.done = true;
        if (Math.abs(b.x - this.sledX) <= this.sledWidth * 0.47 && b.y >= FLOOR) {
          const refund = !this.caught;
          this.caught = true;
          if (refund) this.stock++;
          this.catches++;
          const points = this.has('dash') ? 180 : 80;
          this.add(points);
          this.emit('catch', { x: b.x, y: FLOOR, refund, points });
        } else {
          this.emit('miss', { x: b.x, y: FLOOR });
        }
      }
    }
    this.balls = this.balls.filter(b => !b.done);
    if (this.balls.length === 0) {
      this.phase = 'settle';
      this.wait = this.score >= this.info.target ? 0.87 : 0.43;
      this.last = { combo: this.combo, score: this.gain, caught: this.caught };
      this.emit('land', { ...this.last });
    }
  }

  endTurn() {
    if (this.score >= this.info.target) {
      this.cards = draftCards(this.seed, this.level, this.owned);
      this.phase = this.isLast ? 'won' : 'draft';
    } else if (this.stock === 0) {
      this.phase = 'lost';
    } else {
      const dormant = this.pegs.reduce((n, p) => n + (p.lit ? 1 : 0), 0);
      this.resetShot();
      if (dormant >= this.pegs.length * 0.75) {
        this.refreshed = true;
        for (const p of this.pegs) p.lit = false;
        this.emit('refill');
      }
      this.phase = 'ready';
    }
    this.emit('turn', { phase: this.phase });
  }

  choose(key) {
    if (this.phase !== 'draft' || (this.cards.length ? !this.cards.includes(key) : key != null))
      return false;
    if (key) this.owned.push(key);
    this.total += this.score + this.bonus;
    this.loadLevel(this.level + 1);
    this.emit('level', { key });
    return true;
  }

  endless() {
    if (this.phase !== 'won') return false;
    this.phase = 'draft';
    this.emit('turn', { phase: 'draft' });
    return true;
  }

  // Checkpoints only exist at stable boundaries, never halfway through a shot.
  snapshot() {
    if (!['ready', 'draft', 'won'].includes(this.phase)) return null;
    return {
      v: 1,
      seed: this.seed,
      level: this.level,
      owned: [...this.owned],
      total: this.total,
      score: this.score,
      phase: this.phase,
      turn: this.turn,
      stock: this.stock,
      peak: this.peak,
      highCombo: this.highCombo,
      shots: this.shots,
      catches: this.catches,
      angle: this.angle,
      time: this.time,
      lit: this.pegs.filter(p => p.lit).map(p => p.id),
    };
  }

  static restore(snap, send) {
    if (!snap || snap.v !== 1 || !['ready', 'draft', 'won'].includes(snap.phase)) return null;
    if (
      !['level', 'seed', 'score', 'total', 'stock', 'turn', 'peak', 'highCombo', 'shots', 'catches'].every(
        k => Number.isSafeInteger(snap[k]) && snap[k] >= 0,
      )
    )
      return null;
    if (
      !Array.isArray(snap.owned) ||
      new Set(snap.owned).size !== snap.owned.length ||
      !snap.owned.every(k => GIFT_KEYS.includes(k)) ||
      !Array.isArray(snap.lit) ||
      !Number.isFinite(snap.angle) ||
      !Number.isFinite(snap.time)
    )
      return null;
    const game = new Game(snap.seed, send);
    game.owned = [...snap.owned];
    game.loadLevel(snap.level);
    if (
      snap.stock > game.levelBalls ||
      (snap.phase === 'ready' && (snap.stock === 0 || snap.score >= game.info.target)) ||
      (snap.phase !== 'ready' && snap.score < game.info.target)
    )
      return null;
    for (const k of [
      'total',
      'score',
      'phase',
      'turn',
      'stock',
      'peak',
      'highCombo',
      'shots',
      'catches',
      'time',
    ])
      game[k] = snap[k];
    game.angle = clamp(snap.angle, -MAX_ANGLE, MAX_ANGLE);
    for (const p of game.pegs) p.lit = snap.lit.includes(p.id);
    if (snap.phase !== 'ready') game.cards = draftCards(snap.seed, snap.level, game.owned);
    return game;
  }
}
