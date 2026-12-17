import { EngineKinematics, DEG2RAD } from "./EngineKinematics";
import { FourStrokeCycle, CylinderCycleState } from "./FourStrokeCycle";

/**
 * EngineSimulation — the Single Source of Truth for engine state.
 *
 * All components read this object's crank rotation angle to compute their
 * positions. The simulation advances the crank angle using a fixed-timestep
 * accumulator so that the engine's rotational state stays consistent even
 * when the render frame rate changes (physics time is decoupled from render
 * FPS).
 */

export interface EngineSimulationOptions {
  crankRadius?: number;
  rodLength?: number;
  bankAngleDeg?: number;
  pinSpacingZ?: number;
  /** Initial RPM. */
  rpm?: number;
  /** Fixed physics timestep (seconds). */
  physicsStep?: number;
  /** Whether the engine should be running on page load. */
  running?: boolean;
  /** Slow-motion time scale applied to the simulation. */
  timeScale?: number;
}

export class EngineSimulation {
  readonly kinematics: EngineKinematics;
  readonly cycle: FourStrokeCycle;

  /** Current crankshaft rotation angle in radians (mod 2π for kinematics). */
  crankAngleRad = 0;
  /** Total rotation angle (can exceed 2π) — used for cycle tracking. */
  private totalRotationRad = 0;

  /** Target RPM (user-set). */
  rpm = 0;
  /** Whether the engine is running. */
  running = false;
  /** Pause/hold state — when true, update() returns early without advancing physics. */
  paused = false;
  /** Rotation direction: +1 = CW (positive Z), −1 = CCW. */
  direction = 1;
  /** Slow-motion time scale (0.1, 0.25, 0.5, 1). */
  timeScale = 1;

  /** Current angular velocity in rad/s (derived from RPM * direction). */
  private omegaRadPerSec = 0;

  /** Fixed-timestep accumulator for decoupled physics. */
  private accumulator = 0;
  private readonly physicsStep: number;

  /** Cached per-cylinder cycle states (updated each frame). */
  private cylinderStates: CylinderCycleState[] = [];

