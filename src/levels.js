// World coordinates keep collision and aim behavior independent of the screen.
export const WIDTH = 800,
  HEIGHT = 900;
export const WALL = 26,
  ROOF = 74,
  FLOOR = 839;
export const START = { x: 400, y: 106 };
export const PEG = Object.freeze({
  r: { art: 'red', color: '#ff525c', r: 18, points: 35 },
  b: { art: 'blue', color: '#4edaff', r: 18, points: 35 },
  g: { art: 'green', color: '#55f68b', r: 18, points: 35 },
  p: { art: 'purple', color: '#dc90ff', r: 18, points: 65 },
  s: { art: 'star', color: '#ffe152', r: 25, points: 85 },
  m: { art: 'mint', color: '#ff8796', r: 21, points: 45 },
  l: { art: 'bell', color: '#ffb83c', r: 23, points: 45 },
});

export const LEVELS = [
  { name: '初雪小镇', target: 3200, balls: 7, tint: '#1371b5' },
  { name: '铃铛广场', target: 6000, balls: 7, tint: '#2961cb' },
  { name: '冰晶湖畔', target: 7400, balls: 7, tint: '#0a86ba' },
  { name: '拐杖糖街', target: 11300, balls: 7, tint: '#5850ba' },
  { name: '极光邮局', target: 13500, balls: 7, tint: '#147b99' },
  { name: '姜饼工坊', target: 18700, balls: 7, tint: '#6f4db2' },
  { name: '雪橇航线', target: 22600, balls: 7, tint: '#2360ac' },
  { name: '星光平安夜', target: 28500, balls: 7, tint: '#6c46a8' },
];

