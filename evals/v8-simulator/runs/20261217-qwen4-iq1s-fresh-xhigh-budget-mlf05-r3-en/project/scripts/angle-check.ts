import { chromium } from 'playwright';

async function sampleCanvas(page: any): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { error: 'no canvas' };
    const tmp = document.createElement('canvas');
    tmp.width = (canvas as HTMLCanvasElement).width;
    tmp.height = (canvas as HTMLCanvasElement).height;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(canvas, 0, 0);
    const data = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
    const n = tmp.width * tmp.height;
    let bright = 0, sumR = 0, sumG = 0, sumB = 0;
    for (let i = 0; i < n; i++) {
      const off = i * 4;
      sumR += data[off]; sumG += data[off + 1]; sumB += data[off + 2];
      if (data[off] > 60 || data[off + 1] > 60 || data[off + 2] > 60) bright++;
    }
    return {
      meanRGB: [(sumR / n).toFixed(1), (sumG / n).toFixed(1), (sumB / n).toFixed(1)],
      brightFraction: ((bright / n) * 100).toFixed(1) + '%',
    };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  console.log('Default view:', JSON.stringify(await sampleCanvas(page)));

  // Start engine
  const startBtn = await page.$('button:has-text("엔진 시작")');
  if (startBtn) { await startBtn.click(); }
  await page.waitForTimeout(1000);
  console.log('After start:', JSON.stringify(await sampleCanvas(page)));

  // Test each camera angle
  for (const preset of ['정면', '측면', '상단', '크랭크']) {
    const btn = await page.$(`button:has-text("${preset}")`);
    if (btn) {
      await btn.click();
      await page.waitForTimeout(900);
      console.log(`Angle "${preset}":`, JSON.stringify(await sampleCanvas(page)));
    }
  }

  // Reset to full view
  const fullBtn = await page.$('button:has-text("전체 뷰")');
  if (fullBtn) { await fullBtn.click(); await page.waitForTimeout(800); }
  console.log('Full view:', JSON.stringify(await sampleCanvas(page)));

  await browser.close();
}

main().catch((err) => { console.error(err); process.exit(1); });