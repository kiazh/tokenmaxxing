// Engine UI controls wired to the shared engine state. The RPM slider
// (0-8000 RPM), start/stop and slow-motion options update the state; every
// engine part position derives from the single crank angle.

import type { EngineState } from "../core/EngineSimulation";

export interface ControlsCallbacks {
  onStateChange: (state: EngineState) => void;
}

export class EngineControls {
  private rpmSlider: HTMLInputElement;
  private rpmValue: HTMLElement;
  private startButton: HTMLButtonElement;
  private cycleSelect: HTMLSelectElement;
  private crankInput: HTMLInputElement;
  private crankDisplay: HTMLElement;

  constructor(private state: EngineState, private callbacks: ControlsCallbacks) {
    this.rpmSlider = document.getElementById("rpm-slider") as HTMLInputElement;
    this.rpmValue = document.getElementById("rpm-value") as HTMLElement;
    this.startButton = document.getElementById("btn-start") as HTMLButtonElement;
    this.cycleSelect = document.getElementById("cycle-select") as HTMLSelectElement;
    this.crankInput = document.getElementById("crank-input") as HTMLInputElement;
    this.crankDisplay = document.getElementById("crank-display") as HTMLElement;

    this.rpmSlider.addEventListener("input", () => {
      const rpm = Number(this.rpmSlider.value);
      this.state.rpm = rpm;
      this.rpmValue.textContent = `${rpm}`;
      this.callbacks.onStateChange(this.state);
    });

    this.startButton.addEventListener("click", () => {
      this.state.running = !this.state.running;
      this.startButton.textContent = "Start / Stop";
      this.callbacks.onStateChange(this.state);
    });

    this.cycleSelect.addEventListener("change", () => {
      this.state.speedFactor = Number(this.cycleSelect.value);
      this.callbacks.onStateChange(this.state);
    });

    this.crankInput.addEventListener("change", () => {
      const value = Number(this.crankInput.value);
      this.state.crankAngle = ((value % 720) + 720) % 720;
      this.callbacks.onStateChange(this.state);
    });
  }

  /** Frame-by-frame or 1-degree step, driven by real-time integration. */
  stepBy(degrees: number): void {
    this.state.crankAngle = (this.state.crankAngle + degrees) % 720;
    if (this.state.crankAngle < 0) this.state.crankAngle += 720;
    this.callbacks.onStateChange(this.state);
  }

  syncFromUi(): void {
    const rpm = this.state.rpm;
    this.rpmSlider.value = `${rpm}`;
    this.rpmValue.textContent = `${rpm}`;
    this.crankInput.value = `${Math.round(this.state.crankAngle)}`;
    this.crankDisplay.textContent = `Crank angle: ${this.state.crankAngle.toFixed(1)}°`;
  }
}
