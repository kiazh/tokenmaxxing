/**
 * EngineControls.ts
 * 우측 control panel: 엔진 시작/정지, RPM slider, slow motion,
 * 크랭크 각도 직접 제어, step, 회전 방향/피어싱 indicator,
 * 모델 표시 옵션 (show/hide + opacity), 고급 기능 (exploded/focus/xray/section).
 *
 * HTML/CSS 기반 한국어 UI. EngineSimulation 의 Single Source of Truth 에 연결.
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { SceneManager } from '../scene/SceneManager';
import { CameraController, ViewName } from '../scene/CameraController';
import { CYLINDERS } from '../core/EngineKinematics';

export interface EngineControlsOptions {
  engineSim: EngineSimulation;
  sceneManager: SceneManager;
  cameraController: CameraController;
  container: HTMLElement;
}

export class EngineControls {
  private engineSim: EngineSimulation;
  private sceneManager: SceneManager;
  private cameraController: CameraController;
  private container: HTMLElement;
  private panel: HTMLElement;

  // indicator DOM references
  private rpmDisplay: HTMLElement | null = null;
  private crankAngleDisplay: HTMLElement | null = null;
  private firingCylinderDisplay: HTMLElement | null = null;
  private directionIndicator: HTMLElement | null = null;

  constructor(options: EngineControlsOptions) {
    this.engineSim = options.engineSim;
    this.sceneManager = options.sceneManager;
    this.cameraController = options.cameraController;
    this.container = options.container;

    this.panel = document.createElement('div');
    this.panel.className = 'control-panel';
    this.buildPanel();
    this.container.appendChild(this.panel);
  }

  private buildPanel(): void {
    const p = this.panel;

    // ─── 타이틀 ───────────────────────────────────
    const title = document.createElement('h2');
    title.textContent = '엔진 제어 패널';
    title.className = 'panel-title';
    p.appendChild(title);

    // ─── Section 1: 엔진 기본 제어 ────────────────
    this.buildEngineControlSection(p);
    // ─── Section 2: 모델 표시 옵션 ────────────────
    this.buildDisplaySection(p);
    // ─── Section 3: 고급 기능 ─────────────────────
    this.buildAdvancedSection(p);
    // ─── Section 4: 카메라 뷰 ─────────────────────
    this.buildCameraSection(p);
  }

  private buildEngineControlSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'control-section';
    const heading = document.createElement('h3');
    heading.textContent = '엔진 기본 제어';
    section.appendChild(heading);

    // 시작/정지 button — 초기 상태 반영 (running=true → "정지", false → "시작")
    const startStopBtn = document.createElement('button');
    const initiallyRunning = this.engineSim.running;
    startStopBtn.textContent = initiallyRunning ? '정지' : '시작';
    startStopBtn.className = initiallyRunning ? 'btn btn-danger' : 'btn btn-primary';
    startStopBtn.addEventListener('click', () => {
      const running = this.engineSim.toggleRunning();
      startStopBtn.textContent = running ? '정지' : '시작';
      startStopBtn.className = running ? 'btn btn-danger' : 'btn btn-primary';
    });
    section.appendChild(startStopBtn);

    // RPM slider (0-8000)
    const rpmLabel = document.createElement('label');
    rpmLabel.textContent = 'RPM (0–8,000)';
    section.appendChild(rpmLabel);

    const rpmSlider = document.createElement('input');
    rpmSlider.type = 'range';
    rpmSlider.min = '0';
    rpmSlider.max = '8000';
    rpmSlider.step = '100';
    rpmSlider.value = String(this.engineSim.targetRpm);
    rpmSlider.className = 'slider';
    rpmSlider.addEventListener('input', () => {
      this.engineSim.setTargetRpm(Number(rpmSlider.value));
    });
    section.appendChild(rpmSlider);

    const rpmValue = document.createElement('span');
    rpmValue.className = 'value-display';
    rpmValue.textContent = `${this.engineSim.targetRpm} RPM`;
    section.appendChild(rpmValue);
    this.rpmDisplay = rpmValue;

    // slow motion (0.1x/0.25x/0.5x/1x)
    const smLabel = document.createElement('label');
    smLabel.textContent = '배속 (Slow Motion)';
    section.appendChild(smLabel);

    const smGroup = document.createElement('div');
    smGroup.className = 'btn-group';
    for (const factor of [0.1, 0.25, 0.5, 1]) {
      const btn = document.createElement('button');
      btn.textContent = `${factor}x`;
      btn.className = 'btn btn-small';
      if (factor === 1) btn.classList.add('active');
      btn.addEventListener('click', () => {
        this.engineSim.setSlowMotionFactor(factor);
        smGroup.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
      smGroup.appendChild(btn);
    }
    section.appendChild(smGroup);

    // 크랭크 각도 직접 제어 (0-720°)
    const crankLabel = document.createElement('label');
    crankLabel.textContent = '크랭크 각도 (0–720°)';
    section.appendChild(crankLabel);

    const crankSlider = document.createElement('input');
    crankSlider.type = 'range';
    crankSlider.min = '0';
    crankSlider.max = '720';
    crankSlider.step = '1';
    crankSlider.value = '0';
    crankSlider.className = 'slider';
    crankSlider.addEventListener('input', () => {
      const deg = Number(crankSlider.value);
      this.engineSim.setCrankAngle((deg * Math.PI) / 180);
    });
    section.appendChild(crankSlider);

    const crankValue = document.createElement('span');
    crankValue.className = 'value-display';
    crankValue.textContent = '0°';
    section.appendChild(crankValue);
    this.crankAngleDisplay = crankValue;

    // step (frame-by-frame / 1-degree)
    const stepLabel = document.createElement('label');
    stepLabel.textContent = '단계 (Step) — 1°';
    section.appendChild(stepLabel);

    const stepGroup = document.createElement('div');
    stepGroup.className = 'btn-group';
    const stepBackBtn = document.createElement('button');
    stepBackBtn.textContent = '◀ 1°';
    stepBackBtn.className = 'btn btn-small';
    stepBackBtn.addEventListener('click', () => this.engineSim.stepBack());
    stepGroup.appendChild(stepBackBtn);

    const stepFwdBtn = document.createElement('button');
    stepFwdBtn.textContent = '1° ▶';
    stepFwdBtn.className = 'btn btn-small';
    stepFwdBtn.addEventListener('click', () => this.engineSim.step());
    stepGroup.appendChild(stepFwdBtn);

    const stepModeBtn = document.createElement('button');
    stepModeBtn.textContent = '단계 모드';
    stepModeBtn.className = 'btn btn-small';
    stepModeBtn.addEventListener('click', () => {
      this.engineSim.setStepMode(!this.engineSim.stepMode);
      stepModeBtn.classList.toggle('active', this.engineSim.stepMode);
    });
    stepGroup.appendChild(stepModeBtn);
    section.appendChild(stepGroup);

    // 회전 방향 indicator
    const dirLabel = document.createElement('label');
    dirLabel.textContent = '회전 방향';
    section.appendChild(dirLabel);
    const dirIndicator = document.createElement('span');
    dirIndicator.className = 'indicator';
    dirIndicator.textContent = '정지';
    section.appendChild(dirIndicator);
    this.directionIndicator = dirIndicator;

    // 피어싱 cylinder indicator
    const firingLabel = document.createElement('label');
    firingLabel.textContent = '현재 피어싱 실린드';
    section.appendChild(firingLabel);
    const firingDisplay = document.createElement('span');
    firingDisplay.className = 'indicator indicator-firing';
    firingDisplay.textContent = '—';
    section.appendChild(firingDisplay);
    this.firingCylinderDisplay = firingDisplay;

    parent.appendChild(section);
  }

  private buildDisplaySection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'control-section';
    const heading = document.createElement('h3');
    heading.textContent = '모델 표시 옵션';
    section.appendChild(heading);

    // show/hide toggles (checkboxes)
    const toggles: Array<{ label: string; target: string }> = [
      { label: '엔진 블록', target: 'block' },
      { label: '실린드 헤드', target: 'heads' },
      { label: '피스톤', target: 'pistons' },
      { label: '커넥팅 로드', target: 'rods' },
      { label: '크랭크 shaft', target: 'crankshaft' },
      { label: '캠 shaft', target: 'camshafts' },
      { label: '밸브', target: 'valves' },
      { label: '연소 이펙트', target: 'combustion' },
    ];

    for (const t of toggles) {
      const row = document.createElement('div');
      row.className = 'toggle-row';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      checkbox.className = 'checkbox';
      checkbox.addEventListener('change', () => {
        this.applyVisibility(t.target, checkbox.checked);
      });

      const label = document.createElement('label');
      label.textContent = t.label;
      label.appendChild(checkbox);

      row.appendChild(label);
      section.appendChild(row);
    }

    // engine block opacity slider
    const opacityLabel = document.createElement('label');
    opacityLabel.textContent = '엔진 블록 opacity';
    section.appendChild(opacityLabel);

    const opacitySlider = document.createElement('input');
    opacitySlider.type = 'range';
    opacitySlider.min = '0';
    opacitySlider.max = '1';
    opacitySlider.step = '0.05';
    opacitySlider.value = '1';
    opacitySlider.className = 'slider';
    opacitySlider.addEventListener('input', () => {
      this.sceneManager.block.setOpacity(Number(opacitySlider.value));
    });
    section.appendChild(opacitySlider);

    parent.appendChild(section);
  }

  private buildAdvancedSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'control-section';
    const heading = document.createElement('h3');
    heading.textContent = '고급 기능';
    section.appendChild(heading);

    // exploded view button
    const explodeBtn = document.createElement('button');
    explodeBtn.textContent = '분해 (Exploded View)';
    explodeBtn.className = 'btn btn-wide';
    explodeBtn.addEventListener('click', () => {
      this.engineSim.toggleExploded();
      explodeBtn.classList.toggle('active', this.engineSim.exploded);
      explodeBtn.textContent = this.engineSim.exploded ? '조립 (Reassemble)' : '분해 (Exploded View)';
    });
    section.appendChild(explodeBtn);

    // cylinder focus (select 1-8)
    const focusLabel = document.createElement('label');
    focusLabel.textContent = '실린드 포커스 (Cylinder Focus)';
    section.appendChild(focusLabel);

    const focusGroup = document.createElement('div');
    focusGroup.className = 'btn-group';
    for (let i = 1; i <= 8; i++) {
      const btn = document.createElement('button');
      btn.textContent = String(i);
      btn.className = 'btn btn-small';
      btn.addEventListener('click', () => {
        this.engineSim.setCylinderFocus(this.engineSim.cylinderFocus === i ? null : i);
        focusGroup.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        if (this.engineSim.cylinderFocus === i) btn.classList.add('active');
      });
      focusGroup.appendChild(btn);
    }
    section.appendChild(focusGroup);

    // x-ray mode button
    const xrayBtn = document.createElement('button');
    xrayBtn.textContent = 'X-ray 모드';
    xrayBtn.className = 'btn btn-wide';
    xrayBtn.addEventListener('click', () => {
      this.engineSim.toggleXray();
      xrayBtn.classList.toggle('active', this.engineSim.xray);
    });
    section.appendChild(xrayBtn);

    // section view button
    const sectionBtn = document.createElement('button');
    sectionBtn.textContent = '단면 (Section View)';
    sectionBtn.className = 'btn btn-wide';
    sectionBtn.addEventListener('click', () => {
      this.engineSim.toggleSection();
      sectionBtn.classList.toggle('active', this.engineSim.section);
    });
    section.appendChild(sectionBtn);

    parent.appendChild(section);
  }

  private buildCameraSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'control-section';
    const heading = document.createElement('h3');
    heading.textContent = '카메라 뷰';
    section.appendChild(heading);

    const views: Array<{ label: string; view: ViewName }> = [
      { label: '전체', view: 'full' },
      { label: '전면', view: 'front' },
      { label: '측면', view: 'side' },
      { label: '상단', view: 'top' },
      { label: '크랭크', view: 'crankshaft' },
    ];

    for (const v of views) {
      const btn = document.createElement('button');
      btn.textContent = v.label;
      btn.className = 'btn btn-small';
      btn.addEventListener('click', () => {
        this.cameraController.setView(v.view);
      });
      section.appendChild(btn);
    }

    parent.appendChild(section);
  }

  /** visibility 적용 (show/hide) */
  private applyVisibility(target: string, visible: boolean): void {
    const sm = this.sceneManager;
    switch (target) {
      case 'block':
        sm.block.group.visible = visible;
        break;
      case 'heads':
        // 헤드: block 의 HeadA/HeadB parts
        const headA = sm.block.getPart('HeadA');
        const headB = sm.block.getPart('HeadB');
        if (headA) headA.visible = visible;
        if (headB) headB.visible = visible;
        break;
      case 'pistons':
        for (const p of sm.pistons) p.group.visible = visible;
        break;
      case 'rods':
        for (const r of sm.rods) r.group.visible = visible;
        break;
      case 'crankshaft':
        sm.crankshaft.group.visible = visible;
        break;
      case 'camshafts':
        for (const c of sm.camshafts) c.group.visible = visible;
        break;
      case 'valves':
        for (const v of sm.valves) v.group.visible = visible;
        break;
      case 'combustion':
        sm.combustion.setEnabled(visible);
        break;
    }
  }

  /** 매 프레임: indicator 갱신 (RPM, 크랭크 각도, 피어싱 cylinder, 방향) */
  update(): void {
    const sim = this.engineSim;

    // RPM display
    if (this.rpmDisplay) {
      this.rpmDisplay.textContent = `${Math.round(sim.currentRpm)} RPM`;
    }

    // 크랭크 각도 display (cycleAngle 을 720° 로 변환)
    if (this.crankAngleDisplay) {
      const deg = Math.round((sim.cycleAngle * 180) / Math.PI);
      this.crankAngleDisplay.textContent = `${deg}°`;
    }

    // 피어싱 cylinder indicator
    if (this.firingCylinderDisplay) {
      const firing = sim.getFiringCylinder();
      this.firingCylinderDisplay.textContent = `#${firing}`;
    }

    // 회전 방향 indicator
    if (this.directionIndicator) {
      if (!sim.running || sim.currentRpm < 1) {
        this.directionIndicator.textContent = '정지';
        this.directionIndicator.className = 'indicator';
      } else {
        this.directionIndicator.textContent = '정회전 (CW) ↻';
        this.directionIndicator.className = 'indicator indicator-running';
      }
    }

    // RPM slider sync (if changed externally)
    // (간소화: slider 는 사용자 입력 기준 — 외부 변경 반영 생략)
  }

  dispose(): void {
    this.panel.remove();
  }
}