  constructor(opts: EngineSimulationOptions = {}) {
    this.kinematics = new EngineKinematics({
      crankRadius: opts.crankRadius,
      rodLength: opts.rodLength,
      bankAngleDeg: opts.bankAngleDeg,
      pinSpacingZ: opts.pinSpacingZ,
    });
    this.cycle = new FourStrokeCycle(this.kinematics);
    this.physicsStep = opts.physicsStep ?? 1 / 240; // 240 Hz physics
    this.rpm = opts.rpm ?? 1200;
    this.running = opts.running ?? true;
    this.timeScale = opts.timeScale ?? 0.1;

    if (this.running) {
      this.omegaRadPerSec =
        (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;
    } else {
      this.omegaRadPerSec = 0;
    }

    this.refreshCycleStates();
  }

  /**
   * Advance the simulation by `dtSeconds` (wall-clock, render time).
   * Uses a fixed-timestep accumulator so engine rotation is consistent
   * regardless of frame rate.
   */
  update(dtSeconds: number): void {
    // Clamp dt to avoid huge jumps on tab-away / first frame.
    const dt = Math.min(dtSeconds, 0.2);

    if (this.paused) {
      return;
    }

    if (!this.running) {
      this.omegaRadPerSec = 0;
      return;
    }

    // Angular velocity from RPM: ω = 2π * RPM / 60 (rad/s), scaled by direction.
    this.omegaRadPerSec =
      (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;

    // Fixed-timestep integration.
    this.accumulator += dt;
    let steps = 0;
    const maxSteps = 24; // avoid spiral of death
    while (this.accumulator >= this.physicsStep && steps < maxSteps) {
      this.integrate(this.physicsStep);
      this.accumulator -= this.physicsStep;
      steps++;
    }
    // Carry over remainder (not consumed) so sub-step precision is preserved.

    this.refreshCycleStates();
  }

  private integrate(dt: number): void {
    const dTheta = this.omegaRadPerSec * dt;
    this.crankAngleRad += dTheta;
    this.totalRotationRad += dTheta;
  }

  /** Recompute cached cylinder cycle states from the current angle. */
  private refreshCycleStates(): void {
    const cycleAngleDeg = this.cycle.cycleAngleFromCrank(this.crankAngleRad);
    this.cylinderStates = this.cycle.computeAllStates(
      this.crankAngleRad,
      cycleAngleDeg,
    );
  }

  /** Get the current cycle angle (0..720°). */
  get cycleAngleDeg(): number {
    return this.cycle.cycleAngleFromCrank(this.crankAngleRad);
  }

  /** Get per-cylinder cycle states. */
  getCylinderStates(): CylinderCycleState[] {
    if (this.cylinderStates.length === 0) this.refreshCycleStates();
    return this.cylinderStates;
  }

  /** Currently firing cylinder (1..8). Always meaningful, even when stopped or manually cranked. */
  get firingCylinder(): number {
    return this.cycle.firingCylinderAt(this.cycleAngleDeg);
  }

  /** Set RPM (clamped 0..8000). */
  setRpm(rpm: number): void {
    this.rpm = Math.max(0, Math.min(8000, rpm));
  }

  /** Toggle engine running state. */
  toggleRunning(): boolean {
    this.running = !this.running;
    if (this.running) {
      this.paused = false;
      if (this.rpm <= 0) this.setRpm(1200);
      this.omegaRadPerSec =
        (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;
    } else {
      this.omegaRadPerSec = 0;
    }
    return this.running;
  }

  /** Start the engine (optionally at a given RPM). */
  start(rpm?: number): void {
    this.running = true;
    this.paused = false;
    if (rpm !== undefined) {
      this.setRpm(rpm);
    } else if (this.rpm <= 0) {
      this.setRpm(1200);
    }
    this.omegaRadPerSec =
      (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;
  }

  /** Stop the engine. */
  stop(): void {
    this.running = false;
    this.omegaRadPerSec = 0;
  }

  /** Reset the simulation to initial state. */
  reset(): void {
    this.crankAngleRad = 0;
    this.totalRotationRad = 0;
    this.accumulator = 0;
    this.running = true;
    this.paused = false;
    this.setRpm(1200);
    this.setTimeScale(0.1);
    this.omegaRadPerSec =
      (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;
    this.refreshCycleStates();
  }

  /** Toggle pause/hold state. Returns the new paused flag. */
  togglePaused(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  /** Set pause/hold state directly. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Set the crank angle directly (degrees, 0..720). Pauses rotation. */
  setCrankAngleDeg(deg: number): void {
    const clamped = ((deg % 720) + 720) % 720;
    this.crankAngleRad = clamped * DEG2RAD;
    this.totalRotationRad = clamped * DEG2RAD;
    this.accumulator = 0;
    this.refreshCycleStates();
  }

  /** Step the crank by one degree (forward or backward). */
  stepByDegrees(deg: number): void {
    const cur = this.crankAngleRad;
    this.crankAngleRad += deg * DEG2RAD;
    this.totalRotationRad += deg * DEG2RAD;
    this.refreshCycleStates();
  }

  /** Set slow-motion time scale. */
  setTimeScale(scale: number): void {
    this.timeScale = Math.max(0.01, Math.min(1, scale));
  }

  /** Toggle rotation direction. Returns the new direction. */
  toggleDirection(): number {
    this.direction *= -1;
    return this.direction;
  }

  /** Current angular velocity (rad/s). */
  get omega(): number {
    return this.omegaRadPerSec;
  }

  /** Get kinematic state for one cylinder at the current angle. */
  getPistonState(cylinderId: number) {
    const cyl = this.kinematics.cylinders.find((c) => c.id === cylinderId)!;
    const nominalOmega =
      (2 * Math.PI * this.rpm) / 60 * this.timeScale * this.direction;
    return this.kinematics.computePistonState(
      cyl,
      this.crankAngleRad,
      nominalOmega,
    );
  }
}
