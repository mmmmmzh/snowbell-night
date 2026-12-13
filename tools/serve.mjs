import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { watch } from 'node:fs';
let running = false;
let again = false;
async function compile() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    await import('./build.mjs?' + Date.now());
  } catch (e) {
    console.error(e);
  }
  running = false;
  if (again) {
    again = false;
    await compile();
  }
}
await compile();
let timer;
watch('src', () => {
  clearTimeout(timer);
  timer = setTimeout(compile, 180);
});
const port = +(process.env.PORT || 4173);
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404);
    res.end();
    return;
  }
  const html = await readFile('index.html');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}).listen(port, '127.0.0.1', () => console.log('Ready at http://127.0.0.1:' + port));
