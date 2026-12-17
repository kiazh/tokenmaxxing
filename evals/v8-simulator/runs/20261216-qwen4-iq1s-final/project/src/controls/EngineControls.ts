/**
 * controls/EngineControls.ts
 *
 * SPEC §8: 사용자 인터페이스 — 기본 컨트롤, 모델 표시 옵션, 고급 기능.
 * - 엔진 시작/정지, RPM 슬라이더 (0~8000), 슬로모션 (0.1x/0.25x/0.5x/1x)
 * - 크랭크 회전각 직접 조절 (0~720°), 프레임/1도 단위 Step
 * - Exploded View, Cylinder Focus, X-ray Mode, Section View
 * - 카메라 뷰 전환
 */

import { EngineSimulation } from '../core/EngineSimulation';
import { EngineBlockOptions } from '../components/EngineBlock';
import { PistonOptions } from '../components/Piston';
import { ConnectingRodOptions } from '../components/ConnectingRod';
import { CrankshaftOptions } from '../components/Crankshaft';
import { CamshaftOptions } from '../components/Camshaft';
import { ValveOptions } from '../components/ValveAssembly';
import { CombustionEffectOptions } from '../effects/CombustionEffect';
import { CameraViewName, CameraController } from '../scene/CameraController';

/** UI 요소 ID 매핑 */
export interface ControlElements {
  btnStart: HTMLElement;
  btnStop: HTMLElement;
  rpmSlider: HTMLInputElement;
  rpmValue: HTMLElement;
  slowMotionSelect: HTMLSelectElement;
  crankSlider: HTMLInputElement;
  crankValue: HTMLElement;
  btnStepFrame: HTMLElement;
  btnStepDegree: HTMLElement;
  rotationDir: HTMLElement;
  currentCyl: HTMLElement;
  modelOptionsContainer: HTMLElement;
  btnExploded: HTMLElement;
  btnXray: HTMLElement;
  btnSection: HTMLElement;
  cylFocusSelect: HTMLSelectElement;
  cameraViewsContainer: HTMLElement;
  btnSound: HTMLElement;
  btnRecord: HTMLElement;
  btnScreenshot: HTMLElement;
  btnPresentation: HTMLElement;
  recordStatus: HTMLElement;
}

/** 모델 표시 옵션 키 */
export type ModelOptionKey =
  | 'block' | 'head' | 'piston' | 'connectingRod'
  | 'crankshaft' | 'camshaft' | 'valve' | 'combustion';

/**
 * EngineControls — UI 컨트롤 및 엔진 상태 연동.
 * SPEC §8: "화면은 고급 자동차 엔진 시뮬레이터처럼 디자인"
 */
export class EngineControls {
  private simulation: EngineSimulation;
  private cameraController: CameraController;
  private elements: ControlElements;

  /** 모델 표시 옵션 상태 — all true by default */
  private modelOptions: Record<ModelOptionKey, boolean> = {
    block: true, head: true, piston: true, connectingRod: true,
    crankshaft: true, camshaft: true, valve: true, combustion: true,
  };

  /** Exploded View 상태 (SPEC §8: "버튼을 누르면... 분해") */
  private exploded = false;

  /** X-ray Mode 상태 — default true */
  private xray = true;

  /** Section View 상태 (SPEC §8: "실제 기하 절개") */
  private section = false;

  /** Cylinder Focus 상태 (SPEC §8) */
  private focusedCylinder = -1;

  /** 사운드 상태 */
  private soundEnabled = false;

  /** 녹화 상태 */
  private recording = false;

  /** 360° 자동 회전 상태 (SPEC §12.7) */
  private presentation = false;

  /** 엔진 블록 투명도 — default 0.35 */
  private blockOpacity = 0.35;

  /** Web Audio API — 합성 엔진 사운드 (SPEC §12.1) */
  private audioCtx: AudioContext | null = null;
  private soundOsc1: OscillatorNode | null = null;
  private soundOsc2: OscillatorNode | null = null;
  private soundGain: GainNode | null = null;

  /** MediaRecorder — canvas.captureStream 녹화 (SPEC §12.5) */
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: BlobPart[] = [];

  constructor(
    simulation: EngineSimulation,
    cameraController: CameraController,
    elements: ControlElements
  ) {
    this.simulation = simulation;
    this.cameraController = cameraController;
    this.elements = elements;

    this.setupUI();
    this.syncInitialUi();
  }

