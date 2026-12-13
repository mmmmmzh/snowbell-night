import { randomSequence, WIDTH, HEIGHT, START } from './levels.js';

const tau = Math.PI * 2;
export const disc = (c, x, y, r, fill, stroke, width = 1) => {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
};
export function gradient(c, x, y, x2, y2, ...colors) {
  const f = c.createLinearGradient(x, y, x2, y2);
  colors.forEach((col, i) => f.addColorStop(i / (colors.length - 1), col));
  return f;
}
export function glow(c, x, y, r, color, inner = 0) {
  const f = c.createRadialGradient(x, y, inner, x, y, r);
  f.addColorStop(0, color);
  f.addColorStop(1, color.slice(0, 7) + '00');
  disc(c, x, y, r, f);
}
export function twinkle(c, x, y, r, fill = '#fffbd7', ang = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.beginPath();
  c.moveTo(0, -r);
  for (let j = 0; j < 4; j++) {
    c.quadraticCurveTo(r * 0.1, -r * 0.11, r * 0.77, 0);
    c.rotate(Math.PI / 2);
  }
  c.fillStyle = fill;
  c.fill();
  c.restore();
}
export function cover(c, img, x, y, w, h = (w * img.height) / img.width) {
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}
function line(c, path, style, width) {
  c.lineWidth = width;
  c.strokeStyle = style;
  c.stroke(path);
}
function simpleLine(c, x1, y1, x2, y2, color, width = 1) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function badge(c, x, y, r) {
  disc(c, x, y, r + 2, '#401926');
  disc(c, x, y, r + 1, gradient(c, x, y - r, x, y + r, '#fff7be', '#c2751e', '#fee18e'));
  disc(c, x, y, r * 0.75, gradient(c, x, y - r, x, y + r, '#ec8013', '#ffdb45', '#c1490e'));
  disc(c, x - r * 0.14, y - r * 0.33, r * 0.3, '#fffbd8');
}

function flake(c, x, y, r, ang = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.strokeStyle = '#dbf6ff';
  c.lineWidth = r * 0.072;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    c.moveTo(0, 0);
    c.lineTo(0, r);
    for (const s of [-1, 1]) {
      c.moveTo(0, r * 0.61);
      c.lineTo(s * r * 0.22, r * 0.79);
      c.moveTo(0, r * 0.26);
      c.lineTo(s * r * 0.23, r * 0.39);
    }
    c.rotate(Math.PI / 3);
  }
  c.stroke();
  c.restore();
}

function pine(c, x, y, w, h, color) {
  c.save();
  c.translate(x, y);
  c.scale(w / 100, h / 200);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -200);
  for (let j = 0; j < 6; j++) {
    const cy = -180 + j * 32,
      w = 9 + j * 8;
    c.quadraticCurveTo(w * 0.58, cy, w, cy + 13);
    c.lineTo(w * 0.55, cy + 9);
  }
  c.lineTo(36, 0);
  c.lineTo(-36, 0);
  for (let j = 5; j >= 0; j--) {
    const cy = -180 + j * 32,
      w = 9 + j * 8;
    c.lineTo(-w * 0.55, cy + 9);
    c.lineTo(-w, cy + 13);
    c.quadraticCurveTo(-w * 0.51, cy, -w * 0.53, cy - 18);
  }
  c.fill();
  c.restore();
}

function frostWorld(c, tint) {
  const rng = randomSequence(1726);
  c.fillStyle = gradient(c, 0, 0, 0, 860, '#061335', '#0c2755', '#10376b', '#102f60', '#123764');
  c.fillRect(0, 0, 800, 900);
  glow(c, 410, 530, 520, tint + '65');
  glow(c, 400, 820, 290, '#4fa7c769');
  for (let i = 0; i < 250; i++) {
    const x = 20 + rng() * 760,
      y = 55 + rng() * 818;
    c.globalAlpha = 0.13 + rng() * 0.38;
    if (i % 9 === 1) twinkle(c, x, y, 2 + rng() * 3.4, '#aeeaff', 0.1);
    else disc(c, x, y, 0.4 + rng() * 1.5, '#7dc8f9');
  }
  c.globalAlpha = 0.055;
  for (let i = 0; i < 17; i++) flake(c, 50 + rng() * 700, 85 + rng() * 670, 15 + rng() * 41, rng());
  c.globalAlpha = 0.6;
  for (let i = 0; i < 2; i++) {
    const p = new Path2D();
    p.moveTo(0, 900);
    for (let j = 0; j <= 16; j++) p.lineTo(j * 50, 758 + i * 32 + Math.sin(j * 0.8 + i) * 21 + rng() * 45);
    p.lineTo(800, 901);
    p.closePath();
    c.fillStyle = i ? '#153969' : '#266298';
    c.fill(p);
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let j = 0; j < 38; j++) {
      const x = j * 23 - 31;
      const h = 32 + rng() * 58 + Math.pow(Math.abs(x - 400) / 400, 2) * 104;
      pine(c, x, 855 + layer * 36, h * 0.53, h, layer ? '#071e43' : '#0e315c');
    }
  }
  c.globalAlpha = 1;
  const bank = new Path2D(
    'M0 846 Q90 833 171 857 Q256 866 365 866 Q590 871 730 844 Q770 830 800 836 V900 H0 Z',
  );
  c.fillStyle = gradient(c, 0, 843, 0, 888, '#669acb', '#296b9f', '#224b78');
  c.fill(bank);
  line(c, bank, '#a1ceec78', 2.4);
}

