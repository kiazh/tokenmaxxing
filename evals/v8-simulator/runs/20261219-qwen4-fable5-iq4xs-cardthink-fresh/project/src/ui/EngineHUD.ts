// Real-time information HUD: RPM, crank angle, cam angle, firing cylinder,
// firing order, per-cylinder stroke state, piston position and velocity,
// FPS and the 8-cylinder state diagram with color-coded cells.

import type { EngineState } from "../core/EngineSimulation";
import { FIRING_ORDER, cylinderState } from "../core/FourStrokeCycle";
import type { CylinderState } from "../core/FourStrokeCycle";

const STROKE_COLOR: Record<string, string> = {
  인테이크: "rgba(66, 133, 244, 0.45)",
  컴프레션: "rgba(251, 190, 5, 0.45)",
  파워: "rgba(234, 67, 53, 0.5)",
  엑조스트: "rgba(154, 160, 166, 0.4)",
};

export class EngineHUD {
  private els: Record<string, HTMLElement> = {};
  private cells: HTMLElement[] = [];

  constructor(root: Document) {
    const ids = [
      "hud-rpm",
      "hud-crank",
      "hud-cam",
      "hud-fire",
      "hud-order",
      "hud-fps",
      "crank-display",
      "state-info",
      "stroke-cells",
      "rotation-direction",
    ];
    for (const id of ids) this.els[id] = document.getElementById(id)!;
    const order = this.els["hud-order"];
    order.textContent = FIRING_ORDER.join(" → ");
    const cellsBox = this.els["stroke-cells"];
    for (let i = 0; i < 8; i++) {
      const cell = document.createElement("div");
      cell.className = "stroke-cell";
      const label = document.createElement("span");
      label.textContent = `#${i + 1}`;
      const state = document.createElement("small");
      state.textContent = "-";
      cell.append(label, state);
      cellsBox.appendChild(cell);
      this.cells.push(cell);
    }
  }

  update(state: EngineState, dt: number, pistonInfo: { position: number; velocity: number }[], fps: number): void {
    this.els["hud-rpm"].textContent = `${Math.round(state.rpm)}`;
    this.els["hud-crank"].textContent = `${state.crankAngle.toFixed(1)}°`;
    this.els["hud-cam"].textContent = `${(state.crankAngle / 2).toFixed(1)}°`;
    this.els["hud-fps"].textContent = `${fps}`;
    this.els["crank-display"].textContent = `Current crank: ${state.crankAngle.toFixed(1)}°`;

    for (let i = 0; i < 8; i++) {
      const cyl: CylinderState = cylinderState(state.crankAngle, i + 1);
      const cell = this.cells[i];
      const small = cell.querySelector("small") as HTMLElement;
      small.textContent = cyl.stroke;
      cell.style.background = STROKE_COLOR[cyl.stroke] ?? "";
    }
    const first = pistonInfo[0];
    this.els["state-info"].textContent = first
      ? `Piston 1 position: ${first.position.toFixed(3)}, velocity: ${first.velocity.toFixed(3)}`
      : "Piston 1 position: -";
    this.els["rotation-direction"].textContent = state.crankAngle >= 0
      ? "Rotation direction: forward (ccw)"
      : "Rotation direction: reverse (cw)";
    void dt;
  }
}
