import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

// 엔진 시작 + RPM
await page.evaluate(() => {
  const startBtn = document.querySelector('.ctrl-btn');
  if (startBtn) startBtn.click();
  for (const s of document.querySelectorAll('input[type=range]')) {
    if (s.max === '8000') { s.value = '1200'; s.dispatchEvent(new Event('input')); }
  }
});
await page.waitForTimeout(600);

// 엔진 바운딩 박스 추정 (렌더된 픽셀 영역)
async function getBBox() {
  return page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const dataUrl = canvas.toDataURL();
    const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = dataUrl; });
    const c2 = document.createElement('canvas');
    c2.width = img.width; c2.height = img.height;
    const ctx = c2.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if (data[i] > 30 || data[i + 1] > 30 || data[i + 2] > 30) {
        if (x < minX) minX = x; if (y < minY) minY = y;
        if (x > maxX) maxX = x; if (y > maxY) maxY = y;
      }
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  });
}

const before = await getBBox();
console.log('ENGINE BBOX (normal):', JSON.stringify(before));

// 폭발도 활성화
await page.evaluate(() => {
  for (const b of document.querySelectorAll('.ctrl-btn')) {
    if (b.textContent.includes('폭발도')) { b.click(); break; }
  }
});
await page.waitForTimeout(1500);
const after = await getBBox();
console.log('ENGINE BBOX (exploded):', JSON.stringify(after));
console.log('BBOX EXPANSION:', after.w - before.w, 'px');

// HUD 정보 읽기
const hudInfo = await page.evaluate(() => {
  const out = {};
  for (const r of document.querySelectorAll('.hud-info-row')) {
    const label = r.querySelector('.hud-info-label')?.textContent;
    const value = r.querySelector('.hud-info-value')?.textContent;
    if (label) out[label] = value;
  }
  return out;
});
console.log('HUD INFO:', JSON.stringify(hudInfo));

await browser.close();