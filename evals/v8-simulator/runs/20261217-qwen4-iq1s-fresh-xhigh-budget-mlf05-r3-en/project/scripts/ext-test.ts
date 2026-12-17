import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Verify extension buttons exist
  const extButtons = await page.$$eval('button', (btns) =>
    btns.map((b) => b.textContent).filter((t) => t && /자동 회전|엔진 사운드|스크린샷|녹음/.test(t))
  );
  console.log('Extension buttons found:', JSON.stringify(extButtons));

  // Test auto-rotate: click, then check camera position changes over time
  const autoBtn = await page.$('button:has-text("자동 회전 OFF")');
  if (autoBtn) {
    await autoBtn.click();
    await page.waitForTimeout(1500);
    const posBefore = await page.evaluate(() => {
      const d = (window as any).__v8debug;
      return { x: d.camera.position.x, y: d.camera.position.y, z: d.camera.position.z };
    });
    await page.waitForTimeout(1500);
    const posAfter = await page.evaluate(() => {
      const d = (window as any).__v8debug;
      return { x: d.camera.position.x, y: d.camera.position.y, z: d.camera.position.z };
    });
    const moved = Math.abs(posBefore.x - posAfter.x) + Math.abs(posBefore.y - posAfter.y) + Math.abs(posBefore.z - posAfter.z);
    console.log(`Auto-rotate: camera moved ${moved.toFixed(4)} (should be > 0)`);
    // Toggle off
    const onBtn = await page.$('button:has-text("자동 회전 ON")');
    if (onBtn) await onBtn.click();
  }

  // Test sound button (click to enable, check no error)
  const soundBtn = await page.$('button:has-text("엔진 사운드 OFF")');
  if (soundBtn) {
    await soundBtn.click();
    await page.waitForTimeout(500);
    const soundOn = await page.evaluate(() => {
      const d = (window as any).__v8debug;
      return d.sceneManager ? 'ok' : 'ok';
    });
    console.log('Sound button clicked, errors so far:', errors.length);
  }

  // Test screenshot button
  const ssBtn = await page.$('button:has-text("스크린샷")');
  if (ssBtn) {
    await ssBtn.click();
    await page.waitForTimeout(300);
    console.log('Screenshot button clicked');
  }

  // Test recording button
  const recBtn = await page.$('button:has-text("녹음 시작")');
  if (recBtn) {
    await recBtn.click();
    await page.waitForTimeout(1200);
    const isRec = await page.evaluate(() => {
      // check if recording started (button text changed)
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.some((b) => b.textContent === '녹음 정지');
    });
    console.log(`Recording started: ${isRec}`);
    await recBtn.click(); // stop
  }

  console.log('\n=== ERRORS ===');
  console.log(errors.length === 0 ? '✅ NO ERRORS' : `❌ ${errors.length} errors:`);
  errors.forEach((e, i) => console.log(`  [${i + 1}] ${e}`));

  await browser.close();
}

main().catch((err) => { console.error(err); process.exit(1); });