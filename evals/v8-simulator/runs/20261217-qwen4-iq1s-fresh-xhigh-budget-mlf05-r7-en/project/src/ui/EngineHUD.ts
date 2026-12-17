/**
 * EngineHUD — real-time information HUD.
 *
 * - Current RPM / Crank angle / Camshaft angle
 * - Current firing cylinder / Firing order
 * - Stroke state of each cylinder
 * - Piston position / Piston reciprocating velocity
 * - Real-time FPS
 * - Simple diagram representing the engine's 8 cylinders
 *   (each cylinder's current state expressed with color, updating in real time)
 *
 * Note: torque/pressure/power values not backed by real physical calculations
 * are NOT presented as if they were measured values.
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { getStrokeState, STROKE_LABELS_KO } from '../core/FourStrokeCycle';

export interface EngineHUDOptions {
  simulation: EngineSimulation;
  /** DOM container for HUD (left panel) */
  container: HTMLElement;
}

/** stroke별 색상 (HUD diagram — 각 실린버 상태 색상) */
const STROKE_COLORS: Record<string, string> = {
  intake: '#44aaff',    // 파란 (intake)
  compression: '#ffcc00', // 노란 (compression)
  power: '#ff4400',     // 빨강/주황 (power — combustion)
  exhaust: '#997766',   // 회색/주황 (exhaust)
};

/** EngineHUD — real-time information display */
export class EngineHUD {
  private options: EngineHUDOptions;
  private simulation: EngineSimulation;

  /** DOM elements (created dynamically — initialized in buildUI) */
  private rpmDisplay!: HTMLElement;
  private crankAngleDisplay!: HTMLElement;
  private camAngleDisplay!: HTMLElement;
  private firingCylinderDisplay!: HTMLElement;
  private firingOrderDisplay!: HTMLElement;
  private cylinderDiagram!: HTMLElement;
  private cylinderStates: HTMLElement[] = [];
  private pistonPositionDisplays: HTMLElement[] = [];
  private pistonVelocityDisplays: HTMLElement[] = [];
  private fpsDisplay!: HTMLElement;

  /** FPS 계산 (rendering FPS handling — 물리 계산과 분리) */
  private frameCount = 0;
  private lastFpsUpdate = 0;
  private currentFps = 0;

  constructor(options: EngineHUDOptions) {
    this.options = options;
    this.simulation = options.simulation;
    this.buildUI();
  }

  /** build UI (DOM elements) */
  private buildUI() {
    const container = this.options.container;
    container.innerHTML = ''; // clear existing

    // === ENGINE INFORMATION ===
    const infoSection = document.createElement('div');
    infoSection.className = 'hud-section';
    infoSection.innerHTML = '<h3>엔진 정보</h3>';

    // current RPM
    const rpmLabel = document.createElement('label');
    rpmLabel.textContent = '현재 RPM';
    this.rpmDisplay = document.createElement('div');
    this.rpmDisplay.className = 'hud-value';
    this.rpmDisplay.textContent = '0 RPM';
    infoSection.appendChild(rpmLabel);
    infoSection.appendChild(this.rpmDisplay);

    // crank angle
    const crankLabel = document.createElement('label');
    crankLabel.textContent = '크랭크 각도';
    this.crankAngleDisplay = document.createElement('div');
    this.crankAngleDisplay.className = 'hud-value';
    this.crankAngleDisplay.textContent = '0°';
    infoSection.appendChild(crankLabel);
    infoSection.appendChild(this.crankAngleDisplay);

    // camshaft angle
    const camLabel = document.createElement('label');
    camLabel.textContent = '캠 shaft 각도';
    this.camAngleDisplay = document.createElement('div');
    this.camAngleDisplay.className = 'hud-value';
    this.camAngleDisplay.textContent = '0°';
    infoSection.appendChild(camLabel);
    infoSection.appendChild(this.camAngleDisplay);

    // current firing cylinder
    const firingLabel = document.createElement('label');
    firingLabel.textContent = '현재 발화 실린버';
    this.firingCylinderDisplay = document.createElement('div');
    this.firingCylinderDisplay.className = 'hud-value';
    this.firingCylinderDisplay.textContent = '—';
    infoSection.appendChild(firingLabel);
    infoSection.appendChild(this.firingCylinderDisplay);

    // firing order
    const orderLabel = document.createElement('label');
    orderLabel.textContent = '발화 순서';
    this.firingOrderDisplay = document.createElement('div');
    this.firingOrderDisplay.className = 'hud-value firing-order';
    this.firingOrderDisplay.textContent = '1 → 8 → 4 → 3 → 6 → 5 → 7 → 2';
    infoSection.appendChild(orderLabel);
    infoSection.appendChild(this.firingOrderDisplay);

    container.appendChild(infoSection);

    // === STROKE STATE OF EACH CYLINDER (diagram) ===
    const strokeSection = document.createElement('div');
    strokeSection.className = 'hud-section';
    strokeSection.innerHTML = '<h3>실린버별 stroke 상태</h3>';

    this.cylinderDiagram = document.createElement('div');
    this.cylinderDiagram.className = 'cylinder-diagram';

    for (let n = 1; n <= 8; n++) {
      const cylBox = document.createElement('div');
      cylBox.className = 'cylinder-box';
      cylBox.dataset.cylinder = String(n);

      const cylLabel = document.createElement('span');
      cylLabel.className = 'cylinder-label';
      cylLabel.textContent = `#${n}`;

      const strokeIndicator = document.createElement('div');
      strokeIndicator.className = 'stroke-indicator';
      strokeIndicator.style.backgroundColor = STROKE_COLORS.intake;

      const strokeLabel = document.createElement('span');
      strokeLabel.className = 'stroke-label';
      strokeLabel.textContent = '대기';

      cylBox.appendChild(cylLabel);
      cylBox.appendChild(strokeIndicator);
      cylBox.appendChild(strokeLabel);

      this.cylinderStates.push(cylBox);
      this.cylinderDiagram.appendChild(cylBox);
    }

    strokeSection.appendChild(this.cylinderDiagram);
    container.appendChild(strokeSection);

    // === PISTON POSITION / VELOCITY ===
    const pistonSection = document.createElement('div');
    pistonSection.className = 'hud-section';
    pistonSection.innerHTML = '<h3>피스톤 위치/속도</h3>';

    for (let n = 1; n <= 8; n++) {
      const pistonRow = document.createElement('div');
      pistonRow.className = 'piston-row';

      const pistonLabel = document.createElement('span');
      pistonLabel.textContent = `#${n}`;

      const positionDisplay = document.createElement('span');
      positionDisplay.className = 'piston-position';
      positionDisplay.textContent = '0 mm';

      const velocityDisplay = document.createElement('span');
      velocityDisplay.className = 'piston-velocity';
      velocityDisplay.textContent = '0 mm/s';

      pistonRow.appendChild(pistonLabel);
      pistonRow.appendChild(positionDisplay);
      pistonRow.appendChild(velocityDisplay);

      this.pistonPositionDisplays.push(positionDisplay);
      this.pistonVelocityDisplays.push(velocityDisplay);

      pistonSection.appendChild(pistonRow);
    }

    container.appendChild(pistonSection);

    // === REAL-TIME FPS ===
    const fpsSection = document.createElement('div');
    fpsSection.className = 'hud-section';
    fpsSection.innerHTML = '<h3>성능</h3>';

    const fpsLabel = document.createElement('label');
    fpsLabel.textContent = '실시간 FPS';
    this.fpsDisplay = document.createElement('div');
    this.fpsDisplay.className = 'hud-value';
    this.fpsDisplay.textContent = '0 FPS';
    fpsSection.appendChild(fpsLabel);
    fpsSection.appendChild(this.fpsDisplay);

    container.appendChild(fpsSection);
  }

