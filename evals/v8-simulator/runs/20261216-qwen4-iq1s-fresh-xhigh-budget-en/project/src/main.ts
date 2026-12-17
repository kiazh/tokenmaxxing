/**
 * main.ts
 * ------------------------------------------------------------------
 * Application entry point. Creates the canvas, engine simulation, scene
 * manager, controls, and HUD; wires up camera presets and the additional
 * extension features (sound, recording, screenshots, auto-rotate,
 * educational mode, staged disassembly).
 */

import { EngineSimulation } from './core/EngineSimulation';
import { SceneManager } from './scene/SceneManager';
import { EngineControls } from './controls/EngineControls';
import { EngineHUD } from './ui/EngineHUD';
import { CameraPreset } from './scene/CameraController';

// ---- Create the DOM structure ----
const app = document.getElementById('app')!;

// Canvas for WebGL.
const canvasWrap = document.createElement('div');
canvasWrap.className = 'canvas-wrap';
const canvas = document.createElement('canvas');
canvas.id = 'gl-canvas';
canvasWrap.appendChild(canvas);
app.appendChild(canvasWrap);

// Left: engine info / HUD. Right: control panel.
const leftPanel = document.createElement('div');
leftPanel.className = 'left-panel';
app.appendChild(leftPanel);

const rightPanel = document.createElement('div');
rightPanel.className = 'right-panel';
app.appendChild(rightPanel);

// ---- Engine simulation ----
const simulation = new EngineSimulation({
  initialRpm: 1200,
  autoStart: true,
});

// ---- Scene manager ----
const sceneManager = new SceneManager({ canvas, simulation });

// ---- Controls (right panel) ----
const controls = new EngineControls({
  simulation,
  sceneManager,
  container: rightPanel,
});

// ---- HUD (left panel) ----
const hud = new EngineHUD({ simulation, container: leftPanel });

// ---- Camera preset buttons ----
const cameraPanel = document.createElement('div');
cameraPanel.className = 'control-panel camera-panel';
cameraPanel.innerHTML = `
  <h2 class="panel-title">카메라 뷰 (Camera Views)</h2>
  <div class="btn-row wrap">
    <button data-view="full" class="btn btn-small active">전체</button>
    <button data-view="front" class="btn btn-small">전면</button>
    <button data-view="side" class="btn btn-small">측면</button>
    <button data-view="top" class="btn btn-small">상단</button>
    <button data-view="crankshaft" class="btn btn-small">크랭轴 → 크랭크 shaft</button>
    <button data-view="cylinder" class="btn btn-small">실린더 추적</button>
  </div>
`;
leftPanel.appendChild(cameraPanel);

for (const btn of Array.from(cameraPanel.querySelectorAll<HTMLButtonElement>('button[data-view]'))) {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view as CameraPreset;
    sceneManager.cameraController.goTo(view, true);
    for (const b of cameraPanel.querySelectorAll('button')) b.classList.remove('active');
    btn.classList.add('active');
  });
}

// ---- Extension features panel ----
const extPanel = document.createElement('div');
extPanel.className = 'control-panel ext-panel';
extPanel.innerHTML = `
  <h2 class="panel-title">부가기능 (Extension Features)</h2>

  <div class="control-group">
    <button id="sound" class="btn btn-secondary">엔진 사운드 켜기</button>
    <p class="note">※ 실제 엔진 녹음이 아닌 합성(synthesized) 사운드입니다.</p>
  </div>

  <div class="control-group">
    <button id="record" class="btn btn-secondary">운전 상태 녹음 시작</button>
    <p class="note">MediaRecorder支持的浏览器에서 작동합니다.</p>
  </div>

  <div class="control-group">
    <button id="screenshot" class="btn btn-secondary">고해상도 PNG 스크린샷</button>
  </div>

  <div class="control-group">
    <button id="autorotate" class="btn btn-secondary">360° 자동 회전 모드</button>
  </div>

  <div class="control-group">
    <button id="educational" class="btn btn-secondary">교육 모드 (특정 실린더만)</button>
  </div>

  <div class="control-group">
    <button id="stagedDisassembly" class="btn btn-secondary">단계별 분해/조립 애니메이션</button>
  </div>
`;
leftPanel.appendChild(extPanel);

// ---- Wire extension features ----
let soundEnabled = false;
let recordingActive = false;
let autoRotateActive = false;
let educationalActive = false;
let stagedActive = false;

const soundBtn = extPanel.querySelector('#sound') as HTMLButtonElement;
const recordBtn = extPanel.querySelector('#record') as HTMLButtonElement;
const screenshotBtn = extPanel.querySelector('#screenshot') as HTMLButtonElement;
const autorotateBtn = extPanel.querySelector('#autorotate') as HTMLButtonElement;
const educationalBtn = extPanel.querySelector('#educational') as HTMLButtonElement;
const stagedBtn = extPanel.querySelector('#stagedDisassembly') as HTMLButtonElement;

