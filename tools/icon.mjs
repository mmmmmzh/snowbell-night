import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = await Promise.all(
  sizes.map(n =>
    sharp('assets/bell.webp').resize(n, n, { fit: 'contain', background: '#00000000' }).png().toBuffer(),
  ),
);
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let cursor = directory.length;
pngs.forEach((image, i) => {
  const at = 6 + i * 16;
  directory[at] = directory[at + 1] = sizes[i] % 256;
  directory.writeUInt16LE(1, at + 4);
  directory.writeUInt16LE(32, at + 6);
  directory.writeUInt32LE(image.length, at + 8);
  directory.writeUInt32LE(cursor, at + 12);
  cursor += image.length;
});
await mkdir('.tmp', { recursive: true });
await writeFile('.tmp/snowbell.ico', Buffer.concat([directory, ...pngs]));
