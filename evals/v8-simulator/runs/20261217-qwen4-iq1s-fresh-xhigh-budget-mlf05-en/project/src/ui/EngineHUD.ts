import * as THREE from "three";
import { EngineSimulation } from "../core/EngineSimulation";
import { STROKE_COLORS, STROKES, type StrokeState } from "../core/FourStrokeCycle";

/** Korean stroke labels for the HUD */
const STROKE_LABELS: Record<StrokeState, string> = {
  intake: "흡입",
  compression: "압축",
  power: "폭발",
  exhaust: "배기",
};

/**
 * Updates the left-side engine information HUD in real time.
 * Shows RPM, crank angle, cam angle, firing cylinder, firing order,
 * FPS, per-cylinder stroke states (color-coded diagram), and piston
 * position/velocity.
 */
export class EngineHUD {
  private sim: EngineSimulation;
  private dom: Record<string, HTMLElement>;
  private cylCells: Map<number, HTMLElement> = new Map();
  private pistonInfoCells: Map<number, HTMLElement> = new Map();

  // FPS tracking (separate from physics time)
  private fpsFrames = 0;
  private fpsLastTime = performance.now();
  private fpsValue = 0;

  constructor(sim: EngineSimulation, dom: Record<string, HTMLElement>) {
    this.sim = sim;
    this.dom = dom;
    this.buildCylinderDiagram();
    this.buildPistonInfo();
  }

  private buildCylinderDiagram(): void {
    const container = this.dom["cylinder-diagram"];
    // Bank layout: left column = bank A (1,3,5,7), right column = bank B (2,4,6,8)
    const order = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const idx of order) {
      const cell = document.createElement("div");
      cell.className = "cyl-cell";
      cell.innerHTML = `<span class="cyl-num">${idx}</span><span class="cyl-stroke">-</span>`;
      container.appendChild(cell);
      this.cylCells.set(idx, cell);
    }
  }

  private buildPistonInfo(): void {
    const container = this.dom["piston-info"];
    for (let idx = 1; idx <= 8; idx++) {
      const row = document.createElement("div");
      row.textContent = `#${idx}: pos - mm / vel - mm/s`;
      container.appendChild(row);
      this.pistonInfoCells.set(idx, row);
    }
  }

  /** Update the HUD each frame */
  update(dt: number): void {
    // FPS (rendering frame rate, tracked separately from physics)
    this.fpsFrames++;
    const now = performance.now();
    const elapsed = now - this.fpsLastTime;
    if (elapsed >= 1000) {
      this.fpsValue = Math.round(this.fpsFrames * 1000 / elapsed);
      this.fpsFrames = 0;
      this.fpsLastTime = now;
    }

    // Engine values
    this.dom["hud-rpm"].textContent = String(Math.round(this.sim.state.rpm));
    this.dom["hud-crank-angle"].textContent = `${Math.round(this.sim.state.crankAngleDeg)}°`;
    this.dom["hud-cam-angle"].textContent = `${Math.round(this.sim.getCamshaftAngle())}°`;

    const firing = this.sim.getCurrentFiringCylinder();
    this.dom["hud-firing-cyl"].textContent = String(firing);
    this.dom["hud-fps"].textContent = String(this.fpsValue);

    // Per-cylinder stroke states (color-coded, updating in real time)
    for (const [idx, cell] of this.cylCells) {
      const data = this.sim.getCylinderData(idx);
      const stroke = data.stroke;
      const color = STROKE_COLORS[stroke];
      const label = STROKE_LABELS[stroke];

      cell.style.background = `rgba(${Math.round((color >> 8) & 0xff)}, ${Math.round((color >> 16) & 0xff)}, ${Math.round(color & 0xff)}, 0.25)`;
      cell.style.borderColor = `#${color.toString(16).padStart(6, "0")}`;
      const strokeEl = cell.querySelector(".cyl-stroke") as HTMLElement;
      if (strokeEl) strokeEl.textContent = label;

      // Highlight the firing cylinder
      if (firing === idx) {
        cell.style.boxShadow = `0 0 8px rgba(${Math.round((color >> 8) & 0xff)}, ${Math.round((color >> 16) & 0xff)}, ${Math.round(color & 0xff)}, 0.6)`;
      } else {
        cell.style.boxShadow = "none";
      }
    }

    // Piston position / velocity
    for (const [idx, row] of this.pistonInfoCells) {
      const data = this.sim.getCylinderData(idx);
      row.textContent = `#${idx}: pos ${data.pistonPositionMm.toFixed(1)} mm / vel ${data.pistonVelocityMmPerS.toFixed(1)} mm/s`;
    }
  }

  getFps(): number {
    return this.fpsValue;
  }
}