/**
 * EngineControls.ts
 *
 * Manages engine control parameters:
 *   - Engine start/stop
 *   - RPM slider (0-8000)
 *   - Slow motion (0.1x / 0.25x / 0.5x / 1x)
 *   - Direct crankshaft angle control (0-720°)
 *   - Frame-by-frame or 1-degree step
 *   - Engine rotation direction indicator
 *   - Current firing cylinder indicator
 *   - Current crank rotation angle display
 */

import { EngineSimulation } from '../core/EngineSimulation';

export interface ControlState {
  /** Current RPM */
  rpm: number;
  /** Slow motion factor */
  slowMotionFactor: number;
  /** Crank angle in degrees */
  crankAngleDeg: number;
  /** Whether engine is running */
  isRunning: boolean;
  /** Firing cylinder */
  firingCylinder: number | null;
}

/**
 * EngineControls — manages the control interface state and callbacks.
 */
export class EngineControls {
  private simulation: EngineSimulation;
  private slowMotionFactor = 1.0;
  private stepMode = false;
  private stepAngle = 1; // degrees per step

  constructor(simulation: EngineSimulation) {
    this.simulation = simulation;
  }

  /**
   * Get the current control state.
   */
  public getState(): ControlState {
    const snapshot = this.simulation.getSnapshot();
    return {
      rpm: snapshot.rpm,
      slowMotionFactor: this.slowMotionFactor,
      crankAngleDeg: snapshot.crankAngleDeg,
      isRunning: snapshot.isRunning,
      firingCylinder: snapshot.firingCylinder,
    };
  }

  /**
   * Set RPM via slider.
   */
  public setRpm(rpm: number): void {
    this.simulation.setTargetRpm(rpm);
  }

  /**
   * Set slow motion factor.
   */
  public setSlowMotionFactor(factor: number): void {
    this.slowMotionFactor = Math.max(0.1, Math.min(1.0, factor));
  }

  /**
   * Get current slow motion factor.
   */
  public getSlowMotionFactor(): number {
    return this.slowMotionFactor;
  }

  /**
   * Set crank angle directly (scrub control).
   */
  public setCrankAngle(deg: number): void {
    this.simulation.setCrankAngleDeg(deg);
  }

  /**
   * Get current crank angle.
   */
  public getCrankAngle(): number {
    return this.simulation.getCrankAngleDeg();
  }

  /**
   * Toggle engine running state.
   */
  public toggleEngine(): boolean {
    return this.simulation.toggle();
  }

  /**
   * Start the engine.
   */
  public startEngine(): void {
    this.simulation.start();
  }

  /**
   * Stop the engine.
   */
  public stopEngine(): void {
    this.simulation.stop();
  }

  /**
   * Enable step mode (frame-by-frame).
   */
  public enableStepMode(enabled: boolean): void {
    this.stepMode = enabled;
  }

  /**
   * Check if step mode is enabled.
   */
  public isStepMode(): boolean {
    return this.stepMode;
  }

  /**
   * Set step angle (1 degree or frame-by-frame).
   */
  public setStepAngle(deg: number): void {
    this.stepAngle = Math.max(0.1, Math.min(90, deg));
  }

  /**
   * Get step angle.
   */
  public getStepAngle(): number {
    return this.stepAngle;
  }

  /**
   * Perform one step (advance crank by stepAngle degrees).
   */
  public step(): void {
    if (!this.stepMode) return;
    const currentAngle = this.simulation.getCrankAngleDeg();
    const newAngle = (currentAngle + this.stepAngle) % 720;
    this.simulation.setCrankAngleDeg(newAngle);
  }

  /**
   * Get the engine rotation direction indicator text.
   */
  public getRotationDirection(): string {
    if (!this.simulation.isRunning()) return '정지 (Stopped)';
    return '시계 방향 (Clockwise)';
  }

  /**
   * Check if the engine is currently running.
   */
  public isRunning(): boolean {
    return this.simulation.isRunning();
  }

  /**
   * Get the current firing cylinder display.
   */
  public getFiringCylinderDisplay(): string {
    const cyl = this.simulation.getCycle().getFiringCylinder();
    if (cyl === null) return '-';
    return `#${cyl}`;
  }

  /**
   * Reset all controls to default.
   */
  public reset(): void {
    this.slowMotionFactor = 1.0;
    this.stepMode = false;
    this.simulation.reset();
  }

  /**
   * Get the simulation reference (for external use).
   */
  public getSimulation(): EngineSimulation {
    return this.simulation;
  }
}