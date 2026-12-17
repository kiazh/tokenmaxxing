import * as THREE from "three";
import {
  ENGINE_SPECS,
  computeCylinderKinematics,
  computePistonPosition,
  computePistonVelocity,
  getCurrentFiringCylinder,
  type CylinderKinematics,
} from "./EngineKinematics";
import {
  getStrokeState,
  computeValveLift,
  DEFAULT_VALVE_TIMING,
  type StrokeState,
  type ValveTiming,
} from "./FourStrokeCycle";

/** Engine operating state shared by all components */
export interface EngineState {
  /** Crankshaft rotation angle in degrees (0-720 cycle) */
  crankAngleDeg: number;
  /** Target RPM */
  rpm: number;
  /** Is the engine running? */
  isRunning: boolean;
  /** Time scale multiplier (slow motion) */
  timeScale: number;
  /** Rotation direction: 1 = forward, -1 = reverse */
  direction: number;
  /** Elapsed simulation time in seconds (for consistent physics) */
  simTime: number;
}

/** Per-cylinder computed data exposed to components and HUD */
export interface CylinderRuntimeData {
  kinematics: CylinderKinematics;
  stroke: StrokeState;
  pistonPositionMm: number;
  pistonVelocityMmPerS: number;
  valveLifts: { intake: number; exhaust: number };
  isFiring: boolean;
}

/**
 * Central engine simulation. All moving parts derive their transforms
 * from this object's crank angle (single source of truth).
 */
export class EngineSimulation {
  readonly state: EngineState;
  readonly cylinders: CylinderKinematics[];
  private valveTiming: ValveTiming = DEFAULT_VALVE_TIMING;
  private maxValveLiftMm = 8;

  constructor(options?: Partial<EngineState>) {
    this.state = {
      crankAngleDeg: 0,
      rpm: 1200,
      isRunning: true,
      timeScale: 1,
      direction: 1,
      simTime: 0,
      ...options,
    };
    this.cylinders = computeCylinderKinematics();
  }

  /** Advance the simulation by dt seconds (physics time, not frame time) */
  update(dt: number): void {
    if (!this.state.isRunning) return;

    const omega = (this.state.rpm * 2 * Math.PI) / 60; // rad/s
    const dAngleDeg = (omega * dt * this.state.timeScale * this.state.direction * 180) / Math.PI;

    this.state.crankAngleDeg = ((this.state.crankAngleDeg + dAngleDeg) % 720 + 720) % 720;
    this.state.simTime += dt;
  }

  /** Set crank angle directly (scrubbing / step mode) */
  setCrankAngle(deg: number): void {
    this.state.crankAngleDeg = ((deg % 720) + 720) % 720;
  }

  /** Step the engine by a fixed degree increment */
  step(deg: number): void {
    this.setCrankAngle(this.state.crankAngleDeg + deg * this.state.direction);
  }

  start(): void {
    this.state.isRunning = true;
  }

  stop(): void {
    this.state.isRunning = false;
  }

  toggle(): void {
    this.state.isRunning = !this.state.isRunning;
  }

  setRpm(rpm: number): void {
    this.state.rpm = Math.max(0, Math.min(8000, rpm));
  }

  setTimeScale(ts: number): void {
    this.state.timeScale = ts;
  }

  reverseDirection(): void {
    this.state.direction *= -1;
  }

  /** Get runtime data for a specific cylinder */
  getCylinderData(index: number): CylinderRuntimeData {
    const cyl = this.cylinders.find((c) => c.index === index);
    if (!cyl) throw new Error(`Unknown cylinder ${index}`);

    const { s } = computePistonPosition(
      (this.state.crankAngleDeg * Math.PI) / 180,
      cyl,
      ENGINE_SPECS.crankRadiusMm,
      ENGINE_SPECS.rodLengthMm
    );
    const vel = computePistonVelocity(
      (this.state.crankAngleDeg * Math.PI) / 180,
      cyl,
      ENGINE_SPECS.crankRadiusMm,
      ENGINE_SPECS.rodLengthMm,
      this.state.rpm
    );
    const lifts = computeValveLift(cyl, this.state.crankAngleDeg, this.valveTiming, this.maxValveLiftMm);

    return {
      kinematics: cyl,
      stroke: getStrokeState(cyl, this.state.crankAngleDeg),
      pistonPositionMm: s,
      pistonVelocityMmPerS: vel,
      valveLifts: { intake: lifts.intakeLift, exhaust: lifts.exhaustLift },
      isFiring: this.getCurrentFiringCylinder() === index,
    };
  }

  /** Get runtime data for all cylinders */
  getAllCylinderData(): CylinderRuntimeData[] {
    return this.cylinders.map((c) => this.getCylinderData(c.index));
  }

  /** Currently firing cylinder number */
  getCurrentFiringCylinder(): number {
    return getCurrentFiringCylinder(this.state.crankAngleDeg, this.cylinders);
  }

  /** Camshaft angle in degrees */
  getCamshaftAngle(): number {
    return (this.state.crankAngleDeg * ENGINE_SPECS.camshaftRatio) % 360;
  }

  setValveTiming(t: ValveTiming): void {
    this.valveTiming = t;
  }

  setMaxValveLift(mm: number): void {
    this.maxValveLiftMm = mm;
  }
}