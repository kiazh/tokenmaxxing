import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

// 고 RPM + 배속 변경 + 여러 모드 토글 반복 (안정성 확인)
await page.evaluate(() => {
  const s = window.__sim;
  s.state.setRunning(true);
  s.state.setRpm(7500);
});

for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(700);
  // 모드 토글 반복
  await page.evaluate((idx) => {
    const btns = [...document.querySelectorAll('.ctrl-btn')];
    const labels = ['X-ray', '섹션', '폭발도', '360'];
    const b = btns.find(x => x.textContent.includes(labels[idx % labels.length]));
    if (b) b.click();
  }, i);
}

// 최종 상태
const final = await page.evaluate(() => {
  const s = window.__sim;
  return {
    rpm: s.state.rpm,
    crankAngle: Math.round(s.state.crankAngle),
    camAngle: Math.round(s.state.getCamshaftAngle()),
    firing: s.state.getFiringCylinder(),
    fps: s.getFps(),
  };
});
console.log('FINAL STATE:', JSON.stringify(final));
console.log('ERRORS DURING SOAK:', errors.length ? errors.join('\n') : 'NONE');

await browser.close();