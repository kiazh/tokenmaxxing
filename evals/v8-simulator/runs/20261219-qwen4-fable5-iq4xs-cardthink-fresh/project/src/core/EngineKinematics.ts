// Pure slider-crank kinematics for the V8 cross-plane engine.
//
// Every engine-part position derives from a single crank angle (the single
// source of truth). The rod formula s = q.u + sqrt(L^2 - q.v^2) guarantees
// that the rod endpoints match the real pin centers exactly.

import type { CylinderGeometry } from "../components/EngineBlock";

export const CRANK_RADIUS = 0.5; // crank throw radius (stroke / 2)
export const ROD_LENGTH = 1.5; // connecting-rod center-to-center length
export const BANK_ANGLE = 45; // degrees from horizontal (V8 = 90 deg between banks)
export const FULL_CYCLE = 720; // four-stroke full cycle in crank degrees

/**
 * Cross-plane V8 throw phases (deg). Throws 0..3 sit at 0°, 90°, 180°, 270°,
 * the cross-plane pattern for a firing order spaced 90° apart over the 720°
 * cycle (1 → 8 → 4 → 3 → 6 → 5 → 7 → 2).
 *
 * Each throw carries a pair of cylinders whose compression-TDCs are 360°
 * apart: throw 0 → cylinders 1 (TDC 0°) and 5 (TDC 360°), throw 1 → 2 and 6,
 * throw 2 → 3 and 7, throw 3 → 4 and 8.
 */
export const THROW_PHASES = [0, 90, 180, 270] as const;

export interface PistonState {
  /** axial piston-pin position measured from the cylinder bore bottom */
  s: number;
  /** rod orientation angle about the bank axis (rad) */
  rodAngle: number;
  /** crank-pin coordinates in the (u,v) crank-plane frame */
  pin: { u: number; v: number };
}

/**
 * Slider-crank kinematics for one cylinder.
 *
 * s = q.u + sqrt(L^2 - (q.v)^2) with q the crank-pin position, u the
 * cylinder-axis unit vector and v the in-bank perpendicular. The rod runs
 * from pin q to the piston pin at distance s along u, so the rod ends match
 * the pin centers exactly and the rod length stays constant.
 */
export function sliderCrank(crankDeg: number, cyl: CylinderGeometry): PistonState {
  const a = ((crankDeg + cyl.crankPhase) * Math.PI) / 180;
  const r = CRANK_RADIUS;
  const x = Math.cos(a) * r;
  const y = Math.sin(a) * r;
  const qu = x * cyl.u.u + y * cyl.u.v;
  const qv = x * cyl.v.u + y * cyl.v.v;
  const s = qu + Math.sqrt(Math.max(0, ROD_LENGTH * ROD_LENGTH - qv * qv));
  // The rod points from q(qu,qv) to the piston pin at (s,0): signed angle
  // about u is atan2(lateral, axial) = atan2(-qv, s-qu), with the rod's
  // center-to-center projection equal to ROD_LENGTH.
  const rodAngle = Math.atan2(-qv, s - qu);
  return { s, rodAngle, pin: { u: qu, v: qv } };
}
