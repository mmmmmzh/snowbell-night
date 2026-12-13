import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
export const gameURL = pathToFileURL(resolve('dist/圣诞弹珠夜.html')).href;
export async function launch() {
  await mkdir('test-output', { recursive: true });
  const executablePath = browsers.find(p => p && existsSync(p));
  return chromium.launch({ headless: true, executablePath });
}
export async function newPage(browser, w = 1440, h = 900, options = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, offline: true, ...options });
  const errors = [];
  page.on('console', m => {
    if (['warning', 'error'].includes(m.type())) console.log('console', m.type(), m.text().slice(0, 200));
  });
  page.on('pageerror', error => {
    console.log(error);
    errors.push(error);
  });
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push(new Error(request.url()));
  });
  page.setDefaultTimeout(5500);
  await page.goto(gameURL);
  await page.locator('#boot').waitFor({ state: 'detached' });
  await page.evaluate(() => document.fonts.ready);
  page.errors = errors;
  return page;
}
export async function shot(page, name) {
  await page.screenshot({ path: 'test-output/' + name + '.png', animations: 'disabled' });
}
