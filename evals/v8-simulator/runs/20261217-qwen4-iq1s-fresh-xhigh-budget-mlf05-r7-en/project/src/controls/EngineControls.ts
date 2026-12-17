/**
 * EngineControls — UI controls (RPM slider, visibility toggles, etc.).
 *
 * - Engine start / stop
 * - RPM slider: 0–8,000 RPM
 * - Slow motion: 0.1x / 0.25x / 0.5x / 1x
 * - Direct crankshaft angle control: 0–720°
 * - Frame-by-frame or 1-degree Step
 * - Engine rotation direction indicator
 * - Current firing cylinder indicator
 * - Current crank rotation angle display
 *
 * - Show/hide engine block, opacity control
 * - Show/hide cylinder heads, pistons, connecting rods, crankshaft,
 *   camshafts, valves, combustion visual effects
 *
 * - Exploded view / Cylinder focus / X-ray mode / Section view
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { EngineBlock } from '../components/EngineBlock';
import { Piston } from '../components/Piston';
import { ConnectingRod } from '../components/ConnectingRod';
import { Crankshaft } from '../components/Crankshaft';
import { Camshaft } from '../components/Camshaft';
import { ValveAssembly } from '../components/ValveAssembly';
import { CombustionEffect } from '../effects/CombustionEffect';
import { CameraController } from '../scene/CameraController';

export interface EngineControlsOptions {
  simulation: EngineSimulation;
  engineBlock: EngineBlock;
  pistons: Piston[];
  connectingRods: ConnectingRod[];
  crankshaft: Crankshaft;
  camshafts: Camshaft[];
  valveAssemblies: ValveAssembly[];
  combustionEffects: CombustionEffect[];
  /** camera controller (auto-rotate presentation mode) */
  cameraController: CameraController;
  /** renderer (section view clipping planes) */
  renderer: THREE.WebGLRenderer;
  /** DOM container for controls (right panel) */
  container: HTMLElement;
}

/** EngineControls — UI controls orchestration */
export class EngineControls {
  private options: EngineControlsOptions;
  private simulation: EngineSimulation;
  private engineBlock: EngineBlock;
  private pistons: Piston[];
  private connectingRods: ConnectingRod[];
  private crankshaft: Crankshaft;
  private camshafts: Camshaft[];
  private valveAssemblies: ValveAssembly[];
  private combustionEffects: CombustionEffect[];
  private cameraController: CameraController;
  private renderer: THREE.WebGLRenderer;

  /** DOM elements (created dynamically — initialized in buildUI) */
  private rpmSlider!: HTMLInputElement;
  private timeScaleButtons!: HTMLButtonElement[];
  private crankAngleSlider!: HTMLInputElement;
  private stepButton!: HTMLButtonElement;
  private startStopButton!: HTMLButtonElement;
  private directionIndicator!: HTMLElement;
  private firingCylinderIndicator!: HTMLElement;
  private crankAngleDisplay!: HTMLElement;

  /** visibility toggles */
  private blockToggle!: HTMLButtonElement;
  private blockOpacitySlider!: HTMLInputElement;
  private headsToggle!: HTMLButtonElement;
  private pistonsToggle!: HTMLButtonElement;
  private rodsToggle!: HTMLButtonElement;
  private crankshaftToggle!: HTMLButtonElement;
  private camshaftsToggle!: HTMLButtonElement;
  private valvesToggle!: HTMLButtonElement;
  private combustionToggle!: HTMLButtonElement;

  /** advanced features */
  private explodedViewButton!: HTMLButtonElement;
  private cylinderFocusSelect!: HTMLSelectElement;
  private xrayButton!: HTMLButtonElement;
  private sectionViewButton!: HTMLButtonElement;
  private autoRotateButton!: HTMLButtonElement;

  /** current state (for UI updates) */
  private isExploded = false;
  private isXray = false;
  private isSectionView = false;
  private selectedCylinder: number | null = null;

