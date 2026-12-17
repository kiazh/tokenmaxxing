import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Sample canvas pixels directly (draw WebGL canvas onto 2D canvas, read data)
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { error: 'no canvas' };

    // Draw the WebGL canvas onto a 2D canvas to read pixels
    const ctx2d = (canvas as HTMLCanvasElement).getContext('2d') as CanvasRenderingContext2D | null;
    // If no 2D context, we can't sample — but let's try reading via offscreen
    // Actually, WebGL canvas doesn't have 2D context by default. Let's use a temp canvas.
    const tmp = document.createElement('canvas');
    tmp.width = canvas.width;
    tmp.height = canvas.height;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(canvas, 0, 0);

    const imgData = tctx.getImageData(0, 0, tmp.width, tmp.height);
    const data = imgData.data;
    const w = tmp.width, h = tmp.height;
    const n = w * h;

    // Count pixels that differ from the background color
    // Background expected: #0b0d12 = (11, 13, 18)
    let bgPixels = 0;
    let brightPixels = 0;
    let sumR = 0, sumG = 0, sumB = 0;

    for (let i = 0; i < n; i++) {
      const off = i * 4;
      const r = data[off], g = data[off + 1], b = data[off + 2];
      sumR += r; sumG += g; sumB += b;

      const isBg = Math.abs(r - 11) < 8 && Math.abs(g - 13) < 8 && Math.abs(b - 18) < 8;
      if (isBg) bgPixels++;
      if (r > 60 || g > 60 || b > 60) brightPixels++;
    }

    // Find bounding box of non-background pixels
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        const r = data[off], g = data[off + 1], b = data[off + 2];
        const isBg = Math.abs(r - 11) < 8 && Math.abs(g - 13) < 8 && Math.abs(b - 18) < 8;
        if (!isBg) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    return {
      canvasSize: [w, h],
      meanRGB: [(sumR / n).toFixed(1), (sumG / n).toFixed(1), (sumB / n).toFixed(1)],
      bgFraction: ((bgPixels / n) * 100).toFixed(1) + '%',
      brightFraction: ((brightPixels / n) * 100).toFixed(2) + '%',
      nonBgBounds: { minX, minY, maxX, maxY },
      // Sample a few regions to see if engine is there
      centerRegion: (() => {
        const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
        let bright = 0;
        for (let dy = -50; dy <= 50; dy++) {
          for (let dx = -50; dx <= 50; dx++) {
            const off = ((cy + dy) * w + (cx + dx)) * 4;
            if (data[off] > 60 || data[off + 1] > 60 || data[off + 2] > 60) bright++;
          }
        }
        return { size: '100x100', brightPixels: bright, fraction: ((bright / (100 * 100)) * 100).toFixed(1) + '%' };
      })(),
    };
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
}

main().catch((err) => {
  console.error('Canvas sample failed:', err);
  process.exit(1);
});