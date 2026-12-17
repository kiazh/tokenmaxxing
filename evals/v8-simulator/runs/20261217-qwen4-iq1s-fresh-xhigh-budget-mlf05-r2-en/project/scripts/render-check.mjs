/**
 * render-check.mjs — 렌더링 happening + engine 가시성 programmatic 확인.
 * (이미지 직접 열람 불가 → scene 구조 / renderer.info / 픽셀 샘플링 / frustum)
 *
 * 실행: node scripts/render-check.mjs  (dev 서버 떠 있어야 함)
 */
import { chromium } from 'playwright';

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas.engine-canvas', { timeout: 15000 });
await page.waitForTimeout(1500); // 엔진 초기화 + 회전

const result = await page.evaluate(() => {
  const dbg = window.__engineDebug;
  if (!dbg) return { error: 'no __engineDebug expose' };
  const { sceneManager } = dbg;
  const scene = sceneManager.scene;
  const renderer = sceneManager.renderer;
  const camera = sceneManager.camera;

  // ─── 1) scene 구조: mesh / group / light 개수 ───
  let meshes = 0, groups = 0, lights = 0;
  scene.traverse((obj) => {
    if (obj.isMesh) meshes++;
    if (obj.isGroup) groups++;
    if (obj.isLight) lights++;
  });

  // ─── 2) renderer.info: 렌더링 happening (calls/triangles) ───
  // 수동 render() 후 read → last frame 의 triangle/draw count.
  renderer.render(scene, camera);
  const info = {
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    points: renderer.info.render.points,
    lines: renderer.info.render.lines,
  };

  // ─── 3) 픽셀 샘플링: render 후 readPixels → 배경 아님 픽셀 비율 ───
  const canvas = document.querySelector('canvas.engine-canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  let pixelInfo = null;
  if (gl) {
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    // 배경 #0b0d12 ≈ (11,13,18). 배경과 다른 픽셀 = engine/UI content.
    let nonBg = 0, bright = 0;
    for (let i = 0; i < buf.length; i += 4) {
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const isBg = Math.abs(r - 11) < 6 && Math.abs(g - 13) < 6 && Math.abs(b - 18) < 6;
      if (!isBg) nonBg++;
      if (r > 60 || g > 60 || b > 60) bright++;
    }
    const total = w * h;
    pixelInfo = {
      width: w, height: h,
      nonBgFraction: +(nonBg / total).toFixed(4),
      brightFraction: +(bright / total).toFixed(4),
    };
  }

  // ─── 4) engine 가시성: engine group 의 world center 를 NDC 로 projection ───
  // (engine 은 origin 부근 — crank center. camera 는 target(0,0.15,0) 봄.)
  let inView = null;
  try {
    const worldPos = new Float32Array([0, 0.15, 0]); // engine 중심 (target)
    // projectionMatrix * matrixWorldInverse → NDC
    const pv = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
    // 행렬-벡터 곱 (수동): w = pv * [x,y,z,1]
    const e = pv.elements;
    const vx = e[0] * 0 + e[1] * 0.15 + e[2] * 0 + e[3] * 1;
    const vy = e[4] * 0 + e[5] * 0.15 + e[6] * 0 + e[7] * 1;
    const vz = e[8] * 0 + e[9] * 0.15 + e[10] * 0 + e[11] * 1;
    const vw = e[12] * 0 + e[13] * 0.15 + e[14] * 0 + e[15] * 1;
    const ndcX = vx / vw, ndcY = vy / vw, ndcZ = vz / vw;
    inView = {
      ndcX: +ndcX.toFixed(3), ndcY: +ndcY.toFixed(3), ndcZ: +ndcZ.toFixed(3),
      withinFrustum: Math.abs(ndcX) <= 1 && Math.abs(ndcY) <= 1 && ndcZ >= -1 && ndcZ <= 1,
    };
  } catch (err) {
    inView = { error: err.message };
  }

  return {
    sceneStructure: { meshes, groups, lights },
    rendererInfo: info,
    pixelContent: pixelInfo,
    engineInView: inView,
    cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
  };
});

console.log('render-check 결과:', JSON.stringify(result, null, 2));

// 판정
const ok =
  result.sceneStructure && result.sceneStructure.meshes > 0 &&
  result.rendererInfo && result.rendererInfo.triangles > 0 &&
  result.pixelContent && result.pixelContent.nonBgFraction > 0.01 &&
  result.engineInView && result.engineInView.withinFrustum !== false;

console.log(`\n렌더링 검증: ${ok ? '✓ PASS (engine 렌더 + 가시)' : '✗ FAIL (확인 필요)'}`);

await browser.close();
process.exit(ok ? 0 : 1);