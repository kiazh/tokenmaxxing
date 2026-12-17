/**
 * main.ts
 * 엔트리 포인트: canvas 생성, EngineSimulation/SceneManager/CameraController/
 * EngineControls/EngineHUD 와의 연결, requestAnimationFrame 루프.
 *
 * 렌더링 FPS 와 물리 시간 분리 (engineSim 이 물리 누적).
 * 확장 기능 (§12): 사운드, 피어싱 order 애니메이션, 교육 모드,
 *   단계별 분해/재조립, 상태 녹음, 고해상도 PNG 스크린샷, 360° 자동 회전.
 */

import './style.css';
import * as THREE from 'three';
import { EngineSimulation } from './core/EngineSimulation';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineControls } from './controls/EngineControls';
import { EngineHUD } from './ui/EngineHUD';
import { EngineAudio } from './audio/EngineAudio';
import { PresentationMode } from './presentation/PresentationMode';
import { Recorder } from './recorder/Recorder';
import { Screenshot } from './screenshot/Screenshot';

const ROOT_ID = 'app-root';

function ensureRoot(): HTMLElement {
  let root = document.getElementById(ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = ROOT_ID;
    document.body.appendChild(root);
  }
  return root;
}

function buildLayout(root: HTMLElement): {
  canvas: HTMLCanvasElement;
  hudContainer: HTMLElement;
  controlContainer: HTMLElement;
} {
  // ─── canvas (3D viewport) ───────────────────────
  const canvas = document.createElement('canvas');
  canvas.className = 'engine-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  // ─── HUD 컨테이너 (좌측) ────────────────────────
  const hudContainer = document.createElement('div');
  hudContainer.className = 'hud-container';

  // ─── control 컨테이너 (우측) ────────────────────
  const controlContainer = document.createElement('div');
  controlContainer.className = 'control-container';

  // ─── toolbar (확장 기능 버튼들) ─────────────────
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';

  root.appendChild(canvas);
  root.appendChild(hudContainer);
  root.appendChild(controlContainer);
  root.appendChild(toolbar);

  return { canvas, hudContainer, controlContainer };
}

function buildToolbar(): HTMLElement {
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';

  // 사운드 on/off
  const soundBtn = document.createElement('button');
  soundBtn.textContent = '🔊 사운드';
  soundBtn.className = 'tool-btn';
  soundBtn.addEventListener('click', () => {
    // EngineAudio 에게 위임 (아래에서 참조)
    soundBtn.dataset.state = soundBtn.dataset.state === 'on' ? 'off' : 'on';
    soundBtn.textContent = soundBtn.dataset.state === 'on' ? '🔊 사운드 ON' : '🔇 사운드 OFF';
  });

  // 스크린샷
  const screenshotBtn = document.createElement('button');
  screenshotBtn.textContent = '📷 스크린샷 (고해상도 PNG)';
  screenshotBtn.className = 'tool-btn';

  // 녹음
  const recordBtn = document.createElement('button');
  recordBtn.textContent = '⏺ 상태 녹음';
  recordBtn.className = 'tool-btn';

  // 자동 회전 (360° presentation)
  const autoRotateBtn = document.createElement('button');
  autoRotateBtn.textContent = '↻ 360° 자동 회전';
  autoRotateBtn.className = 'tool-btn';

  // 단계별 분해/재조립
  const disassembleBtn = document.createElement('button');
  disassembleBtn.textContent = '🔧 단계별 분해';
  disassembleBtn.className = 'tool-btn';

  toolbar.appendChild(soundBtn);
  toolbar.appendChild(screenshotBtn);
  toolbar.appendChild(recordBtn);
  toolbar.appendChild(autoRotateBtn);
  toolbar.appendChild(disassembleBtn);

  return toolbar;
}

