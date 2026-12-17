/**
 * verify-e2e.mjs
 * Playwright 기반 e2e 검증 (spec §13 Step 7):
 *   - 브라우저 실행 + WebGL 확인
 *   - 콘솔 에러/경고 수집 (spec §14: "browser runtime errors 없음")
 *   - 엔진 애니메이션 확인 (크랭크 각도/피어싱 indicator 변화)
 *   - 다각도 스크린샷 캡처 (전체/전면/측면/상단/크랭크 + 고급 기능)
 *   - 시각적 결함 검토를 위해 screenshots/ 디렉토리에 저장
 *
 * 실행: node scripts/verify-e2e.mjs  (또는 npm run verify:e2e)
 * dev 서버가 http://localhost:5173 에서 떠 있어야 함.
 */

import { chromium } from 'playwright';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SHOT_DIR = join(ROOT, 'screenshots');
const URL = process.env.E2E_URL || 'http://localhost:5173/';

if (!existsSync(SHOT_DIR)) mkdirSync(SHOT_DIR, { recursive: true });

const VIEWPORT = { width: 1600, height: 900 };
const TRANSITION_WAIT_MS = 1600; // 카메라 전환(1.2s) + 안정화 시간

let consoleErrors = 0;
let consoleWarnings = 0;
const collectedMessages = [];

function log(msg) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`[${ts}] ${msg}`);
}

async function main() {
  log(`시작: ${URL}`);
  log('브라우저 실행 (headless chromium, WebGL) ...');

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--enable-unsafe-swiftshader', // software WebGL fallback 허용
      '--disable-gpu-compositing',
    ],
  });

  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 });

  // 콘솔 메시지 수집 (에러/경고 카운트)
  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error') consoleErrors++;
    else if (type === 'warning') consoleWarnings++;
    collectedMessages.push({ type, text: msg.text() });
  });

  // 페이지 에러 (JS 예외) 수집
  page.on('pageerror', (err) => {
    consoleErrors++;
    collectedMessages.push({ type: 'pageerror', text: err.message });
  });

  log('페이지 로드 ...');
  await page.goto(URL, { waitUntil: 'domcontentloaded' });

  // canvas 확인
  await page.waitForSelector('canvas.engine-canvas', { timeout: 15000 });
  log('canvas 발견 ✓');

  // WebGL 확인 (별도 캔버스로 webgl2 컨텍스트 생성)
  const webglOk = await page.evaluate(() => {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    return !!gl;
  });
  log(`WebGL 사용 가능: ${webglOk ? '✓' : '✗ (software 미사용 시 렌더 실패 가능)'}`);

  // 엔진 초기화 대기 (scene/부품 생성 + 첫 렌더)
  await page.waitForTimeout(1200);

  // ─── 애니메이션 확인: 크랭크 각도 display 를 1초 동안 샘플링 ───
  // 엔진이 회전하면 크랭크 각도(°)가 계속 변함 → 피스톤 왕복 확인.
  log('엔진 애니메이션 확인 ...');
  const crankSamples = [];
  for (let i = 0; i < 10; i++) {
    const crank = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('.value-display'));
      const crankEl = els.find((e) => /°/.test(e.textContent));
      return crankEl ? crankEl.textContent : null;
    });
    crankSamples.push(crank);
    await page.waitForTimeout(100);
  }
  const changed = crankSamples.some((s) => s !== crankSamples[0]);
  log(`엔진 회전 (애니메이션): ${changed ? '✓ 확인됨 (크랭크 각도 변화)' : '✗ 미확인'}`);

  // ─── 스크린샷: 기본 뷰 (전체) ───
  log('기본 뷰 스크린샷 ...');
  await page.screenshot({ path: join(SHOT_DIR, '01-default-full.png'), fullPage: false });

  // ─── 다각도 카메라 뷰 전환 + 스크린샷 ───
  const viewButtons = [
    { label: '전면', file: '02-front.png' },
    { label: '측면', file: '03-side.png' },
    { label: '상단', file: '04-top.png' },
    { label: '크랭크', file: '05-crankshaft.png' },
  ];

  for (const vb of viewButtons) {
    log(`카메라 뷰 "${vb.label}" 클릭 + 전환 대기 ...`);
    const btn = await page.locator(`button:has-text("${vb.label}")`).first();
    await btn.click();
    await page.waitForTimeout(TRANSITION_WAIT_MS);
    await page.screenshot({ path: join(SHOT_DIR, vb.file), fullPage: false });
    log(`  스크린샷 저장: ${vb.file}`);
  }

  // ─── 고급 기능: 분해(exploded) + 스크린샷 ───
  log('고급 기능: 분해(Exploded View) ...');
  const explodeBtn = await page.locator('button:has-text("분해 (Exploded View)")').first();
  await explodeBtn.click();
  await page.waitForTimeout(TRANSITION_WAIT_MS);
  await page.screenshot({ path: join(SHOT_DIR, '06-exploded.png'), fullPage: false });

  // ─── X-ray 모드 + 스크린샷 ───
  log('고급 기능: X-ray 모드 ...');
  const xrayBtn = await page.locator('button:has-text("X-ray 모드")').first();
  await xrayBtn.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOT_DIR, '07-xray.png'), fullPage: false });

  // ─── 단면(Section View) + 스크린샷 ───
  log('고급 기능: 단면(Section View) ...');
  const sectionBtn = await page.locator('button:has-text("단면 (Section View)")').first();
  await sectionBtn.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOT_DIR, '08-section.png'), fullPage: false });

  // ─── 실린드 포커스 #1 + 스크린샷 ───
  log('고급 기능: 실린드 포커스 #1 ...');
  const focusBtn = await page.locator('button:text-is("1")').first();
  await focusBtn.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOT_DIR, '09-cylinder-focus-1.png'), fullPage: false });

  // ─── 정리 ───
  log('브라우저 종료 ...');
  await browser.close();

  // ─── 결과 요약 ───
  log('');
  log('══════════ e2e 검증 결과 ══════════');
  log(`콘솔 에러:   ${consoleErrors}`);
  log(`콘솔 경고:   ${consoleWarnings}`);
  log(`WebGL:      ${webglOk ? '사용 가능' : '미사용'}`);
  log(`애니메이션: ${changed ? '확인됨' : '미확인'}`);
  log(`스크린샷:   ${SHOT_DIR} 에 저장`);

  if (consoleErrors > 0) {
    log('에러 메시지 목록:');
    collectedMessages
      .filter((m) => m.type === 'error' || m.type === 'pageerror')
      .slice(0, 20)
      .forEach((m) => log(`  [${m.type}] ${m.text}`));
  }

  // 종료 코드: 에러가 있으면 1
  process.exit(consoleErrors > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('e2e 검증 실패:', err);
  process.exit(2);
});