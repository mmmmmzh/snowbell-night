import { PEG, START, WIDTH, HEIGHT, randomSequence } from './levels.js';
import { glow, twinkle, cover, gradient, disc, lights, drawTable, makeSnowball } from './art.js';
import { clamp } from './game.js';

const $ = id => document.getElementById(id);
const tau = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const choose = arr => arr[Math.floor(Math.random() * arr.length)];
const special = k => 'msl'.includes(k);
const sparkColors = ['#ffe880', '#fffdee', '#fff6ba', '#f04d51', '#56ecb0', '#78ebfc'];
const guidePos = g => (g.angle > 0 ? -0.32 : 0.32);
function sizeCanvas(canvas, w, h, scale) {
  // Either assignment clears the canvas, even when the value did not change.
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  // One synchronized, readback-friendly 2D path. Do not hand an
  // independently flipping, accelerated texture to the compositor per layer.
  const c = canvas.getContext('2d', { alpha: true, desynchronized: false, willReadFrequently: true });
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  c.imageSmoothingQuality = 'high';
  c.lineJoin = c.lineCap = 'round';
  return c;
}

export class View {
  constructor(assets) {
    this.art = { ...assets, snow: makeSnowball() };
    this.t = 0;
    this.reduced = false;
    this.reset();
    const rng = randomSequence(12242026);
    this.snow = Array.from({ length: 180 }, () => ({
      x: rng(),
      y: rng(),
      r: 1 + rng() ** 3 * 3,
      a: rng() * tau,
      speed: 19 + rng() * 52,
    }));
  }
  reset() {
    this.particles = [];
    this.labels = [];
    this.rings = [];
    this.sledBounce = 0;
    this.recoil = 0;
    this.lastTrail = 0;
    this.lastWeather = -1;
    this.hits = [];
    this.changed = [];
    this.focus = new Map();
    this.aimLock = [];
    this.windGust = null;
    this.cachedAim = null;
  }
  resize(g) {
    const card = $('board').getBoundingClientRect();
    const factor = clamp((card.width / WIDTH) * window.devicePixelRatio, 1, 2);
    this.fixed = sizeCanvas($('table'), WIDTH, HEIGHT, factor);
    this.baubles = sizeCanvas($('baubles'), WIDTH, HEIGHT, factor);
    this.c = sizeCanvas($('playfx'), WIDTH, HEIGHT, factor);
    this.frame = sizeCanvas($('frame'), WIDTH, HEIGHT, factor);
    this.frame.resetTransform();
    // Only this canvas is visible. Resize the front buffer at commit time,
    // after the back buffer contains a complete image of the new size.
    this.output = $('board').getContext('2d', {
      alpha: true,
      desynchronized: false,
      willReadFrequently: true,
    });
    this.standby = $('standby');
    this.sw = document.documentElement.clientWidth;
    this.sh = document.documentElement.clientHeight;
    this.sky = sizeCanvas($('weather'), this.sw, this.sh, Math.min(devicePixelRatio, 1.55));
    const strand = sizeCanvas(
      $('festoon'),
      this.sw,
      Math.min(140, this.sh * 0.24),
      Math.min(devicePixelRatio, 2),
    );
    strand.clearRect(0, 0, this.sw, Math.min(140, this.sh * 0.24));
    this.lastWeather = -1;
    if (document.body.dataset.layout === 'wide') {
      const u = card.height / 900;
      lights(strand, -8, -17 * u, card.left + 100 * u, -13 * u, 40 * u, 14, 1.16 * u, true);
      lights(strand, card.right - 90 * u, -25 * u, this.sw + 15, -28 * u, 55 * u, 14, 1.16 * u, true);
    }
    this.redrawTable(g);
  }
  redrawTable(g) {
    drawTable(this.fixed, this.art, g.info);
    this.drawPegs(g);
    this.cachedAim = null;
  }
  // Aiming never touches this canvas. A bell can consume several baubles in
  // one physics step. Repaint their union once, including overlapping halos.
  drawPegs(g, partial = false) {
    const c = this.baubles;
    c.save();
    const transform = c.getTransform();
    c.resetTransform();
    if (partial) {
      c.beginPath();
      for (const p of this.changed) {
        c.rect(
          Math.floor((p.x - 50) * transform.a),
          Math.floor((p.y - 50) * transform.d),
          Math.ceil(100 * transform.a) + 1,
          Math.ceil(100 * transform.d) + 1,
        );
      }
      c.clip();
    }
    // Cache the table and baubles as one opaque play area. Copy in
    // physical pixels to avoid half-pixel seams on fractional scaling.
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.drawImage(this.fixed.canvas, 0, 0);
    c.setTransform(transform);
    for (const p of g.pegs) {
      if (p.lit) continue;
      if (partial && !this.changed.some(q => Math.abs(p.x - q.x) < 98 && Math.abs(p.y - q.y) < 98))
        continue;
      this.peg(c, p);
    }
    c.restore();
    this.changed.length = 0;
  }
  sparks(x, y, n, speed, color, type = 'spark') {
    if (this.reduced) n = Math.ceil(n * 0.22);
    for (let i = 0; i < n && this.particles.length < 385; i++) {
      const a = rnd(0, tau),
        s = speed * rnd(0.28, 1.2);
      const life = rnd(0.23, 0.59);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
        color: Math.random() < 0.4 ? '#ffffe4' : color,
        sz: rnd(1.9, 5.5),
        a,
        spin: rnd(-5, 5),
        type,
      });
    }
  }
  label(text, x, y, color = '#fff7bf', size = 24, life = 0.77, dx = 0) {
    this.labels.push({ text, x: clamp(x, 76, 724), y, dx, color, size, life, max: life });
    if (this.labels.length > 14) this.labels.shift();
  }
  ring(x, y, r, color, life = 0.39) {
    this.rings.push({ x, y, r, color, life, max: life });
  }
  celebrate(x, y) {
    for (let i = 0; i < (this.reduced ? 14 : 85); i++) {
      const a = rnd(-Math.PI + 0.05, -0.06);
      const v = rnd(250, 680),
        life = rnd(0.75, 1.65);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        color: choose(sparkColors),
        type: 'paper',
        sz: rnd(3, 7),
        a,
        spin: rnd(-13, 13),
      });
    }
  }
  onEvent(e, g) {
    switch (e.type) {
      case 'level':
        this.reset();
        this.redrawTable(g);
        break;
      case 'launch':
        this.recoil = 1;
        this.cachedAim = null;
        this.aimLock = [];
        this.focus.clear();
        this.sparks(START.x, START.y, 11, 149, '#7beaff');
        break;
      case 'wind': {
        this.windGust = { dir: e.dir, t: 0, y: clamp(g.balls[0]?.y || 350, 140, 750) };
        for (const b of g.balls) this.sparks(b.x, b.y, 17, 118, '#6ddaff');
        break;
      }
      case 'hit': {
        const { x, y, kind } = e.p,
          col = PEG[kind].color;
        const power = special(kind);
        this.changed.push(e.p);
        this.hits.push({ p: e.p, age: 0 });
        this.sparks(x, y, power ? 15 : e.secondary ? 4 : 8, power ? 201 : 139, col);
        if (!this.reduced) this.ring(x, y, power ? 58 : 33, col, power ? 0.45 : 0.28);
        if (kind === 's') {
          this.label('×' + e.mult, x, y - 8, '#ffef62', 37, 0.89);
        } else if (!e.secondary) {
          this.label(
            '+' + e.value,
            x,
            y - 10,
            e.cookie ? '#ffc44d' : '#fff9cd',
            e.cookie ? 30 : 23,
            0.68,
            (x > 400 ? 1 : -1) * 18,
          );
        }
        break;
      }
      case 'bell':
        if (!this.reduced) this.ring(e.x, e.y, e.range + 6, '#ffd645', 0.48);
        break;
      case 'target':
        this.celebrate(188, 740);
        this.celebrate(612, 740);
        break;
      case 'split':
        this.sparks(e.x, e.y, 18, 170, '#ff838b', 'paper');
        break;
      case 'catch':
        this.sledBounce = 1;
        this.sparks(e.x, e.y - 5, 20, 170, '#ffcd44');
        this.label(e.refund ? '雪球 +1' : '+' + e.points, e.x, 794, '#ffe56c', 30, 0.88);
        break;
      case 'miss':
        this.sparks(e.x, 840, 8, 82, '#d8f8ff');
        break;
      case 'refill':
        this.drawPegs(g);
        this.label('彩球补满！', 400, 486, '#fff5b1', 37, 0.98);
        break;
      case 'turn':
        this.cachedAim = null;
        break;
    }
  }
  preserveFrame() {
    // Canvas 2D may discard its backing store during a driver/display
    // change. Keep a plain image of the last good frame until restoration.
    const ctx = this.output.isContextLost?.() ? this.frame : this.output;
    if (ctx.isContextLost?.() || !this.standby.hidden) return;
    const url = ctx.canvas.toDataURL('image/png');
    if (url === 'data:,') return;
    this.standby.src = url;
    this.standby.hidden = false;
    this.output.canvas.style.opacity = '0';
  }
  present() {
    const buffer = this.frame,
      dest = this.output;
    const { width, height } = buffer.canvas;
    buffer.globalCompositeOperation = 'copy';
    buffer.drawImage(this.baubles.canvas, 0, 0);
    buffer.globalCompositeOperation = 'source-over';
    buffer.drawImage(this.c.canvas, 0, 0);
    // Inside the board the entire backplate is opaque blue, even after
    // every ornament has been hit. Never publish a cleared/black buffer.
    const [r, g, b, a] = buffer.getImageData(width >> 1, height >> 1, 1, 1).data;
    if (a < 250 || r + g + b < 32 || dest.isContextLost?.()) {
      this.rebuild = true;
      return;
    }
    if (dest.canvas.width !== width) dest.canvas.width = width;
    if (dest.canvas.height !== height) dest.canvas.height = height;
    // One full-size replacement. There is no clear on the visible canvas.
    dest.globalCompositeOperation = 'copy';
    dest.drawImage(buffer.canvas, 0, 0);
    if (!this.standby.hidden) {
      this.standby.hidden = true;
      this.standby.removeAttribute('src');
      dest.canvas.style.removeProperty('opacity');
    }
  }
  render(g, delta) {
    if (this.rebuild) {
      this.rebuild = false;
      this.redrawTable(g);
    }
    this.t += delta;
    this.sledBounce = Math.max(0, this.sledBounce - delta * 3);
    this.recoil = Math.max(0, this.recoil - delta * 4);
    // Only the small foreground moves at the display rate. The village's
    // slow snow has its own cadence, independent of pointer movement.
    if (this.lastWeather < 0 || (!this.reduced && this.t - this.lastWeather >= 0.032)) {
      this.weather();
      this.lastWeather = this.t;
    }
    if (this.changed.length) this.drawPegs(g, true);
    const c = this.c;
    c.clearRect(0, 0, WIDTH, HEIGHT);
    c.save();
    for (const hit of this.hits) {
      const u = clamp(hit.age / 0.145, 0, 1);
      c.globalAlpha = 1 - u * u * (3 - 2 * u);
      this.peg(c, hit.p, this.reduced ? 1 : 1 - u * u * 0.5);
      hit.age += delta;
    }
    if (this.hits.length) this.hits = this.hits.filter(hit => hit.age < 0.145);
    c.globalAlpha = 1;
    let guide = null;
    if (g.phase === 'ready') {
      const a = this.cachedAim;
      if (!a || a.angle !== g.angle || a.turn !== g.turn) {
        this.cachedAim = {
          angle: g.angle,
          turn: g.turn,
          first: g.predict(),
          second: g.firstTwin ? g.predict(guidePos(g)) : null,
        };
      }
      guide = this.cachedAim;
    }
    if (guide) this.drawAim(c, g, guide, delta);
    this.launcher(c, g);
    this.sled(c, g);
    const trail = this.t - this.lastTrail > 0.012;
    if (trail) this.lastTrail = this.t;
    for (const b of g.balls) {
      if (trail) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 13) b.trail.shift();
      }
      this.snowball(c, b, g.combo >= 10);
    }
    // Confetti and the score meter mark a goal without a full-board flash.
    this.fx(c, delta);
    c.restore();
    this.present();
  }

  weather() {
    const c = this.sky,
      w = this.sw,
      h = this.sh;
    c.clearRect(0, 0, w, h);
    const t = this.reduced ? 1 : this.t;
    const sc = clamp(h / 940, 0.65, 1.5);
    for (let i = 0; i < this.snow.length; i++) {
      const f = this.snow[i];
      const y = ((f.y * (h + 24) + t * f.speed * sc) % (h + 24)) - 12;
      const x = f.x * w + Math.sin(t * 0.56 + f.a) * 15 + y * 0.02;
      const r = f.r * sc;
      c.globalAlpha = 0.39 + 0.25 * Math.sin(t * 1.45 + f.a);
      if (i % 19 === 3) twinkle(c, x, y, r * 2.8, '#fffbc3', 0.11);
      else disc(c, x, y, r, '#e0f6ff');
    }
    c.globalAlpha = 1;
  }
  peg(c, p, size = 1) {
    const def = PEG[p.kind];
    const { x, y, r } = p;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    const power = special(p.kind);
    if (power) glow(c, 0, 0, 44, def.color + '79');
    disc(c, 0.5, 3, r + 0.75, '#010d264d');
    if (power) {
      const width = p.kind === 's' ? 55 : p.kind === 'm' ? 43 : 48;
      c.rotate(p.kind === 'm' ? p.id : Math.sin(p.id) * 0.065);
      cover(c, this.art[def.art], 0, p.kind === 'l' ? -3 : 0, width);
    } else {
      c.rotate(Math.sin(p.id * 73) * 0.16);
      cover(c, this.art[def.art], 0, -3.4, r * 2 + 0.9);
    }
    c.restore();
  }
  drawAim(c, g, guide, dt) {
    // Never smooth the collision calculation or shoot toward a stale pointer.
    // Keep the line live, easing only the halo and the outgoing tangent.
    const paths = guide.second ? [guide.first, guide.second] : [guide.first];
    const immediate = this.aimLock.length === 0;
    for (const [i, path] of paths.entries()) {
      const id = path.impact?.peg;
      const last = this.aimLock[i];
      const age = immediate ? 1 : last?.id === id ? Math.min(1, last.age + dt) : 0;
      this.aimLock[i] = { id, age };
      if (id != null && !this.focus.has(id)) this.focus.set(id, immediate ? 1 : 0);
    }
    c.save();
    for (const [id, value] of this.focus) {
      const selected = paths.some(path => path.impact?.peg === id);
      const a = selected ? Math.min(1, value + dt / 0.105) : Math.max(0, value - dt / 0.085);
      if (!selected && !a) {
        this.focus.delete(id);
        continue;
      }
      this.focus.set(id, a);
      const { x, y, r } = g.pegs[id];
      c.globalAlpha = a * a * (3 - 2 * a);
      // A ring leaves the bauble's own color and texture unchanged.
      const halo = c.createRadialGradient(x, y, r, x, y, r + 23);
      halo.addColorStop(0, '#75eaff00');
      halo.addColorStop(0.27, '#75eaff65');
      halo.addColorStop(1, '#75eaff00');
      disc(c, x, y, r + 23, halo);
      disc(c, x, y, r + 7, null, '#d8ffffdb', 2);
    }
    c.restore();
    for (let i = paths.length - 1; i >= 0; i--) {
      const alpha = clamp(this.aimLock[i].age / 0.075, 0, 1);
      this.guide(c, paths[i], g.radius, i ? 0.5 : 1, alpha);
    }
  }
  guide(c, preview, r, opacity, locked) {
    const { dots, impact, after } = preview;
    c.save();
    for (let i = 1; i < dots.length; i++) {
      const p = dots[i];
      const size = 3.35;
      // Near the tangent of a peg, distant path segments can appear and
      // disappear on adjacent pixels. Keep the lead dots visible throughout.
      c.globalAlpha = opacity * (i < 5 ? 1 : 0.35 + 0.65 * locked);
      disc(c, p.x, p.y, size + 1.3, '#5ae4ff50');
      disc(c, p.x, p.y, size, '#edffff');
    }
    if (impact && locked > 0) {
      const { x, y } = impact;
      c.globalAlpha = opacity * locked;
      disc(c, x, y, r, '#bcf6ff31', '#e9ffff', 2.0);
      c.globalAlpha *= 0.67;
      for (const p of after) disc(c, p.x, p.y, 2.4, '#ffe891');
    }
    c.restore();
  }
  launcher(c, g) {
    const { x, y } = START;
    c.save();
    c.translate(x, y);
    if (g.phase === 'ready') {
      c.rotate(-g.angle);
      const tip = new Path2D('M-11 29 Q0 33 11 29 L0 42 Z');
      c.fillStyle = '#ffcb3c';
      c.strokeStyle = '#7c3a20';
      c.lineWidth = 2.6;
      c.stroke(tip);
      c.fill(tip);
      c.restore();
      c.save();
      c.translate(x, y);
      const sz = 1 + (this.reduced ? 0 : Math.sin(this.t * 3.1) * 0.037);
      glow(c, 0, 0, 44, '#a5f4ff86');
      cover(c, this.art.snow, 0, 0, (g.radius * 2 + 15) * sz);
      twinkle(c, -11, -12, 5, '#fff', 0.2);
    } else {
      c.rotate(-g.angle);
      disc(c, 0, 0, 18, '#133056');
      if (this.recoil) glow(c, 0, 0, 22 + this.recoil * 60, '#a4ebff75');
    }
    c.restore();
  }
  snowball(c, b, flame) {
    c.save();
    const { x, y, r } = b;
    if (!this.reduced) {
      for (let i = 0; i < b.trail.length; i++) {
        const trail = b.trail[i],
          f = (i + 1) / b.trail.length;
        c.globalAlpha = f * f * 0.74;
        disc(c, trail.x, trail.y, (0.16 + 0.84 * f) * r, flame ? '#ffe565' : '#6bdafa');
      }
      c.globalAlpha = 1;
    }
    glow(c, x, y, r * 2.8, flame ? '#ffc53ed3' : '#78eeffff');
    cover(c, this.art.snow, x, y, r * 2.1);
    c.restore();
  }
  sled(c, g) {
    const w = g.sledWidth,
      x = g.sledX,
      h = 58,
      y = 846 + Math.sin(this.sledBounce * Math.PI) * 8;
    c.save();
    c.translate(x, y);
    c.save();
    c.scale(w / 170, 0.15);
    disc(c, 0, 167, 79, '#0413296b');
    c.restore();
    c.save();
    c.scale(w / 170, 0.45);
    glow(c, 0, -26, 95, '#ffda5fb0');
    c.restore();
    cover(c, this.art.sled, 0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const t = (i / 6 + this.t * 0.65) % 1;
      c.globalAlpha = Math.sin(t * Math.PI) * 0.84;
      twinkle(c, (i / 6 - 0.36) * w * 0.63, -9 - 20 * t, 4, '#ffea89');
    }
    c.restore();
  }
  fx(c, dt) {
    if (this.windGust) {
      const w = this.windGust;
      w.t += dt * 2;
      if (w.t >= 1) this.windGust = null;
      else {
        c.save();
        c.translate(400, w.y);
        c.scale(w.dir, 1);
        c.globalAlpha = 0.75 * Math.sin(w.t * Math.PI);
        const x = (w.t - 0.5) * 440;
        for (let j = -1; j <= 1; ++j) {
          const y = j * 29;
          c.beginPath();
          c.moveTo(x - 115, y + 5);
          c.bezierCurveTo(x - 28, y + 15, x + 70, y - 3, x + 95 - j * 32, y);
          c.arc(x + 95 - j * 32, y - 9, 9, Math.PI / 2, -Math.PI, true);
          c.strokeStyle = gradient(c, x - 112, 0, x + 110, 0, '#83ecff00', '#a5eaff', '#fffde1');
          c.lineWidth = 4.4;
          c.stroke();
        }
        c.restore();
      }
    }
    for (const r of this.rings) {
      r.life -= dt;
      if (r.life <= 0) continue;
      const f = r.life / r.max;
      c.globalAlpha = f * 0.86;
      disc(c, r.x, r.y, r.r * (1 - f * f) + 3, null, r.color, 1 + 4 * f);
    }
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.vy += dt * 630;
      p.y += p.vy * dt;
      p.a += p.spin * dt;
      const f = p.life / p.max;
      c.globalAlpha = Math.min(1, 2.8 * f);
      if (p.type === 'paper') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.a);
        c.fillStyle = p.color;
        c.fillRect(-p.sz, -p.sz * 0.44, p.sz * 2, p.sz * Math.cos(p.a));
        c.restore();
      } else if (p.sz > 3.8) twinkle(c, p.x, p.y, p.sz * (f + 0.51), p.color, p.a);
      else disc(c, p.x, p.y, p.sz * f, p.color);
    }
    for (const p of this.labels) {
      p.life -= dt;
      if (p.life <= 0) continue;
      const f = p.life / p.max;
      c.globalAlpha = Math.min(1, 3.4 * f);
      const x = p.x + p.dx * (1 - f),
        y = p.y - (1 - f) * 59;
      const zoom = 1 + Math.sin(Math.min(1, (1 - f) * 3.5) * Math.PI) * 0.22;
      c.font = p.size * zoom + 'px GameDigits, GameHan, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = p.color;
      c.strokeStyle = '#111d40';
      c.lineWidth = 5;
      c.strokeText(p.text, x, y);
      c.fillText(p.text, x, y);
    }
    c.globalAlpha = 1;
    if (this.particles.length) this.particles = this.particles.filter(p => p.life > 0);
    if (this.rings.length) this.rings = this.rings.filter(p => p.life > 0);
    if (this.labels.length) this.labels = this.labels.filter(p => p.life > 0);
  }
}
