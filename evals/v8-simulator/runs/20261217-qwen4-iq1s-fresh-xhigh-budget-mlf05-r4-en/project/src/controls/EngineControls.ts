import * as THREE from 'three';
import type { EngineSimulation, DisplayOptions } from '../core/EngineSimulation.js';
import type { SceneManager } from '../scene/SceneManager.js';
import type { CameraController, ViewPreset } from '../scene/CameraController.js';

/** Callbacks the control panel can invoke for extra features. */
export interface ControlCallbacks {
  onScreenshot?: () => void;
  onRecordStart?: () => void;
  onRecordStop?: () => void;
  onAutoRotateToggle?: (enabled: boolean) => void;
}

/**
 * Builds and binds the right-hand control panel: engine start/stop, RPM
 * slider, slow motion, crank angle control, step, visibility toggles,
 * exploded view, cylinder focus, X-ray and section mode, camera views and
 * extension features.
 */
export class EngineControls {
  private container: HTMLElement;
  private simulation: EngineSimulation;
  private callbacks: ControlCallbacks;

  /** Local toggle state for the advanced features. */
  private exploded = false;
  private xray = false;
  private section = false;
  private focusedCylinder: number | null = null;

  /** Current display options used by the visibility toggles. */
  private displayOptions: DisplayOptions = {
    blockVisible: true,
    blockOpacity: 1,
    headsVisible: true,
    pistonsVisible: true,
    rodsVisible: true,
    crankVisible: true,
    camshaftsVisible: true,
    valvesVisible: true,
    combustionVisible: true,
  };

  constructor(
    container: HTMLElement,
    simulation: EngineSimulation,
    callbacks: ControlCallbacks = {},
  ) {
    this.container = container;
    this.simulation = simulation;
    this.callbacks = callbacks;
    this.build();
  }

