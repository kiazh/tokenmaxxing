/**
 * EngineSimulation.ts
 * ------------------------------------------------------------------
 * The central engine-state controller.
 *
 * Holds the single source of truth — the crankshaft rotation angle — and
 * advances it from elapsed time at the requested RPM. Everything else
 * (pistons, rods, valves, camshafts) is derived from this angle by
 * EngineKinematics, so a change of RPM changes the speed of every linked
 * part together, automatically.
 *
 * Time handling: rendering FPS and physics time are kept separate. The
 * crank angle is advanced with an accumulator that uses real elapsed time
 * (scaled by the slow-motion factor), so the engine's rotational state
 * stays consistent even when the frame rate changes or frames are dropped.
 */

import {
  EngineGeometry,
  DEFAULT_GEOMETRY,
  CylinderInfo,
  buildCylinderTable,
  normalizeAngle,
  normalizeCycleAngle,
} from './EngineKinematics';
import { FourStrokeCycle, CylinderCycleState } from './FourStrokeCycle';

export type EngineRunState = 'stopped' | 'running';

export interface EngineSimulationOptions {
  geometry?: Partial<EngineGeometry>;
  initialRpm?: number;
  autoStart?: boolean;
}

/** Piston kinematic result (no Vector3 allocation per frame). */
export interface PistonKinematics {
  /** Piston pin position along the cylinder axis (m, from crank center). */
  axial: number;
  /** Piston pin world position components. */
  x: number;
  y: number;
  z: number;
  /** Reciprocating velocity along the cylinder axis (m/s). */
  velocity: number;
}

export interface EngineKinematicState {
  /** Normalized crank angle (radians, [0, 2π)). */
  theta: number;
  /** Per-cylinder cycle states. */
  cycleStates: CylinderCycleState[];
  /** Per-cylinder piston kinematics. */
  pistons: PistonKinematics[];
  /** Cylinder currently firing (ignition window), or null. */
  firingCylinder: number | null;
}

export class EngineSimulation {
  readonly geometry: EngineGeometry;
  readonly cylinders: CylinderInfo[];
  readonly cycle: FourStrokeCycle;

  private crankAngleRad = 0; // total accumulated rotation (can exceed 2π)
  private running = false;
  private _rpm = 0;
  private _timeScale = 1; // slow-motion factor (0.1, 0.25, 0.5, 1)
  private _direction = 1; // +1 forward, -1 reverse
  private accumulator = 0; // seconds of engine time accumulated

  constructor(options: EngineSimulationOptions = {}) {
    this.geometry = { ...DEFAULT_GEOMETRY, ...options.geometry };
    this.cylinders = buildCylinderTable(this.geometry);
    this.cycle = new FourStrokeCycle(this.cylinders);
    if (options.initialRpm !== undefined) this.setRpm(options.initialRpm);
    if (options.autoStart) this.start();
  }

  // ------------------------------------------------------------------
  // State accessors
  // ------------------------------------------------------------------

  get isRunning(): boolean {
    return this.running;
  }

  get rpm(): number {
    return this._rpm;
  }

  /** Current crank angle in degrees, normalized to [0, 720). */
  get crankAngleDeg(): number {
    return normalizeCycleAngle(this.crankAngleRad * (180 / Math.PI));
  }

  /** Current crank angle in radians, normalized to [0, 2π). */
  get crankAngleRadNormalized(): number {
    return normalizeAngle(this.crankAngleRad);
  }

  /** Camshaft angle in degrees (crank / 2), normalized to [0, 360). */
  get camAngleDeg(): number {
    // The camshaft rotates at exactly half the crank speed. We compute it
    // from the crank angle in degrees and normalize to [0, 360).
    const crankDeg = this.crankAngleRad * (180 / Math.PI);
    return ((crankDeg / 2) % 360 + 360) % 360;
  }

  get timeScale(): number {
    return this._timeScale;
  }

  get direction(): number {
    return this._direction;
  }

  /** Angular velocity of the crankshaft (rad/s) at the current RPM. */
  get omega(): number {
    return (this.rpm / 60) * 2 * Math.PI;
  }

  // ------------------------------------------------------------------
  // Controls
  // ------------------------------------------------------------------

  start(): void {
    this.running = true;
  }

