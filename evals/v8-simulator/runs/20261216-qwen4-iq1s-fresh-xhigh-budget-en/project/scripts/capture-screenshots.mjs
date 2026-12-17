/**
 * capture-screenshots.mjs
 * ------------------------------------------------------------------
 * Captures screenshots of the running V8 engine simulator from multiple
 * camera angles using Playwright. Run with:
 *   node scripts/capture-screenshots.mjs
 *
 * The dev server must be running on http://localhost:5173.
 */

import { chromium } from 'playwright';
import { createWriteStream, mkdirSync } from 'fs';
import path from 'path';

const URL = 'http://localhost:5173/';
const OUT_DIR = path.resolve('screenshots');
mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  // Use the full Chromium binary (installed via --no-shell) for headless
  // capture, since the chrome-headless-shell was not downloaded.
  const exePath = 'C:\\Users\\kiash\\AppData\\Local\\ms-playwright\\chromium-1259\\chrome-win64\\chrome.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: exePath,
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  // Collect console errors to verify the app runs cleanly.
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  // Give the WebGL scene a moment to render.
  await page.waitForTimeout(1500);

  // Capture the default (full) view.
  await capture(page, '01-full-view.png');

  // Click each camera preset and capture after the transition.
  const views = [
    ['front', '02-front-view.png'],
    ['side', '03-side-view.png'],
    ['top', '04-top-view.png'],
    ['crankshaft', '05-crankshaft-closeup.png'],
  ];
  for (const [view, filename] of views) {
    const btn = page.locator(`button[data-view="${view}"]`);
    if (await btn.count() > 0) {
      await btn.click();
      await page.waitForTimeout(1400); // let the camera transition finish
      await capture(page, filename);
    }
  }

  // Capture with X-ray mode enabled.
  const xrayBtn = page.locator('#xray');
  if (await xrayBtn.count() > 0) {
    await xrayBtn.click();
    await page.waitForTimeout(500);
    await capture(page, '06-xray-mode.png');
    await xrayBtn.click(); // toggle off
  }

  await browser.close();

  console.log(`Captured ${views.length + 2} screenshots into ${OUT_DIR}`);
  if (errors.length > 0) {
    console.log('Console/page errors:');
    for (const e of errors) console.log('  - ' + e);
  } else {
    console.log('No runtime errors detected.');
  }
}

async function capture(page, filename) {
  const filePath = path.join(OUT_DIR, filename);
  const buffer = await page.screenshot({ fullPage: false });
  createWriteStream(filePath).write(buffer);
  console.log(`  captured ${filename}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});