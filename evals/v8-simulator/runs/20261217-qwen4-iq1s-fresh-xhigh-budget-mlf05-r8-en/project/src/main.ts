import './style.css';
import { EngineSimulation } from './core/EngineSimulation';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineControls } from './controls/EngineControls';
import { EngineHUD } from './ui/EngineHUD';

/**
 * main.ts — 앱 bootstrap.
 *
 * - Scene, camera, lighting setup (SceneManager).
 * - Engine parts assembly (EngineBlock, Piston, ConnectingRod, Crankshaft,
 *   Camshaft, ValveAssembly, CombustionEffect).
 * - UI: 엔진 information (좌측), control panel (우측) — Korean-language.
 * - Animation loop: 물리 스텝 + 렌더링 (requestAnimationFrame).
 *
 * Spec §10 — "Objects share common engine state and use the engine's crank
 * rotation angle as the Single Source of Truth."
 */

// ---------- DOM element 생성 ----------
const app = document.getElementById('app')!;

// canvas
const canvas = document.createElement('canvas');
canvas.id = 'sim-canvas';
app.appendChild(canvas);

// 로딩 오버레이
const loadingOverlay = document.createElement('div');
loadingOverlay.id = 'loading-overlay';
loadingOverlay.textContent = '엔진 시뮬레이터 로딩 중...';
app.appendChild(loadingOverlay);

// ---------- 좌측 HUD panel ----------
const hudPanel = document.createElement('div');
hudPanel.className = 'panel';
hudPanel.id = 'hud-panel';
hudPanel.innerHTML = `
  <h2>엔진 정보 (Engine Info)</h2>
  <div class="hud-row"><span class="label">RPM</span><span class="value" id="hud-rpm-value">0 RPM</span></div>
  <div class="hud-row"><span class="label">크랭크 각도</span><span class="value" id="hud-crank-angle-value">0°</span></div>
  <div class="hud-row"><span class="label">캠 shaft 각도</span><span class="value" id="hud-camshaft-value">0°</span></div>
  <div class="hud-row"><span class="label">현재 firing cylinder</span><span class="value" id="hud-firing-cylinder-value">#1</span></div>
  <div class="hud-row"><span class="label">피어싱 순서</span><span class="value" id="hud-firing-order-value">1→8→4→3→6→5→7→2</span></div>
  <div class="hud-row"><span class="label">엔진 회전 방향</span><span class="value" id="hud-rotation-direction-value">정지</span></div>

  <div class="title" style="font-size:12px;color:#9aa4b2;margin-top:10px;">실린더 상태 (Stroke State)</div>
  <div class="stroke-grid" id="hud-stroke-diagram">
    <div class="stroke-cell" data-cyl="1">흡입</div>
    <div class="stroke-cell" data-cyl="2">압축</div>
    <div class="stroke-cell" data-cyl="3">폭발</div>
    <div class="stroke-cell" data-cyl="4">배기</div>
    <div class="stroke-cell" data-cyl="5">흡입</div>
    <div class="stroke-cell" data-cyl="6">압축</div>
    <div class="stroke-cell" data-cyl="7">폭발</div>
    <div class="stroke-cell" data-cyl="8">배기</div>
  </div>

  <div class="hud-row" style="margin-top:10px;"><span class="label">피스턴 position</span><span class="value" id="hud-piston-position-value">0 mm</span></div>
  <div class="hud-row"><span class="label">피스턴 velocity</span><span class="value" id="hud-piston-velocity-value">0 mm/s</span></div>

  <div class="hud-row" id="fps-row"><span class="label">FPS</span><span class="value" id="hud-fps-value">0 FPS</span></div>
`;
app.appendChild(hudPanel);