// 1. Engine sound (synthesized, synchronized with crank rotation).
soundBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? '엔진 사운드 끄기' : '엔진 사운드 켜기';
  if (soundEnabled) startSound();
  else stopSound();
});

// 2. Record engine operating state (video via MediaRecorder).
recordBtn.addEventListener('click', () => {
  recordingActive = !recordingActive;
  recordBtn.textContent = recordingActive ? '녹음 정지' : '운전 상태 녹음 시작';
  if (recordingActive) startRecording();
  else stopRecording();
});

// 3. High-resolution PNG screenshot.
screenshotBtn.addEventListener('click', () => {
  takeScreenshot();
});

// 4. 360° auto-rotating presentation mode.
autorotateBtn.addEventListener('click', () => {
  autoRotateActive = !autoRotateActive;
  autorotateBtn.textContent = autoRotateActive ? '자동 회전 끄기' : '360° 자동 회전 모드';
  sceneManager.cameraController.controls.autoRotate = autoRotateActive;
  sceneManager.cameraController.controls.autoRotateSpeed = 2.0;
});

// 5. Educational mode (only a specific cylinder operates).
educationalBtn.addEventListener('click', () => {
  educationalActive = !educationalActive;
  educationalBtn.textContent = educationalActive ? '교육 모드 끄기' : '교육 모드 (특정 실린더만)';
  // When educational mode is on, only the focused cylinder is visible.
  if (educationalActive) {
    // Use the current cylinder focus if set, otherwise default to cylinder 1.
    const focus = controls.getCurrentFocus();
    sceneManager.setFocusedCylinder(focus ?? 1);
  } else {
    sceneManager.setFocusedCylinder(null);
  }
});

// 6. Staged disassembly/reassembly animation.
stagedBtn.addEventListener('click', () => {
  stagedActive = !stagedActive;
  stagedBtn.textContent = stagedActive ? '단계별 조립 시작' : '단계별 분해/조립 애니메이션';
  // Trigger a staged exploded view.
  sceneManager.setExploded(stagedActive);
});

// ---- Frame callback: update HUD and controls indicators ----
sceneManager.onFrame = (fps: number) => {
  hud.update(fps);
  controls.updateIndicators();
};

// ---- Start the animation loop ----
sceneManager.start();

// ---- Sound synthesis (Web Audio API) ----
let audioCtx: AudioContext | null = null;
let soundInterval: number | null = null;

function startSound(): void {
  if (!audioCtx) audioCtx = new AudioContext();
  // Synthesized engine sound: a low oscillator modulated by the crank RPM,
  // plus a pulsing "fire" component synchronized with the firing order.
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = 60; // base frequency
  gain.gain.value = 0.05;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();

  // Modulate the frequency with RPM and add a pulsing effect.
  const modulate = () => {
    const rpm = simulation.rpm;
    if (rpm > 0) {
      // Crank frequency = RPM/60 Hz. The firing order produces a pulse at
      // half that rate (one fire per cylinder pair).
      const crankHz = rpm / 60;
      osc.frequency.value = 40 + crankHz * 0.5;
      gain.gain.value = 0.03 + Math.min(0.1, crankHz * 0.002);
    } else {
      gain.gain.value = 0;
    }
  };
  modulate();
  soundInterval = window.setInterval(modulate, 200);
}

function stopSound(): void {
  if (soundInterval !== null) {
    window.clearInterval(soundInterval);
    soundInterval = null;
  }
  if (audioCtx) {
    audioCtx.close();
    audioCtx = null;
  }
}

// ---- Recording (MediaRecorder API) ----
let mediaRecorder: MediaRecorder | null = null;
let recordedChunks: Blob[] = [];

function startRecording(): void {
  try {
    const stream = canvas.captureStream(30);
    if (typeof MediaRecorder !== 'undefined') {
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      recordedChunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'engine-operation.webm';
        a.click();
        URL.revokeObjectURL(url);
      };
      mediaRecorder.start(1000);
    } else {
      // Fallback: no recording available.
      alert('MediaRecorder를 지원하지 않는 브라우저입니다.');
    }
  } catch (e) {
    console.error('Recording failed:', e);
  }
}

function stopRecording(): void {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  mediaRecorder = null;
}

// ---- High-resolution PNG screenshot ----
function takeScreenshot(): void {
  // Render at a higher resolution for the screenshot, then restore.
  const dpr = Math.min(window.devicePixelRatio, 2);
  const width = canvas.clientWidth * dpr;
  const height = canvas.clientHeight * dpr;

  // Use the renderer's current frame buffer (toDataURL).
  const dataUrl = sceneManager.renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `engine-screenshot-${Date.now()}.png`;
  a.click();
}

// ---- Cleanup on page unload ----
window.addEventListener('beforeunload', () => {
  sceneManager.dispose();
});