  stop(): void {
    this.running = false;
    this.accumulator = 0;
  }

  toggle(): void {
    this.running = !this.running;
    if (this.running && this.rpm === 0) this.setRpm(1200);
  }

  setRpm(rpm: number): void {
    this._rpm = Math.max(0, Math.min(8000, rpm));
  }

  setTimeScale(scale: number): void {
    this._timeScale = Math.max(0.01, Math.min(2, scale));
  }

  setDirection(dir: number): void {
    this._direction = dir >= 0 ? 1 : -1;
  }

  /** Set the crank angle directly (degrees). Used for scrubbing/stepping. */
  setCrankAngleDeg(deg: number): void {
    this.crankAngleRad = deg * (Math.PI / 180);
    this.accumulator = 0;
  }

  /** Advance the engine by one degree of crank rotation. */
  stepDegrees(): void {
    this.crankAngleRad += (1 * Math.PI) / 180;
    this.accumulator = 0;
  }

  /**
   * Advance the simulation by `dtSeconds` of real time. The crank angle is
   * advanced with an accumulator so that dropped frames do not corrupt the
   * engine's rotational state.
   */
  update(dtSeconds: number): void {
    if (!this.running || this.rpm <= 0) return;

    // Accumulate engine-time (real time scaled by slow-motion factor).
    this.accumulator += dtSeconds * this.timeScale;

    // Cap the accumulator to avoid huge jumps after long pauses.
    const maxAccum = 0.25; // seconds
    if (this.accumulator > maxAccum) this.accumulator = maxAccum;

    const omega = this.omega * this.direction;
    this.crankAngleRad += omega * this.accumulator;
    this.accumulator = 0;
  }

  /**
   * Compute the full kinematic state of the engine at the current crank
   * angle. Returns piston positions, rod poses, valve lifts and stroke
   * states — everything the renderer needs. All computation is inline
   * (no per-frame Vector3 allocation) for performance.
   */
  getKinematicState(): EngineKinematicState {
    const theta = this.crankAngleRadNormalized;
    const cycleStates = this.cycle.getState(this.crankAngleDeg);

    const pistons: PistonKinematics[] = [];
    for (const cyl of this.cylinders) {
      pistons.push(computePistonKinematics(cyl, theta, this.geometry));
    }

    return {
      theta,
      cycleStates,
      pistons,
      firingCylinder: this.cycle.getFiringCylinder(this.crankAngleDeg),
    };
  }
}

/**
 * Inline slider-crank computation for one cylinder. Mirrors the functions
 * in EngineKinematics but avoids allocating Vector3s every frame.
 */
function computePistonKinematics(
  cyl: CylinderInfo,
  theta: number,
  geo: EngineGeometry,
): PistonKinematics {
  const phase = cyl.crankPin * (Math.PI / 2); // cross-plane pin phase
  const a = theta + phase;
  const R = geo.crankRadius;

  // Crank pin position in the XY plane (crank plane perpendicular to Z).
  const qx = R * Math.cos(a);
  const qy = R * Math.sin(a);

  const u = cyl.axis; // cylinder axis unit vector (x, y components)
  // v: unit vector perpendicular to u in the XY plane.
  const vx = -u.y;
  const vy = u.x;

  const dotU = qx * u.x + qy * u.y;
  const dotV = qx * vx + qy * vy;
  const L2 = geo.rodLength * geo.rodLength;
  const disc = Math.max(0, L2 - dotV * dotV);
  const s = dotU + Math.sqrt(disc);

  // Piston pin world position (cylinder axis direction * s + cylinder z).
  const px = u.x * s;
  const py = u.y * s;
  const pz = cyl.z;

  // Velocity: ds/dtheta * omega. We return ds/dtheta; the caller multiplies
  // by omega when needed (see EngineSimulation.omega).
  const dqx = -R * Math.sin(a);
  const dqy = R * Math.cos(a);
  const dqU = dqx * u.x + dqy * u.y;
  const dqV = dqx * vx + dqy * vy;
  const sqrtDisc = Math.sqrt(disc);
  const dsdtheta =
    sqrtDisc > 1e-9 ? dqU + (dqV * dqV) / sqrtDisc : dqU;

  return { axial: s, x: px, y: py, z: pz, velocity: dsdtheta };
}