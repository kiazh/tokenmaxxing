import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

// 엔진 시작
await page.evaluate(() => window.__sim?.state.setRunning(true));
await page.waitForTimeout(400);

// 카메라 위치 읽기 함수
const readCam = () => page.evaluate(() => {
  const c = window.__sim.cameraControllerRef().camera;
  return [c.position.x, c.position.y, c.position.z];
});

const camBefore = await readCam();

// 360도 자동 회전 활성화
await page.evaluate(() => {
  for (const b of document.querySelectorAll('.ctrl-btn')) {
    if (b.textContent.includes('360')) { b.click(); break; }
  }
});
await page.waitForTimeout(800);
const camAfter = await readCam();

const moved = Math.hypot(camAfter[0]-camBefore[0], camAfter[1]-camBefore[1], camAfter[2]-camBefore[2]);
console.log('AUTO-ROTATE camera moved:', moved.toFixed(4), moved > 0.05 ? 'WORKING' : 'NOT MOVING');

// 사운드 활성화 (사용자 인터랙션 시뮬레이션)
await page.evaluate(() => {
  for (const b of document.querySelectorAll('.ctrl-btn')) {
    if (b.textContent.includes('사운드')) { b.click(); break; }
  }
});
await page.waitForTimeout(500);
const soundEnabled = await page.evaluate(() => window.__sim.engineSoundRef().isEnabled());
console.log('SOUND enabled:', soundEnabled);

// 스크린샷 기능 (toDataURL 동작 확인)
const shotOk = await page.evaluate(() => {
  const canvas = window.__sim.canvasRef();
  if (!canvas) return false;
  try { const d = canvas.toDataURL('image/png'); return d.length > 1000; } catch { return false; }
});
console.log('SCREENSHOT toDataURL:', shotOk);

// MediaRecorder 지원 확인
const recSupported = await page.evaluate(() => typeof MediaRecorder !== 'undefined' && !!MediaRecorder.isTypeSupported);
console.log('MEDIARECORDER supported:', recSupported);

console.log('PAGE ERRORS:', errors.length ? errors.join('\n') : 'NONE');
await browser.close();