  /** UI 초기화 — SPEC §8 */
  private setupUI(): void {
    const el = this.elements;

    // 엔진 시작/정지 (SPEC §8: 기본 컨트롤)
    el.btnStart.addEventListener('click', () => {
      if (this.simulation.simulationOptions.rpm <= 0) {
        this.simulation.setOptions({ rpm: 1200 });
        el.rpmSlider.value = '1200';
        el.rpmValue.textContent = '1200';
      }
      this.simulation.start();
      el.btnStart.classList.add('active');
      el.btnStop.classList.remove('active');
    });

    el.btnStop.addEventListener('click', () => {
      this.simulation.stop();
      el.btnStop.classList.add('active');
      el.btnStart.classList.remove('active');
    });

    // RPM 슬라이더 (SPEC §8: 0~8000 RPM)
    el.rpmSlider.addEventListener('input', () => {
      const rpm = parseInt(el.rpmSlider.value, 10);
      this.simulation.setOptions({ rpm });
      el.rpmValue.textContent = rpm.toString();
    });

    // 슬로모션 (SPEC §8: 0.1x / 0.25x / 0.5x / 1x)
    el.slowMotionSelect.addEventListener('change', () => {
      const factor = parseFloat(el.slowMotionSelect.value);
      this.simulation.setOptions({ slowMotionFactor: factor });
    });

    // 크랭크 회전각 직접 조절 (SPEC §8: 0~720°)
    el.crankSlider.addEventListener('input', () => {
      const angle = parseInt(el.crankSlider.value, 10);
      this.simulation.setOptions({ manualCrankAngleDeg: angle });
      this.simulation.crankAngleDeg = angle;
      el.crankValue.textContent = `${angle}°`;
    });

    // Step (SPEC §8: 프레임 단위 / 1도 단위)
    el.btnStepFrame.addEventListener('click', () => {
      this.simulation.stepFrame();
    });

    el.btnStepDegree.addEventListener('click', () => {
      this.simulation.stepDegrees(1);
    });

    // Exploded View (SPEC §8: "원상복귀 시 정확한 조립 위치")
    el.btnExploded.addEventListener('click', () => {
      this.exploded = !this.exploded;
      el.btnExploded.classList.toggle('active', this.exploded);
    });

    // X-ray Mode (SPEC §8: "엔진 블록 반투명, 내부 운동 부품 불투명")
    el.btnXray.addEventListener('click', () => {
      this.xray = !this.xray;
      el.btnXray.classList.toggle('active', this.xray);
    });

    // Section View (SPEC §8: "실제 기하 절개")
    el.btnSection.addEventListener('click', () => {
      this.section = !this.section;
      el.btnSection.classList.toggle('active', this.section);
    });

    // Cylinder Focus — populate options and wire change handler (SPEC §8)
    this.setupCylFocus();

    // 카메라 뷰 (SPEC §7: 엔진 전체/정면/측면/상단/크랭크/실린더)
    this.setupCameraViews();

    // 사운드 (SPEC §12.1: "크랭크샤프트 회전과 동기화된 엔진 사운드")
    el.btnSound.addEventListener('click', () => {
      this.soundEnabled = !this.soundEnabled;
      el.btnSound.classList.toggle('active', this.soundEnabled);

      if (this.soundEnabled) {
        this.ensureAudioContext();
      } else {
        this.stopSound();
      }
    });

    // 녹화 (SPEC §12.5: "엔진 구동 상태 녹화")
    el.btnRecord.addEventListener('click', () => {
      if (this.recording) {
        this.stopRecording();
      } else {
        this.startRecording();
      }
    });

    // 고해상도 PNG 스크린샷 (SPEC §12.6)
    el.btnScreenshot.addEventListener('click', () => {
      this.takeScreenshot();
    });

    // 360° 자동 회전 (SPEC §12.7: "프레젠테이션 모드")
    el.btnPresentation.addEventListener('click', () => {
      this.presentation = !this.presentation;
      el.btnPresentation.classList.toggle('active', this.presentation);
    });

    // 모델 표시 옵션 UI 생성 (SPEC §8)
    this.setupModelOptions();
  }

