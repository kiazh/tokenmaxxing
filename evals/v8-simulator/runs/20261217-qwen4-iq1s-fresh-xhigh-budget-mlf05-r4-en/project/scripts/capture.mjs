import { chromium } from 'playwright';

/**
 * Captures screenshots of the running simulator from multiple camera angles.
 * The dev server must be running on http://localhost:5173.
 * Run with: node scripts/capture.mjs
 */
const VIEWS = [
  { name: 'full', label: '전체 엔진' },
  { name: 'front', label: '정면' },
  { name: 'side', label: '측면' },
  { name: 'top', label: '상단' },
  { name: 'crankshaft', label: '크랭크샤프트' },
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(err.message));

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });

// Start the engine so the moving parts are visible.
await page.click('.btn-start');
await page.waitForTimeout(1200);

for (const view of VIEWS) {
  // Click the camera-view button whose label matches this preset.
  await page.evaluate((label) => {
    const buttons = document.querySelectorAll('.control-panel .btn');
    for (const b of buttons) {
      if (b.textContent.includes(label)) {
        b.click();
        break;
      }
    }
  }, view.label);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `screenshots/${view.name}.png`, fullPage: false });
}

await browser.close();

console.log(`Captured ${VIEWS.length} screenshots into ./screenshots/`);
if (errors.length > 0) {
  console.log('Browser errors:', errors.join('\n'));
} else {
  console.log('No browser runtime errors detected.');
}