  private el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  private build(): void {
    const panel = this.el('div', 'control-panel');

    // --- Engine operation section ---
    const opSection = this.el('div', 'section');
    opSection.appendChild(this.el('h3', 'section-title', '엔진 작동'));

    const startBtn = this.el('button', 'btn btn-start', '시작');
    const stopBtn = this.el('button', 'btn btn-stop active', '정지');
    startBtn.addEventListener('click', () => {
      this.simulation.start();
      startBtn.classList.add('active');
      stopBtn.classList.remove('active');
    });
    stopBtn.addEventListener('click', () => {
      this.simulation.stop();
      stopBtn.classList.add('active');
      startBtn.classList.remove('active');
    });
    const opRow = this.el('div', 'row');
    opRow.appendChild(startBtn);
    opRow.appendChild(stopBtn);
    opSection.appendChild(opRow);

    // RPM slider.
    const rpmValue = this.el('span', 'value-display', '800');
    const rpmSlider = this.el('input', 'slider', '');
    rpmSlider.type = 'range';
    rpmSlider.min = '0';
    rpmSlider.max = '8000';
    rpmSlider.step = '100';
    rpmSlider.value = '800';
    const rpmRow = this.el('div', 'row');
    rpmRow.appendChild(this.el('label', 'field-label', 'RPM (0–8,000)));'));
    rpmRow.appendChild(rpmValue);
    opSection.appendChild(rpmRow);
    opSection.appendChild(rpmSlider);
    rpmSlider.addEventListener('input', () => {
      this.simulation.setRpm(Number(rpmSlider.value));
      rpmValue.textContent = rpmSlider.value;
    });

    // Slow motion buttons.
    const slowRow = this.el('div', 'row btn-row');
    for (const ts of [0.1, 0.25, 0.5, 1]) {
      const b = this.el('button', 'btn btn-small', `${ts}x`);
      if (ts === 1) b.classList.add('active');
      b.addEventListener('click', () => {
        this.simulation.setTimeScale(ts);
        slowRow.querySelectorAll('.btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
      slowRow.appendChild(b);
    }
    opSection.appendChild(this.el('label', 'field-label', '슬로우 모션'));
    opSection.appendChild(slowRow);

    // Crank angle control + step.
    const crankValue = this.el('span', 'value-display', '0°');
    const crankSlider = this.el('input', 'slider', '');
    crankSlider.type = 'range';
    crankSlider.min = '0';
    crankSlider.max = '720';
    crankSlider.step = '1';
    crankSlider.value = '0';
    const crankRow = this.el('div', 'row');
    crankRow.appendChild(this.el('label', 'field-label', '크랭프 각도 (0–720°)'));
    crankRow.appendChild(crankValue);
    opSection.appendChild(crankRow);
    opSection.appendChild(crankSlider);
    crankSlider.addEventListener('input', () => {
      this.simulation.setCrankAngleDeg(Number(crankSlider.value));
      crankValue.textContent = `${crankSlider.value}°`;
    });

    const stepBtn = this.el('button', 'btn btn-small', '1도 스텝');
    stepBtn.addEventListener('click', () => {
      this.simulation.stepCrankAngleDeg(1);
      crankValue.textContent = `${Math.round(this.simulation.getCrankAngleDeg())}°`;
    });
    const stepRow = this.el('div', 'row btn-row');
    stepRow.appendChild(stepBtn);
    opSection.appendChild(stepRow);

    // Rotation direction indicator.
    const dirValue = this.el('span', 'value-display', '정방향 (CW)');
    const dirRow = this.el('div', 'row');
    dirRow.appendChild(this.el('label', 'field-label', '회전 방향'));
    dirRow.appendChild(dirValue);
    opSection.appendChild(dirRow);

    panel.appendChild(opSection);

    // --- Model display options section ---
    const dispSection = this.el('div', 'section');
    dispSection.appendChild(this.el('h3', 'section-title', '모델 표시 옵션'));
    const toggles: Array<[string, keyof DisplayOptions]> = [
      ['엔진 블록', 'blockVisible'],
      ['실린더 헤드', 'headsVisible'],
      ['피스톤', 'pistonsVisible'],
      ['연결 로드', 'rodsVisible'],
      ['크랭크샤프트', 'crankVisible'],
      ['캠샤프트', 'camshaftsVisible'],
      ['밸브', 'valvesVisible'],
      ['연소 이펙트', 'combustionVisible'],
    ];
    for (const [label, key] of toggles) {
      const row = this.el('div', 'row toggle-row');
      const cb = this.el('input', 'checkbox', '');
      cb.type = 'checkbox';
      cb.checked = true;
      const lbl = this.el('label', 'toggle-label', label);
      row.appendChild(cb);
      row.appendChild(lbl);
      dispSection.appendChild(row);
      cb.addEventListener('change', () => {
        this.setDisplayValue(key, cb.checked);
      });
    }

    // Block opacity slider.
    const opValue = this.el('span', 'value-display', '100%');
    const opSlider = this.el('input', 'slider', '');
    opSlider.type = 'range';
    opSlider.min = '0';
    opSlider.max = '100';
    opSlider.value = '100';
    const opacityRow = this.el('div', 'row');
    opacityRow.appendChild(this.el('label', 'field-label', '블록 투명도'));
    opacityRow.appendChild(opValue);
    dispSection.appendChild(opacityRow);
    dispSection.appendChild(opSlider);
    opSlider.addEventListener('input', () => {
      this.displayOptions.blockOpacity = Number(opSlider.value) / 100;
      this.simulation.applyDisplayOptions(this.displayOptions);
      opValue.textContent = `${opSlider.value}%`;
    });

    panel.appendChild(dispSection);

    // --- Advanced features section ---
    const advSection = this.el('div', 'section');
    advSection.appendChild(this.el('h3', 'section-title', '고급 기능'));

    const explodedBtn = this.el('button', 'btn', '분해 보기 (Exploded View)');
    explodedBtn.addEventListener('click', () => {
      this.exploded = !this.exploded;
      this.simulation.setExploded(this.exploded);
      explodedBtn.textContent = this.exploded ? '조립 보기' : '분해 보기';
    });
    advSection.appendChild(explodedBtn);

    // Cylinder focus buttons.
    const cylRow = this.el('div', 'row btn-row');
    for (let id = 1; id <= 8; id++) {
      const b = this.el('button', 'btn btn-small', `${id}`);
      b.addEventListener('click', () => {
        this.focusedCylinder = this.focusedCylinder === id ? null : id;
        this.simulation.setCylinderFocus(this.focusedCylinder);
        cylRow.querySelectorAll('.btn').forEach((x) => x.classList.remove('active'));
        if (this.focusedCylinder) b.classList.add('active');
      });
      cylRow.appendChild(b);
    }
    advSection.appendChild(this.el('label', 'field-label', '실린더 포커스'));
    advSection.appendChild(cylRow);

    const xrayBtn = this.el('button', 'btn', 'X-선 모드');
    xrayBtn.addEventListener('click', () => {
      this.xray = !this.xray;
      this.simulation.setXray(this.xray);
      xrayBtn.textContent = this.xray ? 'X-선 해제' : 'X-선 모드';
    });
    advSection.appendChild(xrayBtn);

    const sectionBtn = this.el('button', 'btn', '단면 보기 (Section View)');
    sectionBtn.addEventListener('click', () => {
      this.section = !this.section;
      this.simulation.setSection(this.section);
      sectionBtn.textContent = this.section ? '단면 해제' : '단면 보기';
    });
    advSection.appendChild(sectionBtn);

    panel.appendChild(advSection);

    // --- Camera views section ---
    const camSection = this.el('div', 'section');
    camSection.appendChild(this.el('h3', 'section-title', '카메라 뷰'));
    const views: Array<[ViewPreset, string]> = [
      ['full', '전체 엔진'],
      ['front', '정면'],
      ['side', '측면'],
      ['top', '상단'],
      ['crankshaft', '크랭크샤프트'],
      ['cylinder', '실린더 추적'],
    ];
    for (const [preset, label] of views) {
      const b = this.el('button', 'btn btn-small', label);
      b.addEventListener('click', () => {
        // The camera controller is wired in main.ts via a callback.
        this.onSetView?.(preset);
      });
      camSection.appendChild(b);
    }
    panel.appendChild(camSection);

    // --- Extension features section ---
    const extSection = this.el('div', 'section');
    extSection.appendChild(this.el('h3', 'section-title', '확장 기능'));

    const screenshotBtn = this.el('button', 'btn btn-small', '고해상도 PNG');
    screenshotBtn.addEventListener('click', () => this.callbacks.onScreenshot?.());
    extSection.appendChild(screenshotBtn);

    const recordBtn = this.el('button', 'btn btn-small', '엔진 상태 녹음');
    let recording = false;
    recordBtn.addEventListener('click', () => {
      recording = !recording;
      if (recording) this.callbacks.onRecordStart?.();
      else this.callbacks.onRecordStop?.();
      recordBtn.textContent = recording ? '녹음 정지' : '엔진 상태 녹음';
    });
    extSection.appendChild(recordBtn);

    const autoRotateBtn = this.el('button', 'btn btn-small', '360° 자동 회전');
    let autoRotate = false;
    autoRotateBtn.addEventListener('click', () => {
      autoRotate = !autoRotate;
      this.callbacks.onAutoRotateToggle?.(autoRotate);
      autoRotateBtn.textContent = autoRotate ? '자동 회전 정지' : '360° 자동 회전';
    });
    extSection.appendChild(autoRotateBtn);

    panel.appendChild(extSection);

    this.container.appendChild(panel);
  }

  /** Set a single display option and re-apply all options to the model. */
  private setDisplayValue(key: keyof DisplayOptions, value: boolean): void {
    (this.displayOptions as Record<keyof DisplayOptions, unknown>)[key] = value;
    this.simulation.applyDisplayOptions(this.displayOptions);
  }

  /** Optional callback set in main.ts to switch camera views. */
  onSetView?: (preset: ViewPreset) => void;
}