function rail(c, x, flip) {
  c.save();
  c.translate(x, 0);
  if (flip) c.scale(-1, 1);
  const path = new Path2D();
  path.roundRect(-8.1, 140, 16.2, 642, 6);
  line(c, path, '#30182b', 6.4);
  line(c, path, '#db8928', 3.6);
  c.save();
  c.clip(path);
  c.fillStyle = '#fff2dc';
  c.fillRect(-10, 140, 20, 642);
  for (let i = 0; i < 20; i++) {
    const y = 126 + i * 36;
    c.fillStyle = '#d72838';
    c.beginPath();
    c.moveTo(-10, y);
    c.lineTo(10, y - 12);
    c.lineTo(10, y + 5);
    c.lineTo(-10, y + 17);
    c.fill();
  }
  c.fillStyle = gradient(c, -8, 0, 8, 0, '#69322da0', '#fffbf54f', '#ffffff0c', '#67132962', '#4b142fb3');
  c.fillRect(-9, 134, 18, 655);
  c.restore();
  const gold = gradient(c, -13, 0, 13, 0, '#a03911', '#ffd84d', '#fff393', '#c67b17', '#81320d');
  for (const y of [141, 780]) {
    const cap = new Path2D();
    cap.roundRect(-12, y - 10, 24, 20, 5);
    c.fillStyle = gold;
    c.fill(cap);
    line(c, cap, '#492334', 2.5);
    simpleLine(c, -9, y - 6, 10, y - 6, '#ffeba7', 1.6);
    simpleLine(c, -11, y + 4, 11, y + 4, '#8f4215', 1.9);
  }
  c.restore();
}

function holly(c, x, y, angle, size) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  for (const [a, scale] of [
    [-0.03, 0.94],
    [1.28, 0.99],
    [0.65, 1.13],
  ]) {
    c.save();
    c.rotate(a);
    c.scale(scale, scale);
    const p = new Path2D('M0 0 Q7 -6 10 -15 Q17 -9 27 -19 Q32 -8 49 -6 Q38 3 37 12 Q25 6 18 17 Q15 8 0 0');
    c.fillStyle = gradient(c, 20, -19, 20, 17, '#d0ee5e', '#47ad37', '#10703b', '#05412d');
    c.fill(p);
    line(c, p, '#0a3426', 1.7);
    simpleLine(c, 0, 0, 42, -5, '#d7ed7b', 1.4);
    c.restore();
  }
  for (const [dx, dy] of [
    [14, -4],
    [1, 7],
    [15, 12],
  ]) {
    disc(
      c,
      dx,
      dy,
      9,
      gradient(c, dx, dy - 9, dx, dy + 9, '#ff7352', '#e71826', '#810934'),
      '#570f25',
      1.8,
    );
    disc(c, dx - 2, dy - 4, 2.4, '#fff4cc');
  }
  c.restore();
}

export function lights(c, x1, y1, x2, y2, dip, n, scale = 1, festive = false) {
  const cord = new Path2D();
  cord.moveTo(x1, y1);
  cord.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 + dip * 2, x2, y2);
  line(c, cord, '#08152a', 4 * scale);
  line(c, cord, '#b88c54', 1.6 * scale);
  const palette = festive
    ? ['#ffc843', '#ff4c50', '#ffd443', '#3ef8a0', '#ffd35c', '#59d9ff']
    : ['#ffcf49'];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t,
      y = y1 + (y2 - y1) * t + dip * (1 - (t * 2 - 1) ** 2);
    const color = palette[(i - 1) % palette.length];
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.rotate((((i * 373) % 10) - 5) * 0.082);
    c.fillStyle = '#533d2b';
    c.fillRect(-3, 0, 6, 6);
    c.fillStyle = '#dda041';
    c.fillRect(-3.4, 3, 6.8, 2);
    glow(c, 0, 10, 22, color + '65');
    c.beginPath();
    c.ellipse(0, 10, 4.35, 6.2, 0, 0, tau);
    c.fillStyle = color;
    c.fill();
    disc(c, -0.45, 8, 2.4, '#fffddc');
    c.restore();
  }
}

