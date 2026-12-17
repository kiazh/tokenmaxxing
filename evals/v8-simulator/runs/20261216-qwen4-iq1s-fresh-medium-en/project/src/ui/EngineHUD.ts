/**
 * EngineHUD.ts
 *
 * Real-time information HUD displaying:
 *   - Current RPM
 *   - Crank angle
 *   - Camshaft angle
 *   - Current firing cylinder
 *   - Firing order
 *   - Stroke state of each cylinder
 *   - Piston position
 *   - Piston reciprocating velocity
 *   - Real-time FPS
 *
 * Also displays a simple diagram representing the engine's 8 cylinders,
 * with each cylinder's current state expressed by color.
 */

import { EngineSimulation } from '../core/EngineSimulation';
import { ENGINE_SPEC, STROKE_LABELS_KO } from '../core/EngineKinematics';

export interface HUDElements {
  rpmValue: HTMLElement;
  crankAngleValue: HTMLElement;
  camAngleValue: HTMLElement;
  firingCylinderValue: HTMLElement;
  firingOrderValue: HTMLElement;
  cylinderDiagram: HTMLElement;
  pistonPositions: Map<number, HTMLElement>;
  pistonVelocities: Map<number, HTMLElement>;
  fpsValue: HTMLElement;
}

/**
 * EngineHUD — builds and updates the HUD interface.
 */
export class EngineHUD {
  private simulation: EngineSimulation;
  private elements: Partial<HUDElements> = {};
  private cylinderCells: Map<number, HTMLElement>;
  private lastFps = 0;
  private fpsFrameCount = 0;
  private fpsLastTime = 0;

  constructor(simulation: EngineSimulation, container: HTMLElement) {
    this.simulation = simulation;
    this.cylinderCells = new Map();
    this.buildHUD(container);
  }

  /**
   * Build the HUD DOM structure.
   */
  private buildHUD(container: HTMLElement): void {
    // Create a container for the HUD content
    const hudContainer = document.createElement('div');
    hudContainer.id = 'hud-content';
    hudContainer.style.cssText = `
      position: absolute; top: 50%; left: 50%;
      transform: translate(-50%, -50%);
      pointer-events: none;
      font-family: 'Consolas', monospace;
      color: #e8eaed;
      text-align: center;
    `;

    // RPM display
    const rpmDisplay = document.createElement('div');
    rpmDisplay.style.cssText = 'font-size: 24px; font-weight: bold; margin-bottom: 8px;';
    rpmDisplay.innerHTML = '<span id="hud-rpm">0</span> <small>RPM</small>';
    hudContainer.appendChild(rpmDisplay);

    // Crank angle display
    const crankDisplay = document.createElement('div');
    crankDisplay.style.cssText = 'font-size: 14px; margin-bottom: 4px; color: #9aa0a6;';
    crankDisplay.innerHTML = '크랭크 각도: <span id="hud-crank">0°</span>';
    hudContainer.appendChild(crankDisplay);

    // Cam angle display
    const camDisplay = document.createElement('div');
    camDisplay.style.cssText = 'font-size: 14px; margin-bottom: 4px; color: #9aa0a6;';
    camDisplay.innerHTML = '캠shaft 각도: <span id="hud-cam">0°</span>';
    hudContainer.appendChild(camDisplay);

    // Firing cylinder display
    const firingDisplay = document.createElement('div');
    firingDisplay.style.cssText = 'font-size: 14px; margin-bottom: 8px; color: #ffb27d;';
    firingDisplay.innerHTML = '점화 cylinder: <span id="hud-firing">-</span>';
    hudContainer.appendChild(firingDisplay);

    // Firing order display
    const orderDisplay = document.createElement('div');
    orderDisplay.style.cssText = 'font-size: 12px; color: #9aa0a6; margin-bottom: 8px;';
    orderDisplay.innerHTML = `점화 순서: ${ENGINE_SPEC.FIRING_ORDER.join(' → ')}`;
    hudContainer.appendChild(orderDisplay);

    // Cylinder diagram
    const cylDiagram = document.createElement('div');
    cylDiagram.style.cssText = `
      display: grid; grid-template-columns: repeat(4, 1fr);
      gap: 6px; margin-top: 8px;
    `;
    cylDiagram.id = 'hud-cyl-diagram';

    for (let cyl = 1; cyl <= 8; cyl++) {
      const cell = document.createElement('div');
      cell.style.cssText = `
        width: 40px; height: 40px; border-radius: 6px;
        border: 1px solid rgba(255,255,255,0.1);
        display: flex; align-items: center; justify-content: center;
        font-size: 13px; font-weight: 600;
        background: rgba(255,255,255,0.04);
        transition: all 0.2s ease;
      `;
      cell.textContent = `${cyl}`;
      cylDiagram.appendChild(cell);
      this.cylinderCells.set(cyl, cell);
    }

    hudContainer.appendChild(cylDiagram);

    // FPS display
    const fpsDisplay = document.createElement('div');
    fpsDisplay.style.cssText = 'font-size: 12px; color: #9aa0a6; margin-top: 8px;';
    fpsDisplay.innerHTML = 'FPS: <span id="hud-fps">--</span>';
    hudContainer.appendChild(fpsDisplay);

    container.appendChild(hudContainer);

    // Store references
    this.elements = {
      rpmValue: document.getElementById('hud-rpm') as HTMLElement,
      crankAngleValue: document.getElementById('hud-crank') as HTMLElement,
      camAngleValue: document.getElementById('hud-cam') as HTMLElement,
      firingCylinderValue: document.getElementById('hud-firing') as HTMLElement,
      firingOrderValue: orderDisplay as HTMLElement,
      cylinderDiagram: cylDiagram as HTMLElement,
      fpsValue: document.getElementById('hud-fps') as HTMLElement,
    };
  }

