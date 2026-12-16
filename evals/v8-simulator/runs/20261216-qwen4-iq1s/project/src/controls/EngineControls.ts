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

  /** 모델 표시 옵션 상태 */
  private modelOptions: Record<ModelOptionKey, boolean> = {
    block: true, head: true, piston: true, connectingRod: true,
    crankshaft: true, camshaft: true, valve: true, combustion: true,
  };

  /** Exploded View 상태 (SPEC §8: "버튼을 누르면... 분해") */
  private exploded = false;

  /** X-ray Mode 상태 (SPEC §8) */
  private xray = false;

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

  constructor(
    simulation: EngineSimulation,
    cameraController: CameraController,
    elements: ControlElements
  ) {
    this.simulation = simulation;
    this.cameraController = cameraController;
    this.elements = elements;

    this.setupUI();
  }

  /** UI 초기화 — SPEC §8 */
  private setupUI(): void {
    const el = this.elements;

    // 엔진 시작/정지 (SPEC §8: 기본 컨트롤)
    el.btnStart.addEventListener('click', () => {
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

    // Cylinder Focus (SPEC §8: "해당 피스톤/커넥팅로드 강조, 나머지 반투명")
    el.cylFocusSelect.addEventListener('change', () => {
      this.focusedCylinder = parseInt(el.cylFocusSelect.value, 10);
    });

    // 카메라 뷰 (SPEC §7: 엔진 전체/정면/측면/상단/크랭크/실린더)
    this.setupCameraViews();

    // 사운드 (SPEC §12.1: "크랭크샤프트 회전과 동기화된 엔진 사운드")
    el.btnSound.addEventListener('click', () => {
      this.soundEnabled = !this.soundEnabled;
      el.btnSound.classList.toggle('active', this.soundEnabled);
    });

    // 녹화 (SPEC §12.5: "엔진 구동 상태 녹화")
    el.btnRecord.addEventListener('click', () => {
      this.recording = !this.recording;
      el.btnRecord.classList.toggle('active', this.recording);
      el.recordStatus.textContent = this.recording ? '녹화 중...' : '대기';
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
  }

  /** 고해상도 PNG 스크린샷 (SPEC §12.6) */
  private takeScreenshot(): void {
    // canvas.toDataURL — 브라우저 지원 환경 (SPEC §12: "브라우저 지원 환경에서 정상적으로 작동")
    const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
    const dataUrl = canvas?.toDataURL('image/png');
    if (dataUrl) {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `v8-engine-${Date.now()}.png`;
      link.click();
    }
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

    // Exploded View — 부품 분해 (SPEC §8: "각자의 축을 따라 부드럽게 분해")
    // (SceneManager에서 적용 — 이 모듈은 상태만 관리)

    // X-ray / Section / Cylinder Focus — 상태 관리
    // (EngineBlock.updateOptions 등 — SceneManager에서 적용)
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
}