export function randomSequence(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stageInfo(level) {
  const base = LEVELS[level % LEVELS.length];
  if (level < LEVELS.length) return base;
  return { ...base, target: 30000 + (level - 8) * 2200, name: '极夜 · ' + base.name };
}

export function makeBoard(level, seed = 0) {
  const pegs = [];
  function place(x, y, kind) {
    if (kind === ' ') return;
    const spec = PEG[kind];
    pegs.push({
      id: pegs.length,
      kind,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      r: spec.r,
      lit: false,
    });
  }
  const pair = (x, y, k) => {
    place(x, y, k);
    place(800 - x, y, k);
  };
  function line(x, y, dx, dy, keys) {
    [...keys].forEach((k, i) => place(x + dx * i, y + dy * i, k));
  }
  const row = (y, keys, gap = 63, x = 400) => line(x - ((keys.length - 1) * gap) / 2, y, gap, 0, keys);
  function ring(x, y, rx, ry, keys, angle = -Math.PI / 2) {
    [...keys].forEach((k, i) => {
      const a = angle + (Math.PI * 2 * i) / keys.length;
      place(x + Math.cos(a) * rx, y + Math.sin(a) * ry, k);
    });
  }
  function arc(x, y, rx, ry, keys, start, end) {
    [...keys].forEach((k, i) => {
      const a = ((start + ((end - start) * i) / (keys.length - 1)) * Math.PI) / 180;
      place(x + Math.cos(a) * rx, y + Math.sin(a) * ry, k);
    });
  }
  function snowflake(x, y, angle, arms) {
    place(x, y, 's');
    for (let i = 0; i < 6; ++i) {
      const a = angle + (i * Math.PI) / 3;
      const dx = 57 * Math.cos(a),
        dy = 57 * Math.sin(a);
      const pattern = arms[i % arms.length];
      line(x + dx, y + dy, dx, dy, pattern);
    }
  }

  switch (level % 8) {
    case 0: {
      // Three tier Christmas tree with a strand of lights on either side.
      place(400, 211, 's');
      row(274, 'grg', 65);
      row(333, 'gbmbg', 64);
      row(392, 'rggbggr', 64);
      row(451, 'gblbg', 64);
      row(510, 'grbgbrg', 64);
      row(569, 'bggrsrggb', 64);
      row(628, 'gbrgrbg', 64);
      row(687, 'grgblbgrg', 64);
      row(746, 'rgbgrgrgbgr', 64);
      for (const [x, y, k] of [
        [74, 191, 'b'],
        [132, 215, 'r'],
        [192, 225, 'b'],
        [249, 206, 'g'],
        [100, 304, 'l'],
        [161, 325, 'g'],
        [73, 388, 'r'],
        [111, 461, 'm'],
        [177, 477, 'b'],
        [65, 546, 'b'],
        [99, 629, 's'],
      ])
        pair(x, y, k);
      break;
    }
    case 1: {
      // Twin bells and festive rope.
      arc(400, 115, 325, 156, 'rbgmsmgbr', 155, 25);
      for (const x of [211, 589]) {
        place(x, 324, 'l');
        arc(x, 516, 124, 141, 'brgpgrb', 180, 360);
        for (const side of [-1, 1]) {
          place(x + side * 125, 574, 'r');
          place(x + side * 141, 632, 'g');
        }
        place(x, 508, 's');
        row(449, 'bb', 63, x);
        row(567, 'gmg', 63, x);
        row(632, 'bpb', 63, x);
        row(690, 'rbgrgbr', 49, x);
        row(750, 'plp', 59, x);
      }
      line(400, 352, 0, 65, 'rbmgs');
      pair(70, 311, 's');
      pair(271, 205, 'g');
      break;
    }
    case 2: {
      snowflake(400, 462, -Math.PI / 2, ['bgblb', 'bgrpb', 'bgbmg']);
      for (const [x, y, k] of [
        [85, 196, 'm'],
        [155, 201, 'r'],
        [225, 206, 'b'],
        [287, 258, 's'],
        [101, 291, 'g'],
        [196, 277, 'l'],
        [302, 313, 'b'],
        [87, 403, 'b'],
        [168, 432, 'p'],
        [246, 463, 'g'],
        [305, 463, 'm'],
        [111, 493, 'r'],
        [140, 553, 'b'],
        [254, 603, 's'],
        [77, 601, 'b'],
        [149, 655, 'g'],
        [247, 666, 'p'],
        [308, 633, 'r'],
        [90, 717, 'm'],
        [204, 735, 'b'],
        [303, 737, 'g'],
      ])
        pair(x, y, k);
      break;
    }
    case 3: {
      for (const x of [200, 600]) {
        arc(x, 324, 122, 123, 'mbrlrbm', 180, 360);
        const side = x < 400 ? 1 : -1;
        line(x + 122 * side, 382, 0, 59, 'rbrslbr');
        line(x - 122 * side, 382, 0, 59, 'gr');
        line(x, 355, 0, 68, 'spmbl');
        arc(x, 545, 109, 185, side === 1 ? 'grbrg ' : ' grbrg', 165, 15);
      }
      line(400, 220, 0, 75, 'srgmbgp');
      pair(262, 592, 'l');
      pair(107, 548, 'p');
      break;
    }
    case 4: {
      // A sealed envelope with two ribbons crossing at the wax seal.
      row(226, 'rbgblrglbgbr', 57);
      row(745, 'gbmrgpprgmbg', 57);
      for (const side of [1, -1]) {
        const x = 400 - side * 315;
        line(x, 291, 0, 65, 'gbsmbrg');
        line(x + side * 53, 281, side * 52, 42, 'grbmg');
        line(x + side * 53, 689, side * 52, -42, 'prbgr');
        line(x + side * 62, 417, side * 54, 35, 'rbl');
        line(x + side * 60, 557, side * 54, -34, 'gg');
      }
      place(400, 482, 's');
      ring(400, 320, 81, 52, 'pblgbg');
      ring(400, 648, 81, 52, 'sgrbrg');
      break;
    }
    case 5: {
      // Three spinning cookie rosettes with a central star.
      for (const [x, y] of [
        [218, 351],
        [582, 351],
        [400, 620],
      ]) {
        ring(x, y, 144, 139, 'rgblrbgmrgbprgbl');
        ring(x, y, 83, 81, 'gpmrgrpb', -Math.PI / 2 + 0.19);
        place(x, y, 's');
      }
      pair(75, 490, 'r');
      pair(137, 529, 's');
      pair(194, 568, 'b');
      pair(95, 612, 'm');
      pair(164, 665, 'g');
      pair(77, 715, 'b');
      pair(222, 741, 'p');
      place(400, 207, 'm');
      place(400, 421, 'g');
      break;
    }
    case 6: {
      for (let i = 0; i < 7; i++) {
        const keys = [
          'rgblgbsmgbr',
          'bgrmpbrgbg',
          'pgbgrlgbgpr',
          'gbmsbgbmbg',
          'rbglgbgrblr',
          'grgbrsbrgp',
          'mgprbglgbgm',
        ][i];
        [...keys].forEach((k, j) => {
          const dx = j - (keys.length - 1) / 2;
          place(400 + dx * 62, 236 + i * 81 + Math.cos(dx * 0.8 + i * 0.5) * 39, k);
        });
      }
      break;
    }
    case 7: {
      // A large five-point star made up of a faceted perimeter and two rings.
      for (let i = 0; i < 10; i++) {
        const point = n => [
          400 + Math.sin((n * Math.PI) / 5) * (n % 2 ? 158 : 308),
          475 - Math.cos((n * Math.PI) / 5) * (n % 2 ? 150 : 293),
        ];
        const [x1, y1] = point(i),
          [x2, y2] = point(i + 1);
        line(x1, y1, (x2 - x1) / 3, (y2 - y1) / 3, i % 2 ? 'gbp' : 'srr');
      }
      ring(400, 475, 96, 94, 'mbglpmgblr');
      place(400, 475, 's');
      for (const [x, y, k] of [
        [74, 208, 'm'],
        [140, 225, 'g'],
        [203, 246, 'b'],
        [266, 268, 'l'],
        [320, 204, 'p'],
        [74, 290, 'r'],
        [92, 461, 'l'],
        [144, 503, 'g'],
        [72, 549, 'b'],
        [160, 590, 'm'],
        [86, 647, 'g'],
        [141, 699, 'p'],
        [78, 749, 's'],
        [290, 747, 'r'],
        [343, 706, 'b'],
      ])
        pair(x, y, k);
      place(400, 745, 'l');
      place(400, 682, 'g');
      break;
    }
  }
  // Once the town is lit the baubles move to different hooks each lap.
  // The palette and the number of powers stay constant. Preserve spacing for
  // the larger stars, so the randomized shapes never overlap.
  if (level >= LEVELS.length) {
    const rng = randomSequence(seed + 7919 * level);
    for (let i = pegs.length - 1; i > 0; i--) {
      const a = pegs[i],
        b = pegs[Math.floor(rng() * (i + 1))];
      if (a === b) continue;
      const fits = (spot, radius) =>
        pegs.every(
          o => o === a || o === b || (o.x - spot.x) ** 2 + (o.y - spot.y) ** 2 >= (o.r + radius + 7) ** 2,
        );
      if (!fits(a, b.r) || !fits(b, a.r)) continue;
      [a.kind, b.kind] = [b.kind, a.kind];
      [a.r, b.r] = [b.r, a.r];
    }
  }
  return pegs;
}