// ---------- 우측 control panel ----------
const controlPanel = document.createElement('div');
controlPanel.className = 'panel';
controlPanel.id = 'control-panel';
controlPanel.innerHTML = `
  <h2>엔진 컨트롤 (Engine Controls)</h2>

  <div class="ctrl-group">
    <div class="title">엔진 시작/정지</div>
    <div class="btn-row">
      <button id="start-btn">시작 (Start)</button>
      <button id="stop-btn">정지 (Stop)</button>
    </div>
  </div>

  <div class="ctrl-group">
    <div class="title">RPM (0-8,000)</div>
    <input type="range" id="rpm-slider" min="0" max="8000" value="1000" step="100" />
    <div class="range-label"><span>0</span><span class="range-value" id="rpm-value">1000 RPM</span><span>8000</span></div>
  </div>

  <div class="ctrl-group">
    <div class="title">배속 (Slow Motion)</div>
    <div class="btn-row" id="slow-motion-btns">
      <button data-ts="0.1">0.1x</button>
      <button data-ts="0.25">0.25x</button>
      <button data-ts="0.5">0.5x</button>
      <button class="active" data-ts="1">1x</button>
    </div>
  </div>

  <div class="ctrl-group">
    <div class="title">크랭크 각도 직접 control (0-720°)</div>
    <input type="range" id="crank-angle-slider" min="0" max="720" value="0" step="1" />
    <div class="range-label"><span>0°</span><span class="range-value" id="crank-angle-value">0°</span><span>720°</span></div>
  </div>

  <div class="ctrl-group">
    <div class="title">Step (1도 / 프레임)</div>
    <div class="btn-row">
      <button id="step-btn">1도 Step</button>
      <button id="frame-step-btn">프레임 Step</button>
    </div>
  </div>

  <div class="divider"></div>

  <div class="ctrl-group">
    <div class="title">모델 표시 옵션 (Model Display Options)</div>
    <label class="checkbox-row"><input type="checkbox" id="block-toggle" checked /> 엔진 블록 (Engine Block)</label>
    <label class="checkbox-row"><input type="checkbox" id="heads-toggle" checked /> 실린더 헤드 (Cylinder Heads)</label>
    <label class="checkbox-row"><input type="checkbox" id="pistons-toggle" checked /> 피스턴 (Pistons)</label>
    <label class="checkbox-row"><input type="checkbox" id="rods-toggle" checked /> 커맨드 로브 (Connecting Rods)</label>
    <label class="checkbox-row"><input type="checkbox" id="crankshaft-toggle" checked /> 크랭크 shaft (Crankshaft)</label>
    <label class="checkbox-row"><input type="checkbox" id="camshafts-toggle" checked /> 캠 shaft (Camshafts)</label>
    <label class="checkbox-row"><input type="checkbox" id="valves-toggle" checked /> 밸브 (Valves)</label>
    <label class="checkbox-row"><input type="checkbox" id="combustion-toggle" checked /> 연소 이펙트 (Combustion Effects)</label>
  </div>

  <div class="ctrl-group">
    <div class="title">엔진 블록 opacity</div>
    <input type="range" id="block-opacity-slider" min="0" max="100" value="100" step="1" />
    <div class="range-label"><span>투명 (Transparent)</span><span></span><span>불투명 (Opaque)</span></div>
  </div>

  <div class="divider"></div>

  <div class="ctrl-group">
    <div class="title">고급 기능 (Advanced Features)</div>
    <div class="btn-row">
      <button id="exploded-btn">Exploded View</button>
      <button id="xray-btn">X-ray Mode</button>
      <button id="section-btn">Section View</button>
    </div>
  </div>

  <div class="ctrl-group">
    <div class="title">실린더 Focus (Cylinder Focus)</div>
    <select id="cylinder-focus-select">
      <option value="none">해제 (None)</option>
      <option value="1">실린더 1</option>
      <option value="2">실린더 2</option>
      <option value="3">실린더 3</option>
      <option value="4">실린더 4</option>
      <option value="5">실린더 5</option>
      <option value="6">실린더 6</option>
      <option value="7">실린더 7</option>
      <option value="8">실린더 8</option>
    </select>
  </div>

  <div class="ctrl-group">
    <div class="title">카메라 뷰 (Camera Views)</div>
    <select id="camera-preset-select">
      <option value="full">전체 엔진 (Full Engine)</option>
      <option value="front">정면 (Front)</option>
      <option value="side">측면 (Side)</option>
      <option value="top">상단 (Top)</option>
      <option value="crankshaft">크랭크 shaft (Crankshaft)</option>
      <option value="cylinder_1">실린더 1 추적</option>
      <option value="cylinder_2">실린더 2 추적</option>
      <option value="cylinder_3">실린더 3 추적</option>
      <option value="cylinder_4">실린더 4 추적</option>
      <option value="cylinder_5">실린더 5 추적</option>
      <option value="cylinder_6">실린더 6 추적</option>
      <option value="cylinder_7">실린더 7 추적</option>
      <option value="cylinder_8">실린더 8 추적</option>
    </select>
  </div>

  <div class="ctrl-group">
    <div class="title">360도 자동 회전 (Auto-Rotate)</div>
    <div class="btn-row">
      <button id="auto-rotate-btn">자동 회전 (Auto Rotate)</button>
    </div>
  </div>
`;
app.appendChild(controlPanel);

// ---------- 하단 statusbar ----------
const statusbar = document.createElement('div');
statusbar.id = 'statusbar';
statusbar.innerHTML = `
  <span><span class="dot"></span>V8 엔진 시뮬레이터</span>
  <span>90° V8 · 4-stroke · 피어싱 1→8→4→3→6→5→7→2</span>
`;
app.appendChild(statusbar);

// ---------- Toast (스크린샷 알림) ----------
const toast = document.createElement('div');
toast.id = 'toast';
app.appendChild(toast);

// ---------- 엔진 시뮬레이션 ----------
const simulation = new EngineSimulation();