  constructor(options: EngineControlsOptions) {
    this.options = options;
    this.simulation = options.simulation;
    this.engineBlock = options.engineBlock;
    this.pistons = options.pistons;
    this.connectingRods = options.connectingRods;
    this.crankshaft = options.crankshaft;
    this.camshafts = options.camshafts;
    this.valveAssemblies = options.valveAssemblies;
    this.combustionEffects = options.combustionEffects;
    this.cameraController = options.cameraController;
    this.renderer = options.renderer;

    this.buildUI();
  }

  /** build UI (DOM elements) */
  private buildUI() {
    const container = this.options.container;
    container.innerHTML = ''; // clear existing

    // === BASIC CONTROLS ===
    const basicSection = document.createElement('div');
    basicSection.className = 'control-section';
    basicSection.innerHTML = '<h3>기본 제어</h3>';

    // engine start/stop
    this.startStopButton = document.createElement('button');
    this.startStopButton.textContent = '엔진 시작';
    this.startStopButton.className = 'btn btn-primary';
    this.startStopButton.addEventListener('click', () => this.toggleStartStop());
    basicSection.appendChild(this.startStopButton);

    // RPM slider (0–8000)
    const rpmLabel = document.createElement('label');
    rpmLabel.textContent = 'RPM (0–8,000)';
    const rpmValue = document.createElement('span');
    rpmValue.className = 'value-display';
    rpmValue.id = 'rpm-value';
    rpmValue.textContent = '0 RPM';

    this.rpmSlider = document.createElement('input');
    this.rpmSlider.type = 'range';
    this.rpmSlider.min = '0';
    this.rpmSlider.max = '8000';
    this.rpmSlider.step = '100';
    this.rpmSlider.value = '0';
    this.rpmSlider.addEventListener('input', () => {
      const rpm = parseInt(this.rpmSlider.value);
      this.simulation.setTargetRpm(rpm);
      rpmValue.textContent = `${rpm} RPM`;
    });

    const rpmRow = document.createElement('div');
    rpmRow.className = 'control-row';
    rpmRow.appendChild(rpmLabel);
    rpmRow.appendChild(rpmValue);
    basicSection.appendChild(rpmRow);

    const rpmSliderRow = document.createElement('div');
    rpmSliderRow.className = 'slider-row';
    rpmSliderRow.appendChild(this.rpmSlider);
    basicSection.appendChild(rpmSliderRow);

    // slow motion buttons (0.1x / 0.25x / 0.5x / 1x)
    const slowMotionLabel = document.createElement('label');
    slowMotionLabel.textContent = '배속 (Slow Motion)';
    basicSection.appendChild(slowMotionLabel);

    this.timeScaleButtons = [];
    for (const scale of [0.1, 0.25, 0.5, 1]) {
      const btn = document.createElement('button');
      btn.textContent = `${scale}x`;
      btn.className = 'btn btn-time-scale';
      if (scale === 1) btn.classList.add('active');
      btn.addEventListener('click', () => {
        this.simulation.setTimeScale(scale);
        for (const b of this.timeScaleButtons) b.classList.remove('active');
        btn.classList.add('active');
      });
      this.timeScaleButtons.push(btn);
      basicSection.appendChild(btn);
    }

    // direct crankshaft angle control (0–720°)
    const crankAngleLabel = document.createElement('label');
    crankAngleLabel.textContent = '크랭크 각도 (0–720°)';
    basicSection.appendChild(crankAngleLabel);

    this.crankAngleSlider = document.createElement('input');
    this.crankAngleSlider.type = 'range';
    this.crankAngleSlider.min = '0';
    this.crankAngleSlider.max = '720';
    this.crankAngleSlider.step = '1';
    this.crankAngleSlider.value = '0';
    this.crankAngleSlider.addEventListener('input', () => {
      const angle = parseInt(this.crankAngleSlider.value);
      this.simulation.setCrankAngle(angle);
    });

    const crankAngleRow = document.createElement('div');
    crankAngleRow.className = 'control-row';
    const crankAngleValue = document.createElement('span');
    crankAngleValue.className = 'value-display';
    crankAngleValue.id = 'crank-angle-value';
    crankAngleValue.textContent = '0°';
    crankAngleRow.appendChild(crankAngleLabel);
    crankAngleRow.appendChild(crankAngleValue);
    basicSection.appendChild(crankAngleRow);

    const crankAngleSliderRow = document.createElement('div');
    crankAngleSliderRow.className = 'slider-row';
    crankAngleSliderRow.appendChild(this.crankAngleSlider);
    basicSection.appendChild(crankAngleSliderRow);

    // frame-by-frame / 1-degree step
    const stepLabel = document.createElement('label');
    stepLabel.textContent = '스텝 (Step)';
    basicSection.appendChild(stepLabel);

    this.stepButton = document.createElement('button');
    this.stepButton.textContent = '1도 스텝';
    this.stepButton.className = 'btn btn-step';
    this.stepButton.addEventListener('click', () => {
      this.simulation.stepCrankAngle(1); // 1도 step
    });
    basicSection.appendChild(this.stepButton);

    // engine rotation direction indicator
    const directionLabel = document.createElement('label');
    directionLabel.textContent = '회전 방향';
    basicSection.appendChild(directionLabel);

    this.directionIndicator = document.createElement('div');
    this.directionIndicator.className = 'direction-indicator';
    this.directionIndicator.textContent = '정방향 (CW)';
    basicSection.appendChild(this.directionIndicator);

    // current firing cylinder indicator
    const firingLabel = document.createElement('label');
    firingLabel.textContent = '현재 발화 실린버';
    basicSection.appendChild(firingLabel);

    this.firingCylinderIndicator = document.createElement('div');
    this.firingCylinderIndicator.className = 'firing-indicator';
    this.firingCylinderIndicator.textContent = '—';
    basicSection.appendChild(this.firingCylinderIndicator);

    // current crank rotation angle display
    const crankDisplayLabel = document.createElement('label');
    crankDisplayLabel.textContent = '현재 크랭크 회전각';
    basicSection.appendChild(crankDisplayLabel);

    this.crankAngleDisplay = document.createElement('div');
    this.crankAngleDisplay.className = 'crank-angle-display';
    this.crankAngleDisplay.textContent = '0°';
    basicSection.appendChild(this.crankAngleDisplay);

    container.appendChild(basicSection);

    // === MODEL DISPLAY OPTIONS ===
    const displaySection = document.createElement('div');
    displaySection.className = 'control-section';
    displaySection.innerHTML = '<h3>모델 표시 옵션</h3>';

    // show/hide engine block + opacity control
    this.blockToggle = document.createElement('button');
    this.blockToggle.textContent = '엔진 블록 표시/숨김';
    this.blockToggle.className = 'btn btn-toggle';
    this.blockToggle.addEventListener('click', () => {
      this.engineBlock.setVisible(!this.engineBlock.group.visible);
    });
    displaySection.appendChild(this.blockToggle);

    const blockOpacityLabel = document.createElement('label');
    blockOpacityLabel.textContent = '엔진 블록 opacity';
    displaySection.appendChild(blockOpacityLabel);

    this.blockOpacitySlider = document.createElement('input');
    this.blockOpacitySlider.type = 'range';
    this.blockOpacitySlider.min = '0';
    this.blockOpacitySlider.max = '1';
    this.blockOpacitySlider.step = '0.05';
    this.blockOpacitySlider.value = '1';
    this.blockOpacitySlider.addEventListener('input', () => {
      const opacity = parseFloat(this.blockOpacitySlider.value);
      this.engineBlock.setOpacity(opacity, opacity < 1);
    });
    displaySection.appendChild(this.blockOpacitySlider);

    // show/hide cylinder heads
    this.headsToggle = document.createElement('button');
    this.headsToggle.textContent = '실린버 헤드 표시/숨김';
    this.headsToggle.className = 'btn btn-toggle';
    this.headsToggle.addEventListener('click', () => {
      this.engineBlock.setCylinderHeadsVisible(!this.engineBlock.group.children.some((c) => c.visible));
    });
    displaySection.appendChild(this.headsToggle);

    // show/hide pistons
    this.pistonsToggle = document.createElement('button');
    this.pistonsToggle.textContent = '피스톤 표시/숨김';
    this.pistonsToggle.className = 'btn btn-toggle';
    this.pistonsToggle.addEventListener('click', () => {
      for (const p of this.pistons) p.setVisible(!p.group.visible);
    });
    displaySection.appendChild(this.pistonsToggle);

    // show/hide connecting rods
    this.rodsToggle = document.createElement('button');
    this.rodsToggle.textContent = '커넥팅 로드 표시/숨김';
    this.rodsToggle.className = 'btn btn-toggle';
    this.rodsToggle.addEventListener('click', () => {
      for (const r of this.connectingRods) r.setVisible(!r.group.visible);
    });
    displaySection.appendChild(this.rodsToggle);

    // show/hide crankshaft
    this.crankshaftToggle = document.createElement('button');
    this.crankshaftToggle.textContent = '크랭크 shaft 표시/숨김';
    this.crankshaftToggle.className = 'btn btn-toggle';
    this.crankshaftToggle.addEventListener('click', () => {
      this.crankshaft.setVisible(!this.crankshaft.group.visible);
    });
    displaySection.appendChild(this.crankshaftToggle);

    // show/hide camshafts
    this.camshaftsToggle = document.createElement('button');
    this.camshaftsToggle.textContent = '캠 shaft 표시/숨김';
    this.camshaftsToggle.className = 'btn btn-toggle';
    this.camshaftsToggle.addEventListener('click', () => {
      for (const c of this.camshafts) c.setVisible(!c.group.visible);
    });
    displaySection.appendChild(this.camshaftsToggle);

    // show/hide valves
    this.valvesToggle = document.createElement('button');
    this.valvesToggle.textContent = '밸브 표시/숨김';
    this.valvesToggle.className = 'btn btn-toggle';
    this.valvesToggle.addEventListener('click', () => {
      for (const v of this.valveAssemblies) v.setVisible(!v.group.visible);
    });
    displaySection.appendChild(this.valvesToggle);

    // show/hide combustion visual effects
    this.combustionToggle = document.createElement('button');
    this.combustionToggle.textContent = 'combustion 효과 표시/숨김';
    this.combustionToggle.className = 'btn btn-toggle';
    this.combustionToggle.addEventListener('click', () => {
      for (const e of this.combustionEffects) e.setVisible(!e.group.visible);
    });
    displaySection.appendChild(this.combustionToggle);

    container.appendChild(displaySection);

    // === ADVANCED FEATURES ===
    const advancedSection = document.createElement('div');
    advancedSection.className = 'control-section';
    advancedSection.innerHTML = '<h3>고급 기능</h3>';

    // exploded view
    this.explodedViewButton = document.createElement('button');
    this.explodedViewButton.textContent = 'Exploded View (분해 뷰)';
    this.explodedViewButton.className = 'btn btn-advanced';
    this.explodedViewButton.addEventListener('click', () => {
      this.toggleExplodedView();
    });
    advancedSection.appendChild(this.explodedViewButton);

    // cylinder focus (select cylinder number)
    const cylinderFocusLabel = document.createElement('label');
    cylinderFocusLabel.textContent = '실린버 포커스 (Cylinder Focus)';
    advancedSection.appendChild(cylinderFocusLabel);

    this.cylinderFocusSelect = document.createElement('select');
    this.cylinderFocusSelect.className = 'select-input';
    for (let n = 1; n <= 8; n++) {
      const option = document.createElement('option');
      option.value = String(n);
      option.textContent = `실린버 ${n}`;
      this.cylinderFocusSelect.appendChild(option);
    }
    this.cylinderFocusSelect.addEventListener('change', () => {
      this.setCylinderFocus(parseInt(this.cylinderFocusSelect.value));
    });
    advancedSection.appendChild(this.cylinderFocusSelect);

    // x-ray mode
    this.xrayButton = document.createElement('button');
    this.xrayButton.textContent = 'X-ray 모드';
    this.xrayButton.className = 'btn btn-advanced';
    this.xrayButton.addEventListener('click', () => {
      this.toggleXray();
    });
    advancedSection.appendChild(this.xrayButton);

    // section view (cutaway)
    this.sectionViewButton = document.createElement('button');
    this.sectionViewButton.textContent = 'Section View (단면 뷰)';
    this.sectionViewButton.className = 'btn btn-advanced';
    this.sectionViewButton.addEventListener('click', () => {
      this.toggleSectionView();
    });
    advancedSection.appendChild(this.sectionViewButton);

    // auto-rotate presentation mode (360-degree auto-rotating)
    this.autoRotateButton = document.createElement('button');
    this.autoRotateButton.textContent = 'Auto-Rotate (자동 회전)';
    this.autoRotateButton.className = 'btn btn-advanced';
    this.autoRotateButton.addEventListener('click', () => {
      this.toggleAutoRotate();
    });
    advancedSection.appendChild(this.autoRotateButton);

    container.appendChild(advancedSection);
  }