  /**
   * syncInitialUi — 초기 UI 상태를 엔진 시뮬레이션과 동기화.
   * constructor에서 setupUI() 이후 호출.
   */
  private syncInitialUi(): void {
    const el = this.elements;

    // 엔진 시뮬레이션 초기 옵션 설정
    this.simulation.setOptions({
      rpm: 1200,
      slowMotionFactor: 0.1,
      running: true,
    });

    // RPM 슬라이더/값 UI 동기화
    el.rpmSlider.value = '1200';
    el.rpmValue.textContent = '1200';

    // 슬로모션 select 동기화
    el.slowMotionSelect.value = '0.1';

    // 블록 투명도 slider 동기화 (setupModelOptions에서 생성된 slider)
    const opacitySlider = document.getElementById('block-opacity-slider') as HTMLInputElement | null;
    if (opacitySlider) {
      opacitySlider.value = '0.35';
    }

    // 시작/정지 버튼 active 상태
    el.btnStart.classList.add('active');
    el.btnStop.classList.remove('active');

    // X-ray 버튼 active 상태 (기본 true)
    el.btnXray.classList.add('active');

    // 크랭크 slider/value 초기화
    el.crankSlider.value = '0';
    el.crankValue.textContent = '0°';
  }

  /** Cylinder Focus options and change handler (SPEC §8) */
  private setupCylFocus(): void {
    const sel = this.elements.cylFocusSelect;

    // Create option elements if missing
    if (!sel.querySelector('option[value="-1"]')) {
      const noneOpt = document.createElement('option');
      noneOpt.value = '-1';
      noneOpt.textContent = '없음';
      sel.appendChild(noneOpt);
    }

    for (let i = 1; i <= 8; i++) {
      if (!sel.querySelector(`option[value="${i}"]`)) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `실린더 ${i}`;
        sel.appendChild(opt);
      }
    }

