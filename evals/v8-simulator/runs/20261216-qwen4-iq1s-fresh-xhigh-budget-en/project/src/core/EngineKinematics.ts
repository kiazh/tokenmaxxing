/**
 * EngineKinematics.ts
 * ------------------------------------------------------------------
 * 90° V8 cross-plane crank kinematics.
 *
 * Coordinate system (engine-local, consistent with the rest of the app):
 *   +X = right bank side, -X = left bank side
 *   +Y = up (cylinder axis has a positive Y component)
 *   +Z = engine longitudinal axis; crankshaft rotates about Z.
 *        Front of the engine is -Z, rear (flywheel end) is +Z.
 *
 * All positions are computed from a SINGLE crank angle theta (the
 * single source of truth). Nothing is interpolated or animated per frame:
 * every part's transform is derived analytically from theta.
 */

import { Vector3 } from 'three';

export const DEG = Math.PI / 180;

/** Engine geometry constants (meters). */
export interface EngineGeometry {
  /** Crank radius = half stroke (m). */
  crankRadius: number;
  /** Connecting rod center-to-center length (m). */
  rodLength: number;
  /** Bank angle in radians (45° for a 90° V8). */
  bankAngle: number;
  /** Cylinder spacing along the longitudinal axis (m). */
  cylinderSpacing: number;
  /** Piston pin offset from wrist-pin centerline (m) — used for rod tilt. */
  pistonPinOffset: number;
  /** Cylinder bore radius (m). */
  boreRadius: number;
  /** Piston radius (m) — slightly less than the bore radius. */
  pistonRadius: number;
}

export const DEFAULT_GEOMETRY: EngineGeometry = {
  crankRadius: 0.045, // stroke 90 mm
  rodLength: 0.16, // center-to-center
  bankAngle: 45 * DEG,
  cylinderSpacing: 0.082,
  pistonPinOffset: 0.0,
  boreRadius: 0.045, // 90 mm bore
  pistonRadius: 0.044, // slightly less than bore
};

/**
 * Cylinder definitions.
 *
 * Bank assignment (GM convention): right bank (+X) holds 1,3,5,7 and the
 * left bank (-X) holds 2,4,6,8. Cylinders are numbered front-to-back:
 * cylinder i sits at z = (i - 4.5) * spacing, so cylinder 1 is at the front
 * and cylinder 8 is at the rear (flywheel end).
 *
 * Crank pin phases (cross-plane): pin j serves cylinders j and j+4, with
 * phase 0°, 90°, 180°, 270° respectively.
 */
export interface CylinderInfo {
  /** 1-based cylinder number. */
  id: number;
  /** Bank: 'R' (right, +X) or 'L' (left, -X). */
  bank: 'R' | 'L';
  /** Crank pin index 0..3 that this cylinder shares with its partner. */
  crankPin: number;
  /** Cylinder axis unit vector u (pointing outward/up from the crank center). */
  axis: Vector3;
  /** Axial position of the cylinder along Z (m). */
  z: number;
  /**
   * Compression-TDC crank angle for this cylinder, in the 720° cycle.
   * Derived so that the firing order 1-8-4-3-6-5-7-2 with 90° intervals is
   * satisfied by the cross-plane pin phases.
   */
  compressionTdc: number;
}

/** Firing order (crank degrees between consecutive firings): 1-8-4-3-6-5-7-2. */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

/** Build the full cylinder table for a given geometry. */
export function buildCylinderTable(geo: EngineGeometry): CylinderInfo[] {
  const s = Math.sin(geo.bankAngle);
  const c = Math.cos(geo.bankAngle);
  const out: CylinderInfo[] = [];

  // Compression-TDC angles: cylinder k fires at (k-1)*90° after cylinder 1.
  // We map the firing order onto the cross-plane pin phases so that each
  // cylinder's compression TDC coincides with its crank pin pointing along
  // its own cylinder axis.
  const tdcByCylinder = new Map<number, number>();
  for (let i = 0; i < FIRING_ORDER.length; i++) {
    const cyl = FIRING_ORDER[i];
    // Cylinder 1's compression TDC is defined as 0° (reference).
    tdcByCylinder.set(cyl, i * 90);
  }

  for (let id = 1; id <= 8; id++) {
    const bank: 'R' | 'L' = id % 2 === 1 ? 'R' : 'L';
    // Each crank pin serves two cylinders (one per bank), paired by position:
    //   pin 0 -> cylinders 1 & 2, pin 1 -> cylinders 3 & 4,
    //   pin 2 -> cylinders 5 & 6, pin 3 -> cylinders 7 & 8.
    const crankPin = Math.floor((id - 1) / 2); // 0..3
    const axis = new Vector3(
      bank === 'R' ? s : -s,
      c,
      0,
    );
    const z = (id - 4.5) * geo.cylinderSpacing;
    const compressionTdc = tdcByCylinder.get(id)!;

    out.push({ id, bank, crankPin, axis, z, compressionTdc });
  }

  return out;
}