// ---------- SceneManager ----------
const sceneManager = new SceneManager(canvas, simulation);

// ---------- CameraController ----------
const cameraController = new CameraController(sceneManager.camera, sceneManager.renderer);

// ---------- EngineControls (UI wiring) ----------
const engineControls = new EngineControls(simulation, sceneManager, cameraController);

const controlElements: Record<string, HTMLElement> = {
  startBtn: document.getElementById('start-btn')!,
  stopBtn: document.getElementById('stop-btn')!,
  rpmSlider: document.getElementById('rpm-slider') as HTMLInputElement,
  rpmValue: document.getElementById('rpm-value')!,
  slowMotionBtns: document.getElementById('slow-motion-btns')!,
  crankAngleSlider: document.getElementById('crank-angle-slider') as HTMLInputElement,
  crankAngleValue: document.getElementById('crank-angle-value')!,
  stepBtn: document.getElementById('step-btn')!,
  frameStepBtn: document.getElementById('frame-step-btn')!,
  blockToggle: document.getElementById('block-toggle') as HTMLInputElement,
  headsToggle: document.getElementById('heads-toggle') as HTMLInputElement,
  pistonsToggle: document.getElementById('pistons-toggle') as HTMLInputElement,
  rodsToggle: document.getElementById('rods-toggle') as HTMLInputElement,
  crankshaftToggle: document.getElementById('crankshaft-toggle') as HTMLInputElement,
  camshaftsToggle: document.getElementById('camshafts-toggle') as HTMLInputElement,
  valvesToggle: document.getElementById('valves-toggle') as HTMLInputElement,
  combustionToggle: document.getElementById('combustion-toggle') as HTMLInputElement,
  blockOpacitySlider: document.getElementById('block-opacity-slider') as HTMLInputElement,
  explodedBtn: document.getElementById('exploded-btn')!,
  xrayBtn: document.getElementById('xray-btn')!,
  sectionBtn: document.getElementById('section-btn')!,
  cylinderFocusSelect: document.getElementById('cylinder-focus-select') as HTMLSelectElement,
  cameraPresetSelect: document.getElementById('camera-preset-select') as HTMLSelectElement,
  autoRotateBtn: document.getElementById('auto-rotate-btn')!,
};

engineControls.bindElements(controlElements);

// ---------- EngineHUD (HUD wiring) ----------
const engineHUD = new EngineHUD(simulation, sceneManager);
const hudElements: Record<string, HTMLElement> = {
  hudRpmValue: document.getElementById('hud-rpm-value')!,
  hudCrankAngleValue: document.getElementById('hud-crank-angle-value')!,
  hudCamshaftValue: document.getElementById('hud-camshaft-value')!,
  hudFiringCylinderValue: document.getElementById('hud-firing-cylinder-value')!,
  hudFiringOrderValue: document.getElementById('hud-firing-order-value')!,
  hudRotationDirectionValue: document.getElementById('hud-rotation-direction-value')!,
  hudStrokeDiagram: document.getElementById('hud-stroke-diagram')!,
  hudPistonPositionValue: document.getElementById('hud-piston-position-value')!,
  hudPistonVelocityValue: document.getElementById('hud-piston-velocity-value')!,
  hudFpsValue: document.getElementById('hud-fps-value')!,
};
engineHUD.bindElements(hudElements);

// ---------- Animation loop (물리 스텝 + 렌더링 + UI sync) ----------
let lastTime = performance.now();
let animationId = 0;

function animate(): void {
  const now = performance.now();
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  // 물리 스텝 (고정 타임스텝 어큐뮬레이터)
  simulation.stepPhysics(dt);

  // UI sync
  engineControls.updateUI();
  engineHUD.update();

  animationId = requestAnimationFrame(animate);
}

// ---------- 시작 ----------
sceneManager.start(); // SceneManager의 animation loop (물리 스텝 + 렌더링)
animate(); // 이 함수는 UI sync만 담당 (SceneManager와 별도 loop)

// 로딩 오버레이 제거
setTimeout(() => {
  loadingOverlay.style.opacity = '0';
  setTimeout(() => loadingOverlay.remove(), 500);
}, 100);

// ---------- 키보드 단축키 (optional) ----------
window.addEventListener('keydown', (e) => {
  switch (e.key) {
    case ' ':
      if (simulation.running) simulation.stop();
      else simulation.start(simulation.rpm || 1000);
      break;
    case 'ArrowUp':
      simulation.setRpm(Math.min(8000, simulation.rpm + 100));
      break;
    case 'ArrowDown':
      simulation.setRpm(Math.max(0, simulation.rpm - 100));
      break;
  }
});

// ---------- cleanup (beforeunload) ----------
window.addEventListener('beforeunload', () => {
  sceneManager.stop();
  cancelAnimationFrame(animationId);
  sceneManager.dispose();
  cameraController.dispose();
});