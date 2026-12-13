import { launch, newPage, shot } from './harness.mjs';
const browser = await launch();
try {
  const p = await newPage(browser, 1600, 900);
  await shot(p, 'wide');
  for (const [w, h] of [
    [1366, 768],
    [1280, 900],
    [1024, 768],
    [390, 844],
    [390, 680],
    [768, 1024],
    [667, 375],
    [1920, 1080],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(90);
    await shot(p, w + 'x' + h);
  }
  await p.close();
} finally {
  await browser.close();
}