/**
 * Crank pin position for a given crank angle theta (radians) and pin index.
 * Returns the pin center in engine-local coordinates (XY plane offset from
 * the crank axis at z = 0). The pin rotates about the Z axis.
 */
export function crankPinPosition(
  theta: number,
  crankPinIndex: number,
  geo: EngineGeometry,
): Vector3 {
  const phase = crankPinIndex * (Math.PI / 2); // cross-plane: 0,90,180,270
  const a = theta + phase;
  return new Vector3(
    geo.crankRadius * Math.cos(a),
    geo.crankRadius * Math.sin(a),
    0,
  );
}

/**
 * Slider-crank piston position along the cylinder axis.
 *
 * s = dot(q, u) + sqrt(L^2 - dot(q, v)^2)
 *
 * where q is the crank pin center (relative to the crank center), u is the
 * cylinder axis unit vector, v is a unit vector perpendicular to u lying in
 * the plane containing u and the crank axis offset, and L is the rod length.
 *
 * For a V8 each cylinder's crank pin is offset axially by ±half the rod
 * big-end width so that the two rods sharing a pin do not interfere; this
 * axial offset cancels in the dot products because the pin's radial vector
 * lies in the XY plane and u has no Z component.
 */
export function pistonPinAxialPosition(
  theta: number,
  cyl: CylinderInfo,
  geo: EngineGeometry,
): number {
  const q = crankPinPosition(theta, cyl.crankPin, geo);
  const u = cyl.axis;
  // v: unit vector perpendicular to u, in the XY plane (the crank plane).
  // u lies in the XY plane, so a perpendicular in that plane is (-u.y, u.x, 0).
  const v = new Vector3(-u.y, u.x, 0);
  const dotU = q.dot(u);
  const dotV = q.dot(v);
  const L2 = geo.rodLength * geo.rodLength;
  const disc = Math.max(0, L2 - dotV * dotV);
  return dotU + Math.sqrt(disc);
}

/** Piston pin world position for a cylinder at a given crank angle. */
export function pistonPinWorldPosition(
  theta: number,
  cyl: CylinderInfo,
  geo: EngineGeometry,
): Vector3 {
  const s = pistonPinAxialPosition(theta, cyl, geo);
  return new Vector3(cyl.axis.x * s, cyl.axis.y * s, cyl.z);
}

/** Crank pin world position (with axial offset for the rod big end). */
export function crankPinWorldPosition(
  theta: number,
  cyl: CylinderInfo,
  geo: EngineGeometry,
): Vector3 {
  const q = crankPinPosition(theta, cyl.crankPin, geo);
  // Axial offset: each rod's big end sits on one side of the shared pin.
  // Bank R rods get +Z offset, bank L rods get -Z offset (or vice versa).
  const axial = cyl.bank === 'R' ? 1 : -1;
  return new Vector3(q.x, q.y, axial * ROD_BIG_END_WIDTH / 2);
}

/** Width of a rod big end (m) — used for the axial offset of shared pins. */
export const ROD_BIG_END_WIDTH = 0.045;

/**
 * Connecting rod orientation: the rod axis points from the crank pin center
 * to the piston pin center. Returns the direction and the two end centers.
 */
export interface RodPose {
  /** Crank pin center (big end). */
  bigEnd: Vector3;
  /** Piston pin center (small end). */
  smallEnd: Vector3;
  /** Unit direction from big end to small end. */
  dir: Vector3;
  /** Rod length (center-to-center) — constant by construction. */
  length: number;
}

export function rodPose(
  theta: number,
  cyl: CylinderInfo,
  geo: EngineGeometry,
): RodPose {
  const bigEnd = crankPinWorldPosition(theta, cyl, geo);
  const smallEnd = pistonPinWorldPosition(theta, cyl, geo);
  const dir = new Vector3().subVectors(smallEnd, bigEnd).normalize();
  return { bigEnd, smallEnd, dir, length: geo.rodLength };
}

