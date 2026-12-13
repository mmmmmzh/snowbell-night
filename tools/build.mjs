import { readFile, writeFile, readdir, mkdir, copyFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';

const read = path => readFile(path, 'utf8');
const uri = async (file, mime) => 'data:' + mime + ';base64,' + (await readFile(file)).toString('base64');
const markup = await read('src/shell.html');
const styles = (await read('src/style.css')) + '\n' + (await read('src/layout.css'));
const folder = await readdir('src');
const allText = (await Promise.all(folder.map(p => read('src/' + p)))).join('');
const chars = [...new Set([...allText].filter(ch => ch.charCodeAt(0) >= 32))].sort().join('');
const hash = createHash('sha256').update(chars).digest('hex');
const cached = await read('assets/han.sha256').catch(() => '');
if (hash !== cached.trim()) {
  let subsetted = true;
  for (const [weight, name] of [
    [900, 'han'],
    [600, 'body'],
  ]) {
    const source =
      'node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-' +
      weight +
      '-normal.woff';
    const dest = 'assets/' + name + '.woff';
    const script =
      'from fontTools import subset; import sys; subset.main(["' +
      source +
      '","--flavor=woff","--no-hinting","--output-file=' +
      dest +
      '","--text="+sys.stdin.buffer.read().decode("utf-8")])';
    let py = spawnSync('python', ['-c', script], { input: chars, encoding: 'utf8' });
    if (py.error?.code === 'ENOENT')
      py = spawnSync('python3', ['-c', script], { input: chars, encoding: 'utf8' });
    if (py.status !== 0) {
      subsetted = false;
      console.warn('For compact font subsetting, install fonttools. Using full WOFF instead.');
      await copyFile(source, dest);
    }
  }
  if (subsetted) await writeFile('assets/han.sha256', hash + '\n');
}
const bundle = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
});
const js = bundle.outputFiles[0].text;
const files = (await readdir('assets')).filter(n => n.endsWith('.webp'));
const images = Object.fromEntries(
  await Promise.all(
    files.map(async file => [file.slice(0, -5), await uri('assets/' + file, 'image/webp')]),
  ),
);
const licenses = (
  await Promise.all(
    ['lilita-one', 'noto-sans-sc'].map(
      async name => name + '\n' + (await read('assets/' + name + '-LICENSE.txt')),
    ),
  )
).join('\n\n');
const css = styles
  .replace('__DIGITS__', await uri('assets/score.woff2', 'font/woff2'))
  .replace('__HAN__', await uri('assets/han.woff', 'font/woff'))
  .replace('__BODY__', await uri('assets/body.woff', 'font/woff'));
const html = markup
  .replace('__ICON__', await uri('assets/icon.png', 'image/png'))
  .replace('__STYLE__', () => css)
  .replace('__GAME__', () =>
    js.replace('__ASSET_DATA__', () => JSON.stringify(images)).replace(/<\/script/gi, '<\\/script'),
  )
  .replace(
    '</head>',
    () => '<script type="text/plain" id="font-licenses">' + licenses + '</script>\n</head>',
  );
if (/__(GAME|ASSET_DATA|STYLE|DIGITS|HAN|ICON)__/.test(html)) throw Error('Unexpanded build token');
await mkdir('dist', { recursive: true });
await writeFile('index.html', html);
await writeFile('dist/圣诞弹珠夜.html', html);
console.log(
  'Built index.html and dist/圣诞弹珠夜.html — ' +
    (Buffer.byteLength(html) / 1048576).toFixed(2) +
    ' MiB, ' +
    files.length +
    ' images.',
);