export function drawTable(c, assets, levelInfo) {
  c.clearRect(0, 0, WIDTH, HEIGHT);
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const path = new Path2D(
    'M20 816 V143 C20 94 58 63 117 54 Q400 16 683 54 C742 63 780 94 780 143 V816 Q780 877 724 877 H76 Q20 877 20 816 Z',
  );
  // Layers of enamel, wood and brass around a recessed playfield.
  c.save();
  c.translate(0, 5);
  line(c, path, '#04122e88', 30);
  c.restore();
  line(c, path, '#26122b', 28);
  line(c, path, gradient(c, 0, 0, 0, 885, '#ffbb65', '#97411d', '#7e2b1a', '#541f23'), 24);
  line(c, path, '#57202a', 18);
  line(c, path, gradient(c, 0, 0, 0, 885, '#fff7d7', '#ffd353', '#e89935', '#81351a', '#ffd963'), 14);
  line(c, path, '#9e511c', 6);
  line(c, path, '#ffdf81', 3);
  c.save();
  c.clip(path);
  frostWorld(c, levelInfo.tint);
  line(c, path, '#000920aa', 18);
  line(c, path, '#93551f', 11.3);
  line(c, path, '#ffcf5c', 7.3);
  line(c, path, '#fffcc0', 3);
  c.restore();
  for (const side of [0, 1]) {
    const x = side ? 780 : 20;
    rail(c, x, side);
    c.save();
    if (side) {
      c.translate(800, 0);
      c.scale(-1, 1);
    }
    lights(c, 46, 89, 284, 44, 35, 8, 0.95);
    const p = new Path2D(
      'M15 122 Q18 81 48 67 Q56 48 98 46 Q128 29 165 36 Q175 26 219 28 Q243 19 282 28 L276 38 Q229 36 200 49 Q182 60 174 48 Q132 62 113 58 Q100 59 92 66 Q84 73 77 67 Q46 86 40 108 Q37 121 30 114 Q18 135 15 122',
    );
    c.fillStyle = gradient(c, 38, 41, 56, 108, '#fffefe', '#d5f3ff', '#99baf1');
    c.fill(p);
    line(c, p, '#537fb3', 1.4);
    holly(c, 27, 110, -1.2, 0.79);
    badge(c, 25, 814, 7);
    holly(c, 34, 855, -1.65, 0.87);
    c.restore();
  }
  // Seat for the snowball. Aim and ball are drawn in the moving layer.
  const { x, y } = START;
  disc(c, x, y, 40, '#03133070');
  disc(
    c,
    x,
    y - 1,
    36,
    gradient(c, x, y - 38, x, y + 38, '#fff1ab', '#cd7721', '#803d29', '#ffc637'),
    '#411927',
    3,
  );
  disc(c, x, y - 1, 30, gradient(c, x, y - 30, x, y + 28, '#3e1742', '#09142d', '#327e9e'), '#ffde75', 2.4);
  disc(c, x, y, 24, '#041e47', '#020d26', 2.2);
  cover(c, assets.garland, 400, 45, 333);
  c.restore();
}

export function makeSnowball() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const c = tile.getContext('2d');
  const f = c.createRadialGradient(54, 44, 12, 71, 68, 81);
  f.addColorStop(0, '#ffffff');
  f.addColorStop(0.5, '#f4faff');
  f.addColorStop(0.78, '#d4ecff');
  f.addColorStop(0.92, '#94c7fc');
  f.addColorStop(1, '#69a5ed');
  disc(c, 80, 80, 76, f, '#e6fbff', 3);
  const rng = randomSequence(1305);
  for (let i = 0; i < 290; i++) {
    const a = rng() * tau,
      d = Math.sqrt(rng()) * 70;
    disc(
      c,
      80 + Math.cos(a) * d,
      80 + Math.sin(a) * d,
      1 + rng() * 2,
      rng() > 0.5 ? '#ffffff85' : '#819cc91c',
    );
  }
  return tile;
}