  /** toggle engine start/stop */
  private toggleStartStop() {
    const isRunning = this.simulation.state.running;
    this.simulation.setRunning(!isRunning);
    if (!isRunning) {
      this.startStopButton.textContent = '엔진 시작';
    } else {
      this.startStopButton.textContent = '엔진 정지';
    }
  }

  /** toggle exploded view (분해 — parts separate along their own axes) */
  private toggleExplodedView() {
    this.isExploded = !this.isExploded;
    this.explodedViewButton.textContent = this.isExploded
      ? '조립 뷰 (조립)'
      : 'Exploded View (분해 뷰)';

    const f = this.isExploded ? 1 : 0;

    // pistons/rods: move outward along cylinder axis (u direction)
    for (const p of this.pistons) p.explodedOffsetMm = f * 50; // 50mm outward
    for (const r of this.connectingRods) r.explodedOffsetMm = f * 40; // 40mm outward

    // crankshaft: move down (Y axis) — applyState sets rotation only, not position
    this.crankshaft.group.position.y = f * -80;

    // camshafts: move up (Y axis)
    for (const c of this.camshafts) c.group.position.y = f * 100;

    // valves: move outward along cylinder axis (applyState uses explodedOffsetMm)
    for (const v of this.valveAssemblies) v.explodedOffsetMm = f * 50;
  }