async function bootstrap(): Promise<void> {
  const root = ensureRoot();
  const layout = buildLayout(root);
  const { canvas, hudContainer, controlContainer } = layout;

  // ─── toolbar (확장 기능) ────────────────────────
  const toolbar = buildToolbar();
  root.appendChild(toolbar);

  // ─── EngineSimulation (Single Source of Truth) ──
  const engineSim = new EngineSimulation({ defaultRpm: 800, slowMotionFactor: 1 });

  // ─── SceneManager (renderer/scene/조명/어셈블리) ─
  const sceneManager = new SceneManager({ canvas, engineSim });

  // ─── CameraController (OrbitControls + 뷰 전환) ─
  const cameraController = new CameraController({
    camera: sceneManager.camera,
    canvas,
  });

  // ─── EngineHUD (좌측 정보) ──────────────────────
  const hud = new EngineHUD({ engineSim, container: hudContainer });
  hud.resetFps(performance.now());

  // ─── EngineControls (우측 패널) ─────────────────
  const controls = new EngineControls({
    engineSim,
    sceneManager,
    cameraController,
    container: controlContainer,
  });

  // ─── 확장 기능 모듈 ─────────────────────────────
  const audio = new EngineAudio(engineSim);
  const presentation = new PresentationMode(cameraController, engineSim);
  const recorder = new Recorder({ engineSim, renderer: sceneManager.renderer });
  const screenshot = new Screenshot(sceneManager.renderer);

  // ─── 디버깅/검증 expose (e2e 스크립트가 scene/renderer/camera 접근) ───
  (window as any).__engineDebug = { engineSim, sceneManager, cameraController };

  // toolbar 버튼 연결
  const soundBtn = toolbar.querySelector('.tool-btn:nth-child(1)') as HTMLButtonElement;
  const screenshotBtn = toolbar.querySelector('.tool-btn:nth-child(2)') as HTMLButtonElement;
  const recordBtn = toolbar.querySelector('.tool-btn:nth-child(3)') as HTMLButtonElement;
  const autoRotateBtn = toolbar.querySelector('.tool-btn:nth-child(4)') as HTMLButtonElement;
  const disassembleBtn = toolbar.querySelector('.tool-btn:nth-child(5)') as HTMLButtonElement;

  // 사운드 on/off
  soundBtn.addEventListener('click', () => {
    audio.setEnabled(!audio.isEnabled());
    soundBtn.textContent = audio.isEnabled() ? '🔊 사운드 ON' : '🔇 사운드 OFF';
  });

  // 스크린샷 (고해상도 PNG)
  screenshotBtn.addEventListener('click', () => {
    screenshot.capture(sceneManager.scene, sceneManager.camera);
  });

  // 상태 녹음 (MediaRecorder 지원 브라우저)
  recordBtn.addEventListener('click', () => {
    recorder.toggle();
    recordBtn.textContent = recorder.isRecording() ? '⏹ 녹음 정지' : '⏺ 상태 녹음';
  });

  // 360° 자동 회전 (presentation mode)
  autoRotateBtn.addEventListener('click', () => {
    presentation.toggle();
    autoRotateBtn.classList.toggle('active', presentation.isActive());
  });

  // 단계별 분해/재조립 애니메이션
  disassembleBtn.addEventListener('click', () => {
    engineSim.setExploded(!engineSim.exploded);
    disassembleBtn.textContent = engineSim.exploded ? '🔧 단계별 재조립' : '🔧 단계별 분해';
  });

  // ─── 초기 로딩 오버레이 제거 ─────────────────────
  // engineSim/scene/camera/HUD/controls 모두 준비 완료 시점.
  // (index.html 의 #boot-loader 는 z-index 100 으로 화면을 가리므로,
  //  이 시점에 제거해야 사용자가 UI/버튼을 클릭할 수 있음.)
  const bootLoader = document.getElementById('boot-loader');
  if (bootLoader) bootLoader.remove();

  // ─── requestAnimationFrame 루프 ─────────────────
  // 렌더링 FPS 와 물리 시간 분리: engineSim.update(dt) 만 물리 누적.
  let lastTime = performance.now();

  function animate(now: number): void {
    const dt = (now - lastTime) / 1000; // 초 단위
    lastTime = now;

    // 클램프 dt (장시간 프레임 방지)
    const clampedDt = Math.min(dt, 0.05);

    // 1) 물리/운동학 업데이트 (단일 크랭크 각도 → 모든 부품 위치)
    sceneManager.update(clampedDt);

    // 2) 카메라 전환/트랜지션 + OrbitControls
    cameraController.update(clampedDt);

    // 3) HUD 갱신 (RPM, 크랭크 각도, 캠 각도, 피어싱, FPS 등)
    hud.update(clampedDt, now);

    // 4) control panel indicator 갱신
    controls.update();

    // 5) 사운드 (크랭크 회전과 동기화 — 합성)
    audio.update();

    // 6) presentation mode (360° 자동 회전)
    presentation.update(clampedDt);

    // 7) 렌더링
    sceneManager.render();

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('Failed to bootstrap V8 engine simulator:', err);
});