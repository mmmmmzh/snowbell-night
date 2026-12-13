import sharp from 'sharp';
import { mkdir, copyFile } from 'node:fs/promises';

await mkdir('assets', { recursive: true });

async function exportSprite(input, name, width, area) {
  let image = sharp('art/' + input + '.png');
  if (area) image = image.extract(area);
  // Use the alpha channel for cropping so highlights and shaded edges stay intact.
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let l = info.width,
    t = info.height,
    r = 0,
    b = 0;
  for (let y = 0; y < info.height; ++y) {
    for (let x = 0; x < info.width; ++x) {
      if (data[(y * info.width + x) * 4 + 3] < 100) continue;
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  }
  l = Math.max(0, l - 2);
  t = Math.max(0, t - 2);
  r = Math.min(info.width - 1, r + 2);
  b = Math.min(info.height - 1, b + 2);
  const sprite = sharp(data, { raw: info }).extract({
    left: l,
    top: t,
    width: r - l + 1,
    height: b - t + 1,
  });
  const result = await sprite
    .resize({ width, withoutEnlargement: true, kernel: 'lanczos3' })
    .webp({ quality: 91, alphaQuality: 97, effort: 5, smartSubsample: true })
    .toFile('assets/' + name + '.webp');
  console.log(name, result.width, result.height, result.size);
}

const icons = [
  'red',
  'green',
  'blue',
  'purple',
  'star',
  'mint',
  'bell',
  'gift',
  'tree',
  'mitten',
  'cookie',
  'stocking',
];
const sheet = await sharp('art/icons.png').metadata();
for (const [i, id] of icons.entries()) {
  const width = sheet.width / 4,
    height = sheet.height / 3;
  await exportSprite('icons', id, 200, {
    left: (i % 4) * width,
    top: Math.floor(i / 4) * height,
    width,
    height,
  });
}
const props = await sharp('art/props.png').metadata();
const half = Math.floor(props.height / 2);
await exportSprite('props', 'garland', 800, { left: 0, top: 0, width: props.width, height: half });
await exportSprite('props', 'sled', 570, { left: 0, top: half, width: props.width, height: half });
await exportSprite('snowman', 'snowman', 750);
await exportSprite('title', 'title', 820);
await exportSprite('score', 'score', 780);
await sharp('art/village.png')
  .webp({ quality: 91, effort: 5, smartSubsample: true })
  .toFile('assets/village.webp');
await sharp('assets/bell.webp')
  .resize({ width: 96, height: 96, fit: 'contain', background: '#00000000' })
  .png()
  .toFile('assets/icon.png');
await copyFile(
  'node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2',
  'assets/score.woff2',
);
for (const family of ['lilita-one', 'noto-sans-sc']) {
  await copyFile('node_modules/@fontsource/' + family + '/LICENSE', 'assets/' + family + '-LICENSE.txt');
}
