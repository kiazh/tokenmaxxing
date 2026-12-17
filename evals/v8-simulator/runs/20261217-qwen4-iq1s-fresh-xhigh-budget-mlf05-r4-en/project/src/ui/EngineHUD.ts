import * as THREE from 'three';
import type { EngineSimulation } from '../core/EngineSimulation.js';
import { STROKE_COLORS } from '../core/EngineSpec.js';

/** Real-time values passed to the HUD each frame. */
export interface HudValues {
  rpm: number;
  crankAngleDeg: number;
  camAngleDeg: number;
  firingCylinder: number;
  fps: number;
  /** Per-cylinder stroke index (0=intake,1=compression,2=power,3=exhaust). */
  strokes: number[];
  /** Per-cylinder piston position in meters. */
  pistonPositions: number[];
  /** Per-cylinder piston velocity in m/s. */
  pistonVelocities: number[];
}

/**
 * Builds and updates the real-time information HUD: RPM, crank angle,
 * camshaft angle, firing cylinder, firing order, per-cylinder stroke state,
 * piston position/velocity, FPS and an 8-cylinder color-coded diagram.
 */
export class EngineHUD {
  readonly element: HTMLElement;

  private values: Record<string, HTMLElement> = {};
  private cylinderCells: HTMLElement[] = [];
  private simulation: EngineSimulation;

  constructor(container: HTMLElement, simulation: EngineSimulation) {
    this.simulation = simulation;
    this.element = this.el('div', 'hud');
    this.build();
    container.appendChild(this.element);
  }

  private el(tag: string, cls?: string, text?: string): HTMLElement {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  private build(): void {
    this.values = {};

    // Engine information panel (left side).
    const infoPanel = this.el('div', 'info-panel');
    infoPanel.appendChild(this.el('h2', 'hud-title', '90° V8 4기통 가솔린 엔진 시뮬레이터'));
    infoPanel.appendChild(this.el('p', 'hud-subtitle', '크랭프 각도 기반 실시간 kinematics 시뮬레이션'));

    const infoRows: Array<[string, string]> = [
      ['RPM', 'rpm'],
      ['크랭프 각도', 'crankAngle'],
      ['캠샤프트 각도', 'camAngle'],
      ['현재 firing 실린더', 'firingCylinder'],
    ];
    for (const [label, key] of infoRows) {
      const row = this.el('div', 'hud-row');
      row.appendChild(this.el('span', 'hud-label', label));
      this.values[key] = this.el('span', 'hud-value', '—');
      row.appendChild(this.values[key]);
      infoPanel.appendChild(row);
    }

    // Firing order diagram.
    const orderRow = this.el('div', 'hud-row');
    orderRow.appendChild(this.el('span', 'hud-label', 'Firing order'));
    this.values.firingOrder = this.el('span', 'hud-value', '1→8→4→3→6→5→7→2');
    orderRow.appendChild(this.values.firingOrder);
    infoPanel.appendChild(orderRow);

    // Piston position / velocity table.
    const pistonTable = this.el('div', 'piston-table');
    for (let id = 1; id <= 8; id++) {
      const row = this.el('div', 'piston-row');
      row.appendChild(this.el('span', 'piston-id', `#${id}`));
      this.values[`pos${id}`] = this.el('span', 'piston-pos', '—');
      row.appendChild(this.values[`pos${id}`]);
      this.values[`vel${id}`] = this.el('span', 'piston-vel', '—');
      row.appendChild(this.values[`vel${id}`]);
      pistonTable.appendChild(row);
    }
    infoPanel.appendChild(pistonTable);

    // FPS.
    const fpsRow = this.el('div', 'hud-row');
    fpsRow.appendChild(this.el('span', 'hud-label', 'FPS'));
    this.values.fps = this.el('span', 'hud-value', '—');
    fpsRow.appendChild(this.values.fps);
    infoPanel.appendChild(fpsRow);

    this.element.appendChild(infoPanel);

    // Cylinder state diagram (right side overlay).
    const diagram = this.el('div', 'cylinder-diagram');
    diagram.appendChild(this.el('h3', 'diagram-title', '실린더 상태'));
    for (let id = 1; id <= 8; id++) {
      const cell = this.el('div', 'cylinder-cell');
      cell.appendChild(this.el('span', 'cylinder-number', `${id}`));
      this.cylinderCells[id - 1] = cell;
      diagram.appendChild(cell);
    }
    this.element.appendChild(diagram);
  }

  /** Update all HUD values each frame. */
  update(v: HudValues): void {
    this.values.rpm.textContent = Math.round(v.rpm).toString();
    this.values.crankAngle.textContent = `${Math.round(v.crankAngleDeg)}°`;
    this.values.camAngle.textContent = `${Math.round(v.camAngleDeg)}°`;
    this.values.firingCylinder.textContent = `#${v.firingCylinder}`;
    this.values.fps.textContent = Math.round(v.fps).toString();

    // Per-cylinder piston position and velocity.
    for (let id = 1; id <= 8; id++) {
      this.values[`pos${id}`].textContent = `${(v.pistonPositions[id - 1] * 1000).toFixed(1)} mm`;
      this.values[`vel${id}`].textContent = `${(v.pistonVelocities[id - 1]).toFixed(2)} m/s`;
    }

    // Cylinder diagram colors.
    const strokeNames = ['흡입', '압축', '폭발', '배기'];
    for (let id = 1; id <= 8; id++) {
      const stroke = v.strokes[id - 1];
      const colorKey = ['intake', 'compression', 'power', 'exhaust'][stroke] as keyof typeof STROKE_COLORS;
      const cell = this.cylinderCells[id - 1];
      cell.style.background = STROKE_COLORS[colorKey];
      cell.title = `#${id}: ${strokeNames[stroke]}`;
    }
  }

  dispose(): void {
    this.element.remove();
  }
}