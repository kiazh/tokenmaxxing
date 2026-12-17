/**
 * EngineHUD.ts
 * ------------------------------------------------------------------
 * Real-time information HUD for the engine simulator.
 *
 * Displays: current RPM, crank angle, camshaft angle, current firing
 * cylinder, firing order, stroke state of each cylinder, piston
 * position, piston reciprocating velocity, and real-time FPS.
 *
 * Also renders a simple diagram of the 8 cylinders (V layout) with each
 * cylinder's current state expressed by color, updating in real time as
 * the crank rotates.
 *
 * Note: torque/pressure/power values are NOT presented as measured
 * values — only kinematic quantities (angle, position, velocity) are
 * shown, since those are the only ones backed by real calculations.
 */

import { EngineSimulation } from '../core/EngineSimulation';
import { StrokeState } from '../core/EngineKinematics';

export interface EngineHUDOptions {
  simulation: EngineSimulation;
  container: HTMLElement;
}

/** Stroke colors (Korean labels + colors). */
const STROKE_INFO: Record<StrokeState, { label: string; color: string }> = {
  intake: { label: '흡입', color: '#3080ff' },
  compression: { label: '압축', color: '#ffcc00' },
  power: { label: '폭발(동력)', color: '#ff4010' },
  exhaust: { label: '배기', color: '#909090' },
};

export class EngineHUD {
  private simulation: EngineSimulation;
  private container: HTMLElement;

  private hudPanel!: HTMLElement;
  private rpmDisplay!: HTMLElement;
  private crankDisplay!: HTMLElement;
  private camDisplay!: HTMLElement;
  private firingDisplay!: HTMLElement;
  private orderDisplay!: HTMLElement;
  private fpsDisplay!: HTMLElement;
  private pistonList!: HTMLElement;
  private cylinderDiagram!: HTMLElement;

  constructor(options: EngineHUDOptions) {
    this.simulation = options.simulation;
    this.container = options.container;
    this.buildHUD();
  }

  private buildHUD(): void {
    const hud = document.createElement('div');
    hud.className = 'hud-panel';
    hud.innerHTML = `
      <h2 class="panel-title">실시간 정보 HUD</h2>

      <div class="hud-grid">
        <div class="hud-item"><span class="hud-label">현재 RPM</span><span id="hudRpm" class="hud-value">0</span></div>
        <div class="hud-item"><span class="hud-label">크랭크 각도</span><span id="hudCrank" class="hud-value">0°</span></div>
        <div class="hud-item"><span class="hud-label">camshaft 각도</span><span id="hudCam" class="hud-value">0°</span></div>
        <div class="hud-item"><span class="hud-label">현재 점화 실린더</span><span id="hudFiring" class="hud-value">-</span></div>
        <div class="hud-item"><span class="hud-label">firing order</span><span id="hudOrder" class="hud-value">1-8-4-3-6-5-7-2</span></div>
        <div class="hud-item"><span class="hud-label">FPS</span><span id="hudFps" class="hud-value">0</span></div>
      </div>

      <h3 class="sub-title">실린더 상태 (stroke)</h3>
      <div id="pistonList" class="cylinder-list"></div>

      <h3 class="sub-title">8개 실린더 다이어그램</h3>
      <div id="cylinderDiagram" class="cylinder-diagram"></div>
    `;

    this.container.appendChild(hud);

    this.hudPanel = hud;
    this.rpmDisplay = hud.querySelector('#hudRpm') as HTMLElement;
    this.crankDisplay = hud.querySelector('#hudCrank') as HTMLElement;
    this.camDisplay = hud.querySelector('#hudCam') as HTMLElement;
    this.firingDisplay = hud.querySelector('#hudFiring') as HTMLElement;
    this.orderDisplay = hud.querySelector('#hudOrder') as HTMLElement;
    this.fpsDisplay = hud.querySelector('#hudFps') as HTMLElement;
    this.pistonList = hud.querySelector('#pistonList') as HTMLElement;
    this.cylinderDiagram = hud.querySelector('#cylinderDiagram') as HTMLElement;

    // Build the cylinder list and diagram elements.
    this.buildCylinderElements();
  }

  private buildCylinderElements(): void {
    // Per-cylinder list rows.
    for (let id = 1; id <= 8; id++) {
      const row = document.createElement('div');
      row.className = 'cylinder-row';
      row.innerHTML = `
        <span class="cyl-id">${id}번</span>
        <span class="cyl-stroke" id="stroke-${id}">대기</span>
        <span class="cyl-pos" id="pos-${id}">0.000 m</span>
        <span class="cyl-vel" id="vel-${id}">0.000 m/s</span>
      `;
      this.pistonList.appendChild(row);
    }

    // V-shaped cylinder diagram: 4 on each side.
    for (let id = 1; id <= 8; id++) {
      const bank: 'R' | 'L' = id % 2 === 1 ? 'R' : 'L';
      const cell = document.createElement('div');
      cell.className = 'cyl-cell';
      cell.id = `diag-${id}`;
      cell.title = `${id}번 실린더`;
      // Position in the V layout.
      const side = bank === 'R' ? 1 : -1;
      const row = Math.floor((id - 1) / 4); // 0..1
      cell.style.position = 'absolute';
      cell.style.left = `${50 + side * 25}%`;
      cell.style.top = `${row * 30 + 10}%`;
      this.cylinderDiagram.appendChild(cell);
    }
  }

  /** Update the HUD (called each frame). */
  update(fps: number): void {
    const state = this.simulation.getKinematicState();

    // Basic displays.
    this.rpmDisplay.textContent = `${Math.round(this.simulation.rpm)} RPM`;
    this.crankDisplay.textContent = `${Math.round(this.simulation.crankAngleDeg)}°`;
    this.camDisplay.textContent = `${Math.round(this.simulation.camAngleDeg)}°`;

    const firing = state.firingCylinder;
    this.firingDisplay.textContent = firing !== null ? `${firing}번` : '-';

    this.orderDisplay.textContent = '1-8-4-3-6-5-7-2';
    this.fpsDisplay.textContent = `${fps}`;

    // Per-cylinder stroke, position, velocity.
    for (let i = 0; i < 8; i++) {
      const cyl = this.simulation.cylinders[i];
      const cycleState = state.cycleStates[i];
      const pistonKin = state.pistons[i];

      const info = STROKE_INFO[cycleState.stroke];
      const strokeEl = this.container.querySelector(`#stroke-${cyl.id}`) as HTMLElement;
      if (strokeEl) {
        strokeEl.textContent = info.label;
        strokeEl.style.color = info.color;
      }

      const posEl = this.container.querySelector(`#pos-${cyl.id}`) as HTMLElement;
      if (posEl) posEl.textContent = `${pistonKin.axial.toFixed(3)} m`;

      const velEl = this.container.querySelector(`#vel-${cyl.id}`) as HTMLElement;
      if (velEl) {
        // Velocity = ds/dtheta * omega. We'll compute it here for display.
        const omega = this.simulation.omega;
        const vel = pistonKin.velocity * omega;
        velEl.textContent = `${vel.toFixed(3)} m/s`;
      }

      // Diagram cell color.
      const diagEl = this.container.querySelector(`#diag-${cyl.id}`) as HTMLElement;
      if (diagEl) {
        diagEl.style.background = info.color;
      }
    }
  }
}