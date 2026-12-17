/**
 * FourStrokeCycle.ts
 * ------------------------------------------------------------------
 * Tracks the 720° operating cycle of the V8 engine.
 *
 * The cycle is driven by the crank angle (single source of truth). For each
 * cylinder we compute:
 *   - its stroke state (intake / compression / power / exhaust)
 *   - its cycle angle relative to its own compression TDC
 *   - valve lifts from the cam profile
 *   - the firing event (ignition) timing
 *
 * Firing order: 1 -> 8 -> 4 -> 3 -> 6 -> 5 -> 7 -> 2 (90° crank intervals).
 * Each cylinder performs exactly one power stroke per 720°.
 */

import {
  CylinderInfo,
  StrokeState,
  normalizeCycleAngle,
  valveLifts,
} from './EngineKinematics';

export interface CylinderCycleState {
  /** Cylinder id (1..8). */
  id: number;
  /** Current stroke state. */
  stroke: StrokeState;
  /** Cycle angle relative to this cylinder's compression TDC (0..720°). */
  cycleAngle: number;
  /** Intake valve lift (0..1). */
  intakeLift: number;
  /** Exhaust valve lift (0..1). */
  exhaustLift: number;
  /** True when this cylinder is currently in the power stroke. */
  inPowerStroke: boolean;
}

export class FourStrokeCycle {
  constructor(private readonly cylinders: CylinderInfo[]) {}

  /**
   * Compute the full cycle state for all cylinders at a given crank angle
   * (degrees, any value — normalized internally).
   */
  getState(crankAngleDeg: number): CylinderCycleState[] {
    const out: CylinderCycleState[] = [];
    for (const cyl of this.cylinders) {
      const cycleAngle = normalizeCycleAngle(
        crankAngleDeg - cyl.compressionTdc,
      );
      const vt = valveLifts(cycleAngle, {
        crankRadius: 0,
        rodLength: 0,
        bankAngle: 0,
        cylinderSpacing: 0,
        pistonPinOffset: 0,
        boreRadius: 0,
        pistonRadius: 0,
      });

      out.push({
        id: cyl.id,
        stroke: strokeOf(cycleAngle),
        cycleAngle,
        intakeLift: vt.intakeLift,
        exhaustLift: vt.exhaustLift,
        inPowerStroke: strokeOf(cycleAngle) === 'power',
      });
    }
    return out;
  }

  /**
   * Determine which cylinder is currently firing (ignition) given a crank
   * angle. Returns the cylinder id or null if no ignition window is active.
   */
  getFiringCylinder(crankAngleDeg: number): number | null {
    const window = 5; // degrees of crank rotation around TDC
    for (const cyl of this.cylinders) {
      let d = crankAngleDeg - cyl.compressionTdc;
      d = ((d % 720) + 720) % 720;
      if (d > 360) d -= 720;
      if (Math.abs(d) <= window) return cyl.id;
    }
    return null;
  }

  /**
   * Get the firing order as a list of crank angles at which each cylinder
   * fires (for HUD display).
   */
  getFiringOrderAngles(): { cylinder: number; angle: number }[] {
    const out = [];
    for (const cyl of this.cylinders) {
      out.push({ cylinder: cyl.id, angle: cyl.compressionTdc });
    }
    return out;
  }
}

function strokeOf(cycleAngle: number): StrokeState {
  const ca = ((cycleAngle % 720) + 720) % 720;
  if (ca < 180) return 'power';
  if (ca < 360) return 'exhaust';
  if (ca < 540) return 'intake';
  return 'compression';
}