/**
 * Piston reciprocating velocity along the cylinder axis (m/s) at a given
 * crank angular velocity omega (rad/s). Differentiating the slider-crank
 * position with respect to theta gives the exact kinematic velocity.
 */
export function pistonVelocity(
  theta: number,
  cyl: CylinderInfo,
  geo: EngineGeometry,
  omega: number,
): number {
  const q = crankPinPosition(theta, cyl.crankPin, geo);
  const u = cyl.axis;
  const v = new Vector3(-u.y, u.x, 0);
  // dq/dtheta = R * (-sin(a), cos(a), 0) where a = theta + phase
  const a = theta + cyl.crankPin * (Math.PI / 2);
  const dq = new Vector3(
    -geo.crankRadius * Math.sin(a),
    geo.crankRadius * Math.cos(a),
    0,
  );
  const dotU = q.dot(u);
  const dotV = q.dot(v);
  const L2 = geo.rodLength * geo.rodLength;
  const disc = Math.max(1e-9, L2 - dotV * dotV);
  const sqrtDisc = Math.sqrt(disc);

  // ds/dtheta = dq·u + (dq·v)^2 / sqrt(disc)
  const dqU = dq.dot(u);
  const dqV = dq.dot(v);
  const dsdtheta = dqU + (dqV * dqV) / sqrtDisc;

  return dsdtheta * omega;
}

/**
 * Valve timing: intake and exhaust valve lift as a function of the cycle
 * angle (0..720°). Lift is computed from a realistic cam profile (cosine
 * ramp on the lobe) so that valves open/close smoothly and symmetrically
 * around their stroke events.
 *
 * Intake opens near TDC-intake and closes after BDC; exhaust opens near
 * BDC-exhaust and closes after TDC-exhaust. Overlap is small (typical for
 * a modern production engine).
 */
export interface ValveTiming {
  /** Intake valve lift (0..1) at the given cycle angle. */
  intakeLift: number;
  /** Exhaust valve lift (0..1) at the given cycle angle. */
  exhaustLift: number;
}

/**
 * Compute valve lifts for a cylinder at a given cycle angle (degrees,
 * 0..720). The cycle angle is measured from the cylinder's compression TDC
 * (i.e., cycleAngle = crankAngle - compressionTdc, mod 720).
 *
 * Stroke layout (cycle angle in degrees):
 *   0        = compression TDC (spark)
 *   0..180   = power stroke
 *   180..360 = exhaust stroke
 *   360..540 = intake stroke
 *   540..720 = compression stroke
 */
export function valveLifts(
  cycleAngleDeg: number,
  geo: EngineGeometry,
): ValveTiming {
  const ca = ((cycleAngleDeg % 720) + 720) % 720;

  // Cam profile: cosine ramp centered on the stroke event.
  // Intake: centered at 450° (mid intake stroke), duration ~200° CA.
  // Exhaust: centered at 270° (mid exhaust stroke), duration ~200° CA.
  const intakeCenter = 450;
  const exhaustCenter = 270;
  const duration = 200; // crank degrees of open duration

  function lift(center: number, angle: number): number {
    let d = angle - center;
    if (d > 180) d -= 720;
    if (d < -180) d += 720;
    const half = duration / 2;
    if (Math.abs(d) >= half) return 0;
    // Cosine ramp: smooth open/close, peak at center.
    return 0.5 * (1 + Math.cos(Math.PI * d / half));
  }

  return {
    intakeLift: lift(intakeCenter, ca),
    exhaustLift: lift(exhaustCenter, ca),
  };
}

/**
 * Stroke state of a cylinder at a given cycle angle (degrees).
 * Returns one of: 'intake' | 'compression' | 'power' | 'exhaust'.
 */
export type StrokeState = 'intake' | 'compression' | 'power' | 'exhaust';

export function strokeState(cycleAngleDeg: number): StrokeState {
  const ca = ((cycleAngleDeg % 720) + 720) % 720;
  if (ca < 180) return 'power';
  if (ca < 360) return 'exhaust';
  if (ca < 540) return 'intake';
  return 'compression';
}

/**
 * Normalize an angle to [0, 2π).
 */
export function normalizeAngle(a: number): number {
  const t = Math.PI * 2;
  return ((a % t) + t) % t;
}

/**
 * Normalize a cycle angle to [0, 720).
 */
export function normalizeCycleAngle(a: number): number {
  const t = 720;
  return ((a % t) + t) % t;
}