  /** set cylinder focus (highlight piston/rod, others semi-transparent) */
  private setCylinderFocus(cylinderNumber: number) {
    this.selectedCylinder = cylinderNumber;

    // highlight selected cylinder's piston and connecting rod
    for (let i = 0; i < this.pistons.length; i++) {
      const n = i + 1;
      this.pistons[i].setHighlight(n === cylinderNumber);
      this.pistons[i].setOpacity(n === cylinderNumber ? 1 : 0.5, n !== cylinderNumber);
    }

    for (let i = 0; i < this.connectingRods.length; i++) {
      const n = i + 1;
      this.connectingRods[i].setHighlight(n === cylinderNumber);
      this.connectingRods[i].setOpacity(n === cylinderNumber ? 1 : 0.5, n !== cylinderNumber);
    }

    // remaining parts semi-transparent
    for (const v of this.valveAssemblies) {
      const n = parseInt(v.group.name.split('_')[1]); // Valve_N_type
      v.setOpacity(n === cylinderNumber ? 1 : 0.5, n !== cylinderNumber);
    }

    for (const e of this.combustionEffects) {
      e.setOpacity(e.group.visible ? 1 : 0.5);
    }
  }

  /** toggle x-ray mode (block semi-transparent, internal parts opaque) */
  private toggleXray() {
    this.isXray = !this.isXray;
    this.xrayButton.textContent = this.isXray ? 'X-ray OFF' : 'X-ray 모드';

    if (this.isXray) {
      // engine block semi-transparent, internal moving parts opaque
      this.engineBlock.setOpacity(0.25, true);
      for (const p of this.pistons) p.setOpacity(1, false);
      for (const r of this.connectingRods) r.setOpacity(1, false);
      for (const c of this.camshafts) c.setOpacity(1, false);
      for (const v of this.valveAssemblies) v.setOpacity(1, false);
    } else {
      // restore: block opaque, internal parts as before
      this.engineBlock.setOpacity(1, false);
      for (const p of this.pistons) p.setOpacity(1, false);
      for (const r of this.connectingRods) r.setOpacity(1, false);
      for (const c of this.camshafts) c.setOpacity(1, false);
      for (const v of this.valveAssemblies) v.setOpacity(1, false);
    }
  }

  /** toggle section view (cutaway — real geometric clipping) */
  private toggleSectionView() {
    this.isSectionView = !this.isSectionView;
    this.sectionViewButton.textContent = this.isSectionView
      ? 'Section View OFF'
      : 'Section View (단면 뷰)';

    if (this.isSectionView) {
      // real geometric clipping: clip along Z axis (engine longitudinal axis)
      // — shows engine cross-section. Global clipping via renderer.clippingPlanes.
      const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
      this.renderer.clippingPlanes = [clipPlane];
    } else {
      // restore: remove clipping planes
      this.renderer.clippingPlanes = [];
    }
  }

  /** toggle auto-rotate presentation mode (360-degree auto-rotating) */
  private toggleAutoRotate() {
    this.cameraController.setAutoRotate(!this.cameraController.isAutoRotateEnabled());
    this.autoRotateButton.textContent = this.cameraController.isAutoRotateEnabled()
      ? 'Auto-Rotate OFF'
      : 'Auto-Rotate (자동 회전)';
  }

  /** update UI (per frame — RPM, crank angle, firing cylinder, etc.) */
  update() {
    const state = this.simulation.state;

    // RPM display
    const rpmValue = document.getElementById('rpm-value');
    if (rpmValue) rpmValue.textContent = `${Math.round(state.rpm)} RPM`;

    // crank angle display
    const crankAngleValue = document.getElementById('crank-angle-value');
    if (crankAngleValue) crankAngleValue.textContent = `${Math.round(state.crankAngleDeg)}°`;

    // firing cylinder indicator
    if (this.firingCylinderIndicator) {
      this.firingCylinderIndicator.textContent = state.firingCylinder
        ? `실린버 ${state.firingCylinder}`
        : '—';
    }

    // crank rotation angle display
    if (this.crankAngleDisplay) {
      this.crankAngleDisplay.textContent = `${Math.round(state.crankAngleDeg)}°`;
    }

    // direction indicator
    if (this.directionIndicator) {
      this.directionIndicator.textContent = state.direction === 1
        ? '정방향 (CW)'
        : '역방향 (CCW)';
    }

    // crank angle slider sync (if not being dragged)
    if (this.crankAngleSlider && !this.crankAngleSlider.matches(':active')) {
      this.crankAngleSlider.value = String(Math.round(state.crankAngleDeg));
    }
  }

  /** get current state (for exploded view / section view implementation) */
  getIsExploded(): boolean {
    return this.isExploded;
  }

  getIsXray(): boolean {
    return this.isXray;
  }

  getIsSectionView(): boolean {
    return this.isSectionView;
  }

  getSelectedCylinder(): number | null {
    return this.selectedCylinder;
  }
}