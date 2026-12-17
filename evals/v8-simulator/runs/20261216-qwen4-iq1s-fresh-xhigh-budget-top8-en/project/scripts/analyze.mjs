import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

// 엔진 시작
const startBtn = await page.$('.ctrl-btn');
if (startBtn) await startBtn.click();
await page.waitForTimeout(800);

// 캔버스 픽셀 분석 함수
async function analyzeCanvas() {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('webgl2') || canvas.getContext('webgl');
    // toDataURL로 읽기 (preserveDrawingBuffer=true 이므로 가능)
    const dataUrl = canvas.toDataURL();
    // 픽셀 수 세기을 위해 임시 캔버스 사용
    const img = new Image();
    return new Promise((resolve) => {
      img.onload = () => {
        const c2 = document.createElement('canvas');
        c2.width = img.width; c2.height = img.height;
        const ctx2 = c2.getContext('2d');
        ctx2.drawImage(img, 0, 0);
        const data = ctx2.getImageData(0, 0, img.width, img.height).data;
        let nonBg = 0;
        const colorSet = new Set();
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i+1], b = data[i+2];
          // 배경(어두운)이 아닌 픽셀 카운트
          if (r > 30 || g > 30 || b > 30) nonBg++;
          colorSet.add(`${r>>4},${g>>4},${b>>4}`);
        }
        const total = data.length / 4;
        resolve({
          width: img.width, height: img.height,
          nonBgPixels: nonBg,
          totalPixels: total,
          distinctColors: colorSet.size,
          nonBgRatio: (nonBg / total),
        });
      };
      img.src = dataUrl;
    });
  });
}

const frame1 = await analyzeCanvas();
console.log('FRAME1:', JSON.stringify(frame1));

await page.waitForTimeout(400); // 엔진이 도는 동안
const frame2 = await analyzeCanvas();
console.log('FRAME2:', JSON.stringify(frame2));

// 두 프레임 차이로 애니메이션 확인
if (frame1 && frame2) {
  const diff = Math.abs(frame1.nonBgPixels - frame2.nonBgPixels);
  console.log('PIXEL DIFF (animation check):', diff, diff > 50 ? 'ANIMATING' : 'STATIC?');
}

await browser.close();