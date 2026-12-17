import { chromium } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

const OUT_DIR = path.resolve('screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const consoleMessages: string[] = [];
const pageErrors: string[] = [];

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  // Collect console messages and errors
  page.on('console', (msg) => {
    consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  console.log('Navigating to http://localhost:5173/ ...');
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });

  // Wait for app to initialize (canvas + HUD)
  await page.waitForTimeout(2000);

  // Check that canvas and HUD exist
  const canvas = await page.$('canvas');
  const hud = await page.$('#hud');
  console.log(`Canvas present: ${!!canvas}, HUD present: ${!!hud}`);

  // Screenshot 1: initial state (engine stopped)
  await page.screenshot({ path: path.join(OUT_DIR, '01-initial.png'), fullPage: false });
  console.log('Screenshot 1 (initial) taken');

  // Start the engine
  const startBtn = await page.$('button:has-text("엔진 시작")');
  if (startBtn) {
    await startBtn.click();
    console.log('Clicked "엔진 시작"');
  } else {
    console.log('WARNING: start button not found');
  }

  await page.waitForTimeout(1500);

  // Screenshot 2: engine running
  await page.screenshot({ path: path.join(OUT_DIR, '02-running.png'), fullPage: false });
  console.log('Screenshot 2 (running) taken');

  // Test camera presets
  const camPresets = ['정면', '측면', '상단', '크랭크'];
  for (const preset of camPresets) {
    const btn = await page.$(`button:has-text("${preset}")`);
    if (btn) {
      await btn.click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT_DIR, `cam-${preset}.png`), fullPage: false });
      console.log(`Camera preset "${preset}" screenshot taken`);
    } else {
      console.log(`WARNING: camera button "${preset}" not found`);
    }
  }

  // Reset to full view
  const fullBtn = await page.$('button:has-text("전체 뷰")');
  if (fullBtn) {
    await fullBtn.click();
    await page.waitForTimeout(800);
  }

  // Test exploded view
  const explodedBtn = await page.$('button:has-text("Exploded View")');
  if (explodedBtn) {
    await explodedBtn.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT_DIR, '03-exploded.png'), fullPage: false });
    console.log('Screenshot 3 (exploded) taken');
    // Toggle back
    const assembledBtn = await page.$('button:has-text("조립 뷰")');
    if (assembledBtn) {
      await assembledBtn.click();
      await page.waitForTimeout(800);
    }
  }

  // Test x-ray mode
  const xrayBtn = await page.$('button:has-text("X-ray 모드")');
  if (xrayBtn) {
    await xrayBtn.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, '04-xray.png'), fullPage: false });
    console.log('Screenshot 4 (x-ray) taken');
    const xrayOffBtn = await page.$('button:has-text("X-ray OFF")');
    if (xrayOffBtn) {
      await xrayOffBtn.click();
      await page.waitForTimeout(500);
    }
  }

  // Test section view
  const sectionBtn = await page.$('button:has-text("Section View")');
  if (sectionBtn) {
    await sectionBtn.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, '05-section.png'), fullPage: false });
    console.log('Screenshot 5 (section) taken');
    const sectionOffBtn = await page.$('button:has-text("Section OFF")');
    if (sectionOffBtn) {
      await sectionOffBtn.click();
      await page.waitForTimeout(500);
    }
  }

  // Test cylinder focus
  const focusSelect = await page.$('select');
  if (focusSelect) {
    await focusSelect.selectOption('3');
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, '06-cylinder-focus.png'), fullPage: false });
    console.log('Screenshot 6 (cylinder focus #3) taken');
  }

  // Stop engine and take final screenshot
  const stopBtn = await page.$('button:has-text("엔진 정지")');
  if (stopBtn) {
    await stopBtn.click();
    await page.waitForTimeout(500);
  }

  await page.screenshot({ path: path.join(OUT_DIR, '07-stopped.png'), fullPage: false });
  console.log('Screenshot 7 (stopped) taken');

  await browser.close();

  // Report results
  console.log('\n=== VERIFICATION RESULTS ===');
  console.log(`Console messages: ${consoleMessages.length}`);
  console.log(`Page errors: ${pageErrors.length}`);

  if (pageErrors.length > 0) {
    console.log('\nPAGE ERRORS:');
    pageErrors.forEach((e, i) => console.log(`  [${i + 1}] ${e}`));
  }

  const errorConsole = consoleMessages.filter((m) => m.startsWith('[error]'));
  if (errorConsole.length > 0) {
    console.log('\nCONSOLE ERRORS:');
    errorConsole.forEach((m, i) => console.log(`  [${i + 1}] ${m}`));
  }

  const warningConsole = consoleMessages.filter((m) => m.startsWith('[warning]'));
  if (warningConsole.length > 0) {
    console.log('\nCONSOLE WARNINGS:');
    warningConsole.forEach((m, i) => console.log(`  [${i + 1}] ${m}`));
  }

  if (pageErrors.length === 0 && errorConsole.length === 0) {
    console.log('\n✅ NO RUNTIME ERRORS DETECTED');
  } else {
    console.log('\n❌ RUNTIME ERRORS DETECTED');
  }
}

main().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});