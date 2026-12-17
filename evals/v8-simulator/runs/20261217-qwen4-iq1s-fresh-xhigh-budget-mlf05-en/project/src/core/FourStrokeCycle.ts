import * as THREE from "three";
import { ENGINE_SPECS, type CylinderKinematics } from "./EngineKinematics";

/** Stroke states of a four-stroke cycle */
export const STROKES = ["intake", "compression", "power", "exhaust"] as const;
export type StrokeState = (typeof STROKES)[number];

/** Stroke colors used in the HUD and cylinder state visualization */
export const STROKE_COLORS: Record<StrokeState, number> = {
  intake: 0x3b82f6, // blue
  compression: 0x10b981, // green
  power: 0xef4444, // red
  exhaust: 0x9ca3af, // gray
};

/**
 * Determine the stroke state of a cylinder given its crank angle
 * within the 720-degree cycle.
 *
 * The cycle is referenced to each cylinder's own TDC (ignition point):
 *   0-180 deg:   intake stroke (piston moving down, intake valve open)
 *   180-360 deg: compression stroke (piston moving up, both valves closed)
 *   360-540 deg: power stroke (ignition at 360, piston moving down)
 *   540-720 deg: exhaust stroke (piston moving up, exhaust valve open)
 */
export function getStrokeState(cyl: CylinderKinematics, crankAngleDeg: number): StrokeState {
  // Relative angle from this cylinder's ignition TDC
  const rel = ((crankAngleDeg - cyl.firingAngleDeg) % 720 + 720) % 720;
  if (rel < 180) return "intake";
  if (rel < 360) return "compression";
  if (rel < 540) return "power";
  return "exhaust";
}

/** Valve timing model: intake and exhaust valve opening windows */
export interface ValveTiming {
  /** Intake valve open crank angle window (relative to ignition TDC) */
  intakeOpenStart: number;
  intakeOpenEnd: number;
  /** Exhaust valve open crank angle window */
  exhaustOpenStart: number;
  exhaustOpenEnd: number;
}

/** Default valve timing for a four-stroke engine */
export const DEFAULT_VALVE_TIMING: ValveTiming = {
  intakeOpenStart: -10, // BTDC (before top dead center)
  intakeOpenEnd: 190, // ABDC (after bottom dead center)
  exhaustOpenStart: 540, // BTD C of exhaust stroke start
  exhaustOpenEnd: 720 + 10, // TDC overlap
};

/** Compute valve lift for a cylinder at a given crank angle */
export function computeValveLift(
  cyl: CylinderKinematics,
  crankAngleDeg: number,
  timing: ValveTiming,
  maxLiftMm: number
): { intakeLift: number; exhaustLift: number } {
  const rel = ((crankAngleDeg - cyl.firingAngleDeg) % 720 + 720) % 720;

  // Intake valve: opens during intake stroke (0-180 relative to ignition TDC)
  // We model lift as a cosine ramp over the open window.
  const intakeWindow = timing.intakeOpenEnd - timing.intakeOpenStart;
  let intakeLift = 0;
  if (rel >= timing.intakeOpenStart && rel <= timing.intakeOpenEnd) {
    const t = (rel - timing.intakeOpenStart) / intakeWindow;
    // Cosine bell: full lift at midpoint, zero at edges
    intakeLift = maxLiftMm * 0.5 * (1 - Math.cos(Math.PI * t));
  }

  // Exhaust valve: opens during exhaust stroke (540-720 relative)
  const exhaustWindow = timing.exhaustOpenEnd - timing.exhaustOpenStart;
  let exhaustLift = 0;
  if (rel >= timing.exhaustOpenStart && rel <= timing.exhaustOpenEnd) {
    const t = (rel - timing.exhaustOpenStart) / exhaustWindow;
    exhaustLift = maxLiftMm * 0.5 * (1 - Math.cos(Math.PI * t));
  }

  return { intakeLift, exhaustLift };
}

/**
 * Compute the camshaft angle for a given crank angle.
 * Camshaft rotates at half crank speed; its phase is locked to the
 * firing order so that each cylinder's valves open at the right time.
 */
export function getCamshaftAngle(crankAngleDeg: number): number {
  return ((crankAngleDeg * ENGINE_SPECS.camshaftRatio) % 360 + 360) % 360;
}

/** Compute per-cylinder stroke info for the HUD diagram */
export function getCylinderStrokeInfo(
  cyls: CylinderKinematics[],
  crankAngleDeg: number
): { index: number; bank: string; stroke: StrokeState }[] {
  return cyls.map((c) => ({
    index: c.index,
    bank: c.bank,
    stroke: getStrokeState(c, crankAngleDeg),
  }));
}