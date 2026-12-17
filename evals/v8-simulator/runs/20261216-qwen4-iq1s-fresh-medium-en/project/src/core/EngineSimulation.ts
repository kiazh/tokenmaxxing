/**
 * EngineSimulation.ts
 *
 * The central engine state manager. Holds the crankshaft rotation angle,
 * RPM, engine running state, and all kinematic calculations.
 *
 * Design principles (from SPEC section 10):
 *   - Crank rotation angle is the Single Source of Truth.
 *   - All part positions derive from kinematic calculations, not interpolation.
 *   - Physics time (RPM-based) is separated from rendering FPS.
 */

import { FourStrokeCycle } from './FourStrokeCycle';
import {
  ENGINE_SPEC,
  buildCylinderLayout,
  computePistonPinPosition,
  computeCrankPinPosition,
  computeRodOrientation,
  computePistonVelocity,
  type CylinderLayout,
} from './EngineKinematics';

export interface EngineStateSnapshot {
  /** Crankshaft angle in degrees (0..720) */
  crankAngleDeg: number;
  /** Current RPM */
  rpm: number;
  /** Engine running flag */
  isRunning: boolean;
  /** Currently firing cylinder */
  firingCylinder: number | null;
  /** Camshaft angle in degrees */
  camAngleDeg: number;
  /** Per-cylinder piston axial positions */
  pistonPositions: Map<number, number>;
  /** Per-cylinder piston velocities */
  pistonVelocities: Map<number, number>;
}

/**
 * EngineSimulation — manages engine state and provides kinematic data.
 */
export class EngineSimulation {
  private cycle: FourStrokeCycle;
  private layout: CylinderLayout[];

  // Engine state
  private crankAngleDeg = 0;
  private rpm = 0;
  private _isRunning = false;
  private targetRpm = 0;

  // Time separation: physics uses real dt, rendering uses frame dt
  private lastPhysicsTime = 0;

  constructor() {
    this.cycle = new FourStrokeCycle();
    this.layout = buildCylinderLayout();
  }

  /** Get the shared cylinder layout. */
  getLayout(): CylinderLayout[] {
    return this.layout;
  }

  /** Get the four-stroke cycle manager. */
  getCycle(): FourStrokeCycle {
    return this.cycle;
  }

  /** Get current crank angle in degrees. */
  getCrankAngleDeg(): number {
    return this.crankAngleDeg;
  }

  /** Set crank angle directly (for step/scrub control). */
  setCrankAngleDeg(deg: number): void {
    this.crankAngleDeg = ((deg % 720) + 720) % 720;
    this.cycle.update(this.crankAngleDeg);
  }

  /** Get current RPM. */
  getRpm(): number {
    return this.rpm;
  }

  /** Set target RPM (engine will ramp toward this). */
  setTargetRpm(rpm: number): void {
    this.targetRpm = Math.max(0, Math.min(8000, rpm));
  }

  /** Get target RPM. */
  getTargetRpm(): number {
    return this.targetRpm;
  }

  /** Is the engine currently running? */
  isRunning(): boolean {
    return this._isRunning;
  }

  /** Start the engine. */
  start(): void {
    this._isRunning = true;
    this.rpm = this.targetRpm > 0 ? this.targetRpm : 800; // idle
  }

  /** Stop the engine. */
  stop(): void {
    this._isRunning = false;
    this.rpm = 0;
  }

  /** Toggle engine running state. */
  toggle(): boolean {
    if (this._isRunning) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  /**
   * Advance the engine by one physics step.
   * @param dtSeconds - real time delta in seconds
   */
  step(dtSeconds: number): void {
    if (!this._isRunning) {
      // Even when stopped, allow manual angle control via setCrankAngleDeg
      return;
    }

    // Ramp RPM toward target (smooth acceleration/deceleration)
    const rampRate = 2000; // RPM per second of change
    const diff = this.targetRpm - this.rpm;
    if (Math.abs(diff) > 1) {
      const step = Math.sign(diff) * Math.min(Math.abs(diff), rampRate * dtSeconds);
      this.rpm += step;
    }

    // Convert RPM to degrees per second:
    //   deg/s = RPM * 360 / 60 = RPM * 6
    const degPerSec = this.rpm * 6;
    this.crankAngleDeg = (this.crankAngleDeg + degPerSec * dtSeconds) % 720;

    // Update cycle state
    this.cycle.update(this.crankAngleDeg);
  }

  /**
   * Get a snapshot of the current engine state for HUD display.
   */
  getSnapshot(): EngineStateSnapshot {
    const crankRad = (this.crankAngleDeg * Math.PI) / 180;

    const pistonPositions = new Map<number, number>();
    const pistonVelocities = new Map<number, number>();

    for (const cyl of this.layout) {
      const result = computePistonPinPosition(crankRad, cyl);
      pistonPositions.set(cyl.id, result.axialPos);
      pistonVelocities.set(cyl.id, computePistonVelocity(crankRad, cyl));
    }

    return {
      crankAngleDeg: this.crankAngleDeg,
      rpm: this.rpm,
      isRunning: this._isRunning,
      firingCylinder: this.cycle.getFiringCylinder(),
      camAngleDeg: this.cycle.getCamAngle(crankRad) * 180 / Math.PI,
      pistonPositions,
      pistonVelocities,
    };
  }

  /**
   * Compute the world position of a piston pin for a given cylinder.
   */
  getPistonPinWorld(cylId: number): THREE.Vector3 {
    const cyl = this.layout.find((c) => c.id === cylId);
    if (!cyl) throw new Error(`Cylinder ${cylId} not found`);
    const crankRad = (this.crankAngleDeg * Math.PI) / 180;
    return computePistonPinPosition(crankRad, cyl).pinWorld;
  }

  /**
   * Compute the world position of a crank pin for a given cylinder.
   */
  getCrankPinWorld(cylId: number): THREE.Vector3 {
    const cyl = this.layout.find((c) => c.id === cylId);
    if (!cyl) throw new Error(`Cylinder ${cylId} not found`);
    const crankRad = (this.crankAngleDeg * Math.PI) / 180;
    return computeCrankPinPosition(crankRad, cyl);
  }

  /**
   * Compute rod orientation for a cylinder.
   */
  getRodOrientation(cylId: number): { direction: THREE.Vector3; midpoint: THREE.Vector3 } {
    const cyl = this.layout.find((c) => c.id === cylId);
    if (!cyl) throw new Error(`Cylinder ${cylId} not found`);
    const crankRad = (this.crankAngleDeg * Math.PI) / 180;
    const pistonPin = computePistonPinPosition(crankRad, cyl).pinWorld;
    const crankPin = computeCrankPinPosition(crankRad, cyl);
    return computeRodOrientation(pistonPin, crankPin);
  }

  /**
   * Reset the engine to initial state.
   */
  reset(): void {
    this.crankAngleDeg = 0;
    this.rpm = 0;
    this._isRunning = false;
    this.targetRpm = 0;
    this.cycle.reset();
  }
}

// Re-export THREE for convenience
import * as THREE from 'three';