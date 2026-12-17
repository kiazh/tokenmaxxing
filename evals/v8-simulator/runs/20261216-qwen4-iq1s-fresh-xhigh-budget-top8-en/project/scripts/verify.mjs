import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = 'http://localhost:5173/';
const OUT = 'screenshots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push('PAGEERROR: ' + err.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500); // 로딩 완료 대기

// 캔버스 존재 확인
const canvas = await page.$('canvas');
console.log('CANVAS:', canvas ? 'OK' : 'MISSING');

// HUD/컨트롤 존재 확인
const hud = await page.$('.engine-hud');
const controls = await page.$('.control-panel');
console.log('HUD:', hud ? 'OK' : 'MISSING', '| CONTROLS:', controls ? 'OK' : 'MISSING');

// 전체 뷰 스크린샷
await page.screenshot({ path: path.join(OUT, '01-full.png') });

// 엔진 시작 버튼 클릭
const startBtn = await page.$('.ctrl-btn');
if (startBtn) {
  await startBtn.click();
  await page.waitForTimeout(1500);
}

// RPM 올리기 (슬라이더 값 변경)
await page.evaluate(() => {
  const sliders = document.querySelectorAll('input[type=range]');
  // RPM 슬라이더는 첫 번째 큰 범위 슬라이더
  for (const s of sliders) {
    if (s.max === '8000') { s.value = '3000'; s.dispatchEvent(new Event('input')); }
  }
});
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(OUT, '02-running-3000rpm.png') });

// 크랭크각으로 이동 (정지 후 특정 각도)
await page.evaluate(() => {
  const sliders = document.querySelectorAll('input[type=range]');
  for (const s of sliders) {
    if (s.max === '720') { s.value = '90'; s.dispatchEvent(new Event('input')); }
  }
});
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '03-crank-90.png') });

// 카메라 프리셋: 정면
const camBtns = await page.$$('.ctrl-btn');
for (const b of camBtns) {
  const txt = await b.textContent();
  if (txt === '정면') { await b.click(); break; }
}
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, '04-front.png') });

// X-ray 모드
for (const b of camBtns) {
  const txt = await b.textContent();
  if (txt && txt.includes('X-ray')) { await b.click(); break; }
}
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, '05-xray.png') });

// 폭발도
for (const b of camBtns) {
  const txt = await b.textContent();
  if (txt && txt.includes('폭발도')) { await b.click(); break; }
}
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, '06-exploded.png') });

// 섹션 뷰
for (const b of camBtns) {
  const txt = await b.textContent();
  if (txt && txt.includes('섹션')) { await b.click(); break; }
}
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, '07-section.png') });

// 실린더 포커스
const focusSel = await page.$('.focus-select');
if (focusSel) {
  await focusSel.selectOption('1');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '08-cyl-focus.png') });
}

// FPS 읽기
const fps = await page.evaluate(() => {
  // HUD의 FPS 값을 읽음
  const rows = document.querySelectorAll('.hud-info-row');
  for (const r of rows) {
    if (r.textContent.includes('FPS')) return r.querySelector('.hud-info-value')?.textContent;
  }
  return null;
});
console.log('FPS:', fps);

console.log('CONSOLE ERRORS:', consoleErrors.length ? consoleErrors.join('\n') : 'NONE');

await browser.close();