  /**
   * Update the HUD with current engine state.
   * @param dtSeconds - time delta for FPS calculation
   */
  public update(dtSeconds: number): void {
    const snapshot = this.simulation.getSnapshot();

    // Update RPM
    if (this.elements.rpmValue) {
      this.elements.rpmValue.textContent = Math.round(snapshot.rpm).toString();
    }

    // Update crank angle
    if (this.elements.crankAngleValue) {
      this.elements.crankAngleValue.textContent = `${Math.round(snapshot.crankAngleDeg)}°`;
    }

    // Update cam angle
    if (this.elements.camAngleValue) {
      this.elements.camAngleValue.textContent = `${Math.round(snapshot.camAngleDeg)}°`;
    }

    // Update firing cylinder
    if (this.elements.firingCylinderValue) {
      const cyl = snapshot.firingCylinder;
      this.elements.firingCylinderValue.textContent = cyl ? `#${cyl}` : '-';
    }

    // Update cylinder diagram colors
    for (const [cylId, cell] of this.cylinderCells) {
      const stroke = this.simulation.getCycle().getStroke(cylId);
      const label = STROKE_LABELS_KO[stroke];

      // Set background color based on stroke
      let bgColor: string;
      switch (stroke) {
        case 'intake': bgColor = 'rgba(74,144,226,0.3)'; break;
        case 'compression': bgColor = 'rgba(245,197,66,0.3)'; break;
        case 'power': bgColor = 'rgba(255,68,34,0.4)'; break;
        case 'exhaust': bgColor = 'rgba(138,138,138,0.3)'; break;
      }

      cell.style.background = bgColor;
      cell.title = `Cylinder ${cylId}: ${label}`;
    }

    // Update FPS (accumulate frames over 1 second)
    this.fpsFrameCount++;
    if (dtSeconds > 0) {
      const elapsed = dtSeconds;
      if (this.fpsFrameCount >= 30 && elapsed >= 1.0) {
        this.lastFps = Math.round(this.fpsFrameCount / elapsed);
        this.fpsFrameCount = 0;
        this.fpsLastTime += elapsed;
      } else if (elapsed >= 1.0) {
        this.fpsFrameCount = 0;
        this.fpsLastTime = 0;
      }
    }

    if (this.elements.fpsValue && this.lastFps > 0) {
      this.elements.fpsValue.textContent = this.lastFps.toString();
    }
  }

  /**
   * Get the cylinder diagram element.
   */
  public getCylinderDiagram(): HTMLElement | null {
    return this.elements.cylinderDiagram ?? null;
  }

  /**
   * Set a specific cylinder as active (highlighted).
   */
  public setActiveCylinder(cylId: number | null): void {
    for (const [id, cell] of this.cylinderCells) {
      if (cylId !== null && id === cylId) {
        cell.style.boxShadow = '0 0 12px rgba(255,107,53,0.5)';
        cell.style.borderColor = '#ff6b35';
      } else {
        cell.style.boxShadow = 'none';
        cell.style.borderColor = 'rgba(255,255,255,0.1)';
      }
    }
  }

  /**
   * Dispose of HUD resources.
   */
  public dispose(): void {
    this.cylinderCells.clear();
  }
}