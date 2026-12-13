import { launch, newPage, shot } from './harness.mjs';
const b = await launch();
try {
  const p = await newPage(b, 1440, 864);
  await p.click('#helpBtn');
  await shot(p, 'guide');
  await p.keyboard.press('Escape');
  await p.click('#pauseBtn');
  await shot(p, 'pause');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Space');
  await p.waitForTimeout(1333);
  await shot(p, 'shot');
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(700);
  await shot(p, 'wind');
  await p.keyboard.press('Escape');
  await shot(p, 'paused-flight');
  await p.keyboard.press('Escape');
  for (let i = 0; i < 12; i++) {
    await p.waitForFunction(
      () =>
        !document.querySelector('#overlay').hidden ||
        !document.querySelector('#board').classList.contains('inflight'),
      null,
      { timeout: 12000 },
    );
    const mode = await p.evaluate(() => [
      document.querySelector('#overlay').hidden,
      document.querySelector('#score').textContent,
      document.querySelector('#dialog').dataset.mode,
      document.querySelector('#stock').textContent,
    ]);
    console.log(i, mode);
    if (!mode[0]) break;
    if (i === 0) await shot(p, 'after');
    const rect = await p.locator('#board').boundingBox();
    const x = [0.73, 0.34, 0.6, 0.1, 0.45, 0.27, 0.87, 0.76, 0.35, 0.89, 0.12, 0.55][i];
    await p.mouse.click(rect.x + x * rect.width, rect.y + 0.24 * rect.height);
    await p.waitForTimeout(450);
  }
  await shot(p, 'draft');
  const draft = await p.locator('.giftChoice').count();
  if (draft) {
    await p.waitForTimeout(220);
    await p.locator('.giftChoice').first().click();
    await p.waitForTimeout(750);
    await shot(p, 'second');
    await p.click('#inventory');
    await shot(p, 'inventory');
  }
  console.log('Errors', p.errors.length);
} finally {
  await b.close();
}
