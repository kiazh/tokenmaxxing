/**
 * e2e-check.mjs — Playwright 스크린샷 + 콘솔 에러 체크.
 *
 * SPEC §13 Step 7: "if possible, capture screenshots from multiple angles
 * with Playwright and fix visual defects."
 */

import { chromium } from 'playwright';

const URL = 'http://localhost:5173';
const OUT_DIR = './screenshots';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  // 콘솔 에러/경고 수집
  const consoleMessages = [];
  page.on('console', (msg) => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
  });
  page.on('pageerror', (err) => {
    consoleMessages.push({ type: 'pageerror', text: err.message });
  });

  // 페이지 로드
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000); // scene 초기화 대기

  // 스크린샷 (전체 뷰)
  await page.screenshot({ path: `${OUT_DIR}/01-full-view.png`, fullPage: true });

  // canvas 확인 (WebGL 렌더링 — pixel 확인)
  const canvasInfo = await page.evaluate(() => {
    const canvas = document.getElementById('engine-canvas');
    if (!canvas) return { found: false };
    const ctx = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!ctx) return { found: true, webgl: false };
    // pixel 읽기 (렌더링 확인 — black/transparent 아닌지)
    const pixels = new Uint8Array(4);
    ctx.readPixels(10, 10, 1, 1, ctx.RGBA_TYPE, ctx.RGBA_FORMAT, pixels);
    return { found: true, webgl: true, pixel: Array.from(pixels) };
  });

  // UI 확인 (controls/HUD DOM — 텍스트 확인)
  const uiInfo = await page.evaluate(() => {
    const controls = document.querySelector('.controls-panel');
    const hud = document.querySelector('.hud-panel');
    return {
      controlsFound: !!controls,
      hudFound: !!hud,
      controlsText: controls ? controls.innerText.slice(0, 200) : '',
      hudText: hud ? hud.innerText.slice(0, 200) : '',
    };
  });

  // 엔진 작동 (RPM slider — start/stop 버튼 클릭)
  await page.evaluate(() => {
    const btn = document.querySelector('.btn-primary');
    if (btn) btn.click();
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT_DIR}/02-engine-running.png`, fullPage: true });

  // RPM slider 설정 (3000 RPM — input 이벤트)
  await page.evaluate(() => {
    const slider = document.querySelector('input[type="range"]');
    if (slider) {
      slider.value = '3000';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT_DIR}/03-rpm-3000.png`, fullPage: true });

  // 크랭크 각도 slider (720° — step/scrub)
  await page.evaluate(() => {
    const sliders = document.querySelectorAll('input[type="range"]');
    if (sliders.length >= 2) {
      const crankSlider = sliders[1]; // 두 번째 slider (크랭크 각도)
      crankSlider.value = '360';
      crankSlider.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT_DIR}/04-crank-360.png`, fullPage: true });

  // 엔진 작동 확인 (크랭크 각도가 시간 경과에 따라 변경되는지)
  const crankAngleBefore = await page.evaluate(() => {
    const el = document.getElementById('crank-angle-value');
    return el ? el.textContent : '';
  });
  await page.waitForTimeout(1000); // 엔진이 1초 동안 작동
  const crankAngleAfter = await page.evaluate(() => {
    const el = document.getElementById('crank-angle-value');
    return el ? el.textContent : '';
  });

  // 고급 기능 버튼 확인 (auto-rotate / exploded / section)
  const advancedButtons = await page.evaluate(() => {
    const btns = document.querySelectorAll('.btn-advanced');
    return Array.from(btns).map((b) => b.textContent);
  });

  // browser.close
  await browser.close();

  // 결과 출력
  console.log('=== E2E CHECK RESULTS ===');
  console.log('Canvas info:', JSON.stringify(canvasInfo, null, 2));
  console.log('UI info:', JSON.stringify(uiInfo, null, 2));
  console.log('Crank angle before/after (engine running):', crankAngleBefore, '->', crankAngleAfter);
  console.log('Advanced buttons:', JSON.stringify(advancedButtons));
  console.log('Console messages:', JSON.stringify(consoleMessages, null, 2));

  // 에러 체크 (console error/pageerror — 있으면 실패)
  const errors = consoleMessages.filter(
    (m) => m.type === 'error' || m.type === 'pageerror',
  );
  if (errors.length > 0) {
    console.log('\n❌ ERRORS FOUND:', errors.length);
    process.exitCode = 1;
  } else {
    console.log('\n✅ NO ERRORS — app runs cleanly');
  }
}

main().catch((e) => {
  console.error('E2E check failed:', e);
  process.exitCode = 1;
});