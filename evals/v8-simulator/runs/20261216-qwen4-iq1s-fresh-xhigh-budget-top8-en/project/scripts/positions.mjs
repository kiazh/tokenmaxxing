import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

// 엔진 시작
await page.evaluate(() => {
  const s = window.__sim;
  if (s) s.state.setRunning(true);
});
await page.waitForTimeout(500);

async function readPositions() {
  return page.evaluate(() => {
    const s = window.__sim;
    if (!s) return null;
    const out = { crankshaft: null, pistons: [], camshafts: [] };
    // 크랭크축 위치
    const cs = s.crankGroupRef();
    out.crankshaft = [cs.position.x, cs.position.y, cs.position.z];
    // 피스톤 위치 (8개)
    for (const p of s.pistons) {
      out.pistons.push([p.group.position.x, p.group.position.y, p.group.position.z]);
    }
    // 캠축 위치 (2개)
    for (const c of s.camshafts) {
      out.camshafts.push([c.group.position.x, c.group.position.y, c.group.position.z]);
    }
    return out;
  });
}

const normal = await readPositions();
console.log('NORMAL crankshaft:', JSON.stringify(normal?.crankshaft));
console.log('NORMAL piston[0]:', JSON.stringify(normal?.pistons[0]));
console.log('NORMAL camshaft[0]:', JSON.stringify(normal?.camshafts[0]));

// 폭발도
await page.evaluate(() => { window.__sim.setExploded(true); });
await page.waitForTimeout(1800);
const exploded = await readPositions();
console.log('EXPLODED crankshaft:', JSON.stringify(exploded?.crankshaft));
console.log('EXPLODED piston[0]:', JSON.stringify(exploded?.pistons[0]));
console.log('EXPLODED camshaft[0]:', JSON.stringify(exploded?.camshafts[0]));

// 조립复原
await page.evaluate(() => { window.__sim.setExploded(false); });
await page.waitForTimeout(1800);
const restored = await readPositions();
console.log('RESTORED crankshaft:', JSON.stringify(restored?.crankshaft));
console.log('RESTORED piston[0]:', JSON.stringify(restored?.pistons[0]));

// 복원 정확성 확인
const crankDiff = Math.hypot(
  restored.crankshaft[0] - normal.crankshaft[0],
  restored.crankshaft[1] - normal.crankshaft[1],
  restored.crankshaft[2] - normal.crankshaft[2],
);
console.log('RESTORE DIFF (should be ~0):', crankDiff.toFixed(5));

await browser.close();