    sel.addEventListener('change', () => {
      this.focusedCylinder = parseInt(sel.value, 10);
      if (this.focusedCylinder >= 1) {
        this.cameraController.setView('cylinder', this.focusedCylinder);
      }
    });
  }

  /** 카메라 뷰 버튼 생성 (SPEC §7) */
  private setupCameraViews(): void {
    const views: Array<{ name: CameraViewName; label: string }> = [
      { name: 'full', label: '엔진 전체' },
      { name: 'front', label: '정면' },
      { name: 'side', label: '측면' },
      { name: 'top', label: '상단' },
      { name: 'crank', label: '크랭크 확대' },
    ];

    for (const view of views) {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = view.label;
      btn.addEventListener('click', () => {
        this.cameraController.setView(view.name);
      });
      this.elements.cameraViewsContainer.appendChild(btn);
    }

    // Cylinder tracking button (SPEC §7: 실린더 추적)
    const cylBtn = document.createElement('button');
    cylBtn.className = 'btn';
    cylBtn.textContent = '실린더 추적';
    cylBtn.addEventListener('click', () => {
      const cyl = this.focusedCylinder >= 1 ? this.focusedCylinder : 1;
      this.cameraController.setView('cylinder', cyl);
    });
    this.elements.cameraViewsContainer.appendChild(cylBtn);
  }

  /** 모델 표시 옵션 UI (SPEC §8: 블록/헤드/피스톤/로드/크랭크/캠/밸브/연소) */
  private setupModelOptions(): void {
    const options: Array<{ key: ModelOptionKey; label: string }> = [
      { key: 'block', label: '엔진 블록' },
      { key: 'head', label: '실린더 헤드' },
      { key: 'piston', label: '피스톤' },
      { key: 'connectingRod', label: '커넥팅로드' },
      { key: 'crankshaft', label: '크랭크샤프트' },
      { key: 'camshaft', label: '캠샤프트' },
      { key: 'valve', label: '밸브' },
      { key: 'combustion', label: '연소 시각 효과' },
    ];

    for (const opt of options) {
      const row = document.createElement('div');
      row.className = 'option-row';

      const label = document.createElement('label');
      label.textContent = opt.label;
      label.htmlFor = `opt-${opt.key}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `opt-${opt.key}`;
      checkbox.checked = this.modelOptions[opt.key];
      checkbox.addEventListener('change', () => {
        this.modelOptions[opt.key] = checkbox.checked;
      });

      row.appendChild(label);
      row.appendChild(checkbox);
      this.elements.modelOptionsContainer.appendChild(row);
    }

    // Engine block opacity slider (SPEC §8: X-ray와 연동)
    const opacityRow = document.createElement('div');
    opacityRow.className = 'option-row';

    const opacityLabel = document.createElement('label');
    opacityLabel.textContent = '엔진 블록 투명도';
    opacityLabel.htmlFor = 'block-opacity-slider';

    const opacitySlider = document.createElement('input');
    opacitySlider.type = 'range';
    opacitySlider.className = 'block-opacity-slider';
    opacitySlider.id = 'block-opacity-slider';
    opacitySlider.min = '0.15';
    opacitySlider.max = '1';
    opacitySlider.step = '0.05';
    opacitySlider.value = String(this.blockOpacity);

    opacitySlider.addEventListener('input', () => {
      this.blockOpacity = parseFloat(opacitySlider.value);
    });

    opacityRow.appendChild(opacityLabel);
    opacityRow.appendChild(opacitySlider);
    this.elements.modelOptionsContainer.appendChild(opacityRow);
  }

  /**
   * Lazily create AudioContext and start oscillators (SPEC §12.1).
   * Synthesized engine sound — not recorded audio.
   */
  private ensureAudioContext(): void {
    if (this.audioCtx) return;

    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;

      this.audioCtx = new Ctx();

      // Low-frequency oscillator for engine rumble
      this.soundOsc1 = this.audioCtx.createOscillator();
      this.soundOsc1.type = 'sawtooth';

      // Secondary harmonic oscillator
      this.soundOsc2 = this.audioCtx.createOscillator();
      this.soundOsc2.type = 'square';

      // Gain node for volume control
      this.soundGain = this.audioCtx.createGain();
      this.soundGain.gain.value = 0;

      this.soundOsc1.connect(this.soundGain);
      this.soundOsc2.connect(this.soundGain);
      this.soundGain.connect(this.audioCtx.destination);

      this.soundOsc1.start();
      this.soundOsc2.start();
    } catch {
      // AudioContext unavailable — gracefully degrade
      this.audioCtx = null;
    }
  }

  /** Stop and disconnect sound oscillators (SPEC §12.1) */
  private stopSound(): void {
    if (!this.audioCtx) return;

    try {
      if (this.soundGain) {
        this.soundGain.gain.value = 0;
      }
      if (this.soundOsc1) {
        this.soundOsc1.stop(this.audioCtx.currentTime + 0.05);
      }
      if (this.soundOsc2) {
        this.soundOsc2.stop(this.audioCtx.currentTime + 0.05);
      }
    } catch {
      // Already stopped or disconnected
    }

    try {
      this.soundOsc1?.disconnect();
      this.soundOsc2?.disconnect();
      this.soundGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    this.soundOsc1 = null;
    this.soundOsc2 = null;
    this.soundGain = null;
  }

  /**
   * Update sound parameters each frame (SPEC §12.1).
   * Frequency scaled by RPM, gain scaled by RPM and running state.
   */
  private updateSound(): void {
    if (!this.audioCtx || !this.soundOsc1 || !this.soundOsc2 || !this.soundGain) return;

    const rpm = this.simulation.simulationOptions?.rpm ?? 0;
    const isRunning = !!this.simulation.simulationOptions?.running;

    // Base frequency: 30 Hz at idle, up to ~150 Hz at redline
    const baseFreq = 30 + (rpm / 8000) * 120;

    // Harmonic frequencies based on firing order harmonics
    const harm1 = baseFreq * 1.5;
    const harm2 = baseFreq * 2.5;

    this.soundOsc1.frequency.setValueAtTime(baseFreq, this.audioCtx.currentTime);
    this.soundOsc2.frequency.setValueAtTime(harm1, this.audioCtx.currentTime);

    // Gain: scaled by RPM, zero when stopped
    const targetGain = isRunning ? Math.min(0.3, (rpm / 8000) * 0.3 + 0.05) : 0;
    this.soundGain.gain.setTargetAtTime(targetGain, this.audioCtx.currentTime, 0.05);
  }

  /**
   * Start canvas recording with MediaRecorder (SPEC §12.5).
   * Uses canvas.captureStream(30) + video/webm if supported.
   */
  private startRecording(): void {
    const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    try {
      const stream = canvas.captureStream(30);

      // Choose supported MIME type
      let mimeType = 'video/webm;codecs=vp9';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : '';
      }

      this.mediaRecorder = new MediaRecorder(stream, { mimeType });
      this.recordedChunks = [];

      this.mediaRecorder.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      this.mediaRecorder.start(1000);
      this.recording = true;
      this.elements.btnRecord.classList.add('active');
      this.elements.recordStatus.textContent = '녹화 중...';
    } catch {
      // MediaRecorder or captureStream unavailable
      this.mediaRecorder = null;
      this.recording = false;
      this.elements.btnRecord.classList.remove('active');
      this.elements.recordStatus.textContent = '대기';
    }
  }

  /** Stop recording and download webm blob (SPEC §12.5) */
  private stopRecording(): void {
    if (!this.mediaRecorder) return;

    try {
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `v8-engine-${Date.now()}.webm`;
        link.click();
        URL.revokeObjectURL(url);

        this.recordedChunks = [];
      };

      this.mediaRecorder.stop();
    } catch {
      // Already stopped or error
    }

    this.mediaRecorder = null;
    this.recording = false;
    this.elements.btnRecord.classList.remove('active');
    this.elements.recordStatus.textContent = '중지됨';
  }

  /** 고해상도 PNG 스크린샷 (SPEC §12.6) */
  private takeScreenshot(): void {
    const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    let dataUrl: string | undefined;
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch {
      // Canvas tainted or unavailable
      this.elements.recordStatus.textContent = '스크린샷 실패';
      return;
    }

    if (!dataUrl || dataUrl === 'data:image/png;base64,') {
      this.elements.recordStatus.textContent = '스크린샷 실패';
      return;
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `v8-engine-${Date.now()}.png`;
    link.click();
  }

  /**
   * 매 프레임 업데이트 — UI 상태와 엔진 상태 연동.
   * @param nowMs 현재 시간 (ms)
   */
  update(nowMs: number): void {
    const el = this.elements;

    // 크랭크 각도 표시 (SPEC §9: "현재 크랭크 회전각 표시")
    const crankAngle = this.simulation.crankAngleDeg;
    el.crankValue.textContent = `${Math.floor(crankAngle)}°`;
    el.crankSlider.value = Math.floor(crankAngle).toString();

    // 현재 점화 실린더 (SPEC §9: "현재 점화 실린더 표시")
    const firingCyl = this.getCurrentFiringCylinder();
    el.currentCyl.textContent = firingCyl >= 0 ? `#${firingCyl}` : '-';

    // 회전 방향 (SPEC §8: "엔진 회전 방향 표시")
    el.rotationDir.textContent = this.simulation.rotationDirection ? '정방향 (CW)' : '역방향 (CCW)';

    // 사운드 업데이트 (SPEC §12.1)
    if (this.soundEnabled) {
      this.updateSound();
    }
  }

  /** 현재 점화 실린더 계산 (SPEC §9: "점화 순서") */
  private getCurrentFiringCylinder(): number {
    const cycleAngle = this.simulation.crankAngleDeg;
    // 점화 순서 1→8→4→3→6→5→7→2 — 각 점화 시점 (0/90/180/.../630)
    const rel = ((cycleAngle % 720) + 720) % 720;
    const idx = Math.floor(rel / 90) % 8;
    // FIRING_ORDER: [1, 8, 4, 3, 6, 5, 7, 2]
    return [1, 8, 4, 3, 6, 5, 7, 2][idx];
  }

  /** Exploded View 상태 */
  getExploded(): boolean { return this.exploded; }

  /** X-ray 상태 */
  getXray(): boolean { return this.xray; }

  /** Section 상태 */
  getSection(): boolean { return this.section; }

  /** Cylinder Focus 상태 */
  getFocusedCylinder(): number { return this.focusedCylinder; }

  /** 모델 표시 옵션 */
  getModelOptions(): Record<ModelOptionKey, boolean> { return { ...this.modelOptions }; }

  /** 사운드 상태 */
  getSoundEnabled(): boolean { return this.soundEnabled; }

  /** 녹화 상태 */
  getRecording(): boolean { return this.recording; }

  /** Presentation 상태 */
  getPresentation(): boolean { return this.presentation; }

  /** 엔진 블록 투명도 (SPEC §8: X-ray와 연동) */
  getBlockOpacity(): number { return this.blockOpacity; }
}