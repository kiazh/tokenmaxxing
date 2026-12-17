import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

// 엔진 시작
await page.evaluate(() => window.__sim?.state.setRunning(true));
await page.waitForTimeout(500);

const result = await page.evaluate(async () => {
  const canvas = document.querySelector('canvas');
  const dataUrl = canvas.toDataURL();
  const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = dataUrl; });
  const c2 = document.createElement('canvas');
  c2.width = img.width; c2.height = img.height;
  const ctx = c2.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;

  // 엔진 픽셀: 밝은 픽셀 (배경/그리드 제외). 화면 하단 1/4(바닥) 제외.
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  const cutoffY = Math.floor(img.height * 0.75); // 바닥 위 영역만
  for (let y = 0; y < cutoffY; y++) for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4;
    if (data[i] > 60 || data[i + 1] > 60 || data[i + 2] > 60) {
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
  }
  return {
    canvasW: img.width, canvasH: img.height,
    engineBBox: { minX, minY, maxX, maxY },
    engineW: maxX - minX, engineH: maxY - minY,
    widthRatio: (maxX - minX) / img.width,
    heightRatio: (maxY - minY) / img.height,
  };
});

console.log('FRAMING:', JSON.stringify(result, null, 2));
await browser.close();