  /** update HUD (per frame — rendering FPS handling, 물리 계산과 분리) */
  update(frameTimeMs: number) {
    const state = this.simulation.state;

    // RPM
    if (this.rpmDisplay) this.rpmDisplay.textContent = `${Math.round(state.rpm)} RPM`;

    // crank angle
    if (this.crankAngleDisplay)
      this.crankAngleDisplay.textContent = `${Math.round(state.crankAngleDeg)}°`;

    // camshaft angle
    if (this.camAngleDisplay)
      this.camAngleDisplay.textContent = `${Math.round(state.camAngleDeg)}°`;

    // firing cylinder
    if (this.firingCylinderDisplay) {
      this.firingCylinderDisplay.textContent = state.firingCylinder
        ? `실린버 ${state.firingCylinder}`
        : '—';
    }

    // cylinder stroke states (diagram — color updating in real time)
    for (let i = 0; i < this.cylinderStates.length; i++) {
      const n = i + 1;
      const stroke = getStrokeState(n, state.cycleAngleDeg);
      const box = this.cylinderStates[i];
      const indicator = box.querySelector('.stroke-indicator') as HTMLElement;
      const label = box.querySelector('.stroke-label') as HTMLElement;

      if (indicator) {
        indicator.style.backgroundColor = STROKE_COLORS[stroke] || '#888';
      }
      if (label) {
        label.textContent = STROKE_LABELS_KO[stroke] || stroke;
      }
    }

    // piston position / velocity
    for (let i = 0; i < this.pistonPositionDisplays.length; i++) {
      const n = i + 1;
      const cs = state.cylinders[n - 1];
      if (cs) {
        this.pistonPositionDisplays[i].textContent = `${Math.round(cs.pistonOffsetMm)} mm`;
        this.pistonVelocityDisplays[i].textContent = `${Math.round(cs.pistonVelocityMmS)} mm/s`;
      }
    }

    // FPS (rendering FPS handling — 물리 계산과 분리)
    this.frameCount++;
    const fpsInterval = 1000; // 1초마다 FPS 갱신
    if (frameTimeMs - this.lastFpsUpdate >= fpsInterval) {
      this.currentFps = Math.round((this.frameCount * 1000) / (frameTimeMs - this.lastFpsUpdate));
      this.lastFpsUpdate = frameTimeMs;
      this.frameCount = 0;
      if (this.fpsDisplay) this.fpsDisplay.textContent = `${this.currentFps} FPS`;
    }
  }

  /** get current FPS */
  getFPS(): number {
    return this.currentFps;
  }
}