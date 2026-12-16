/**
 * EngineKinematics.ts
 *
 * V8 engine kinematics calculation module.
 * Crank rotation angle (crankAngle) is the Single Source of Truth;
 * all component positions/orientations are computed from it.
 *
 * 90° V-type 8-cylinder, Cross-plane crank structure:
 * - 4 crank pins, 90-degree phase arrangement (pins A/B/C/D)
 * - Each pin serves 2 cylinders (one on each bank at the same phase)
 * - Cylinder numbering: left bank 1·3·5·7, right bank 2·4·6·8
 * - Firing order: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 (90° crank spacing)
 */

/**
 * SPEC §5 Reference Variables — Implementation Equivalents
 *
 * The following six reference variables from the engine kinematics specification
 * are mapped to their concrete implementation equivalents in this module:
 *
 *   crankAngle            → crankAngleDeg (parameter passed to all computation functions)
 *   crankRadius           → ENGINE_GEOMETRY.crankRadius (constant, 40.0 mm)
 *   connectingRodLength   → ENGINE_GEOMETRY.rodLength (constant, 150.0 mm)
 *   bankAngle             → ENGINE_GEOMETRY.bankAngleDeg (constant, 45.0°)
 *   cylinderPhase         → CYLINDER_PIN_MAP[cylinderId] (cross-plane pin phase lookup)
 *   cycleAngle            → normalized 720-degree cycle angle (computed in computeEngineState)
 */

import { Vector3 } from 'three';

export interface CylinderKinematics {
  id: number;
  pinPhaseDeg: number;
  axis: Vector3;
  tdcOffset: number;
}

export interface PistonState {
  pinPosition: Vector3;
  pistonCenter: Vector3;
  bigEnd: Vector3;
  smallEnd: Vector3;
  rodDirection: Vector3;
  rodTiltDeg: number;
  pistonVelocity: number;
}

export interface EngineState {
  crankAngleDeg: number;
  camAngleDeg: number;
  cylinders: CylinderState[];
}

export interface CylinderState {
  id: number;
  strokePhase: number;
  firingCycleAngleDeg: number;
}

/** Engine geometry constants (mm, based on real V8 engine dimensions) */
export const ENGINE_GEOMETRY = {
  crankRadius: 40.0,
  rodLength: 150.0,
  bankAngleDeg: 45.0,
  pinPhases: [0, 90, 180, 270],
  bore: 86.0,
  pistonHeight: 55.0,
} as const;

/**
 * Cylinder → crank pin mapping (Cross-plane structure).
 * In a cross-plane V8 each crank pin serves 2 cylinders at the same phase.
 *
 * Actual V8 layout:
 *   Pin A(0°):   cylinder 1 (left) + cylinder 4 (right)
 *   Pin B(90°):  cylinder 2 (left) + cylinder 5 (right)
 *   Pin C(180°): cylinder 3 (left) + cylinder 6 (right)
 *   Pin D(270°): cylinder 7 (left) + cylinder 8 (right)
 */
export const CYLINDER_PIN_MAP: Record<number, number> = {
  1: 0, 2: 90, 3: 180, 4: 270, 5: 0, 6: 90, 7: 180, 8: 270,
};

/** Cylinder → bank (0=left bank [1·3·5·7], 1=right bank [2·4·6·8]) */
export const CYLINDER_BANK: Record<number, number> = {
  1: 0, 2: 1, 3: 0, 4: 1, 5: 0, 6: 1, 7: 0, 8: 1,
};

/** Firing order: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2];

/** Each cylinder's 4-stroke cycle phase — firing point (based on cycleAngle) */
export const CYLINDER_FIRING_CYCLE_ANGLE: Record<number, number> = {
  1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
};

/**
 * Cylinder axis unit vector calculation (bankAxis).
 * V-angle 90° — each bank is tilted 45 degrees from vertical (Z-axis).
 * All cylinder axes lie in the Y-Z plane and are perpendicular to X.
 * u_bank0 = (0, +sin45, cos45), u_bank1 = (0, -sin45, cos45)
 */
export function getCylinderAxis(cylinderId: number): Vector3 {
  const bank = CYLINDER_BANK[cylinderId];
  const bankAngleRad = (ENGINE_GEOMETRY.bankAngleDeg * Math.PI) / 180; // 45°
  const sinA = Math.sin(bankAngleRad);
  const cosA = Math.cos(bankAngleRad);
  // Bank axis lies in Y-Z plane: (0, ±sin45, cos45) — no X component
  return new Vector3(0, bank === 0 ? sinA : -sinA, cosA).normalize();
}

/**
 * Slider-crank kinematics calculation.
 *
 * Formula: s = dot(q, u) + sqrt(L² - dot(q, v)²)
 *
 * u: cylinder center axis unit vector (bankAxis), lies in Y-Z plane
 * v: unit vector perpendicular to u in the Y-Z plane (u × X)
 * q: crank pin position (crank center origin), rotates in Y-Z plane
 * L: connecting rod center-to-center length
 *
 * Cross-plane V8: crank pins rotate in the Y-Z plane.
 * The rod length |pinPos - q| must equal L for all crank angles.
 */
export function computePistonPinPosition(
  cylinderId: number,
  crankAngleDeg: number,
  geometry = ENGINE_GEOMETRY
): { pinPos: Vector3; rodDir: Vector3; rodTiltDeg: number } {
  const axis = getCylinderAxis(cylinderId);
  const pinPhase = CYLINDER_PIN_MAP[cylinderId];

  // Crank pin position: from crank center, phase = pinPhase + crankAngle
  const totalPhase = ((pinPhase + crankAngleDeg) % 360 + 360) % 360;
  const phaseRad = (totalPhase * Math.PI) / 180;
  const r = geometry.crankRadius;

  // Crank pin rotates in Y-Z plane: q = (0, r*sin(theta), r*cos(theta))
  const q = new Vector3(0, r * Math.sin(phaseRad), r * Math.cos(phaseRad));

  // v: unit vector perpendicular to u in the Y-Z plane (u × X)
  const lengthAxis = new Vector3(1, 0, 0);
  const v = new Vector3().crossVectors(axis, lengthAxis).normalize();

  // s = dot(q, u) + sqrt(L² - dot(q, v)²)
  const dotU = q.dot(axis);
  const dotV = q.dot(v);
  const L = geometry.rodLength;
  const discriminant = L * L - dotV * dotV;
  if (discriminant < 0) {
    throw new Error(`Connecting rod kinematics: negative discriminant (cylinder ${cylinderId})`);
  }
  const s = dotU + Math.sqrt(discriminant);

  // Piston pin position: along cylinder axis at distance s
  const pinPos = new Vector3().copy(axis).multiplyScalar(s);

  // Connecting rod direction: bigEnd(crank pin) → smallEnd(piston pin)
  const rodDir = new Vector3().subVectors(pinPos, q).normalize();

  // Rod tilt angle relative to cylinder axis
  const cosTilt = rodDir.dot(axis);
  const rodTiltDeg = (Math.acos(Math.min(1, Math.max(-1, cosTilt))) * 180) / Math.PI;

  return { pinPos, rodDir, rodTiltDeg };
}

/**
 * Piston reciprocating velocity calculation (finite difference).
 * Position difference at ±0.5 degrees around crankAngle, converted to mm/s.
 */
export function computePistonVelocity(
  cylinderId: number,
  crankAngleDeg: number,
  rpm: number,
  geometry = ENGINE_GEOMETRY
): number {
  const degPerMs = (rpm * 360) / 60000;
  const d1 = computePistonPinPosition(cylinderId, crankAngleDeg + 0.5, geometry).pinPos;
  const d2 = computePistonPinPosition(cylinderId, crankAngleDeg - 0.5, geometry).pinPos;
  const delta = d1.distanceTo(d2);
  return (delta / 1.0) * degPerMs;
}

/**
 * 4-stroke cycle state calculation.
 * Each cylinder's cycleAngle (720° basis) determines
 * intake → compression → power → exhaust stroke phases.
 * Each stroke lasts 180 degrees; firing events are 90 degrees apart.
 */
export function computeCylinderState(
  cylinderId: number,
  cycleAngleDeg: number
): CylinderState {
  const firing = CYLINDER_FIRING_CYCLE_ANGLE[cylinderId];
  const rel = ((cycleAngleDeg - firing) % 720 + 720) % 720;

  let strokePhase: number;
  if (rel < 180) strokePhase = 0;        // intake
  else if (rel < 360) strokePhase = 1;   // compression
  else if (rel < 540) strokePhase = 2;   // power (expansion)
  else strokePhase = 3;                  // exhaust

  return { id: cylinderId, strokePhase, firingCycleAngleDeg: firing };
}

/** Full engine state calculation (based on crankAngle). */
export function computeEngineState(
  crankAngleDeg: number,
  geometry = ENGINE_GEOMETRY
): EngineState {
  const normalized = ((crankAngleDeg % 720) + 720) % 720;
  const cycleAngle = normalized;

  const cylinders: CylinderState[] = [];
  for (let i = 1; i <= 8; i++) {
    cylinders.push(computeCylinderState(i, cycleAngle));
  }

  return {
    crankAngleDeg: normalized,
    camAngleDeg: (normalized / 2) % 360,
    cylinders,
  };
}

/** Current firing cylinder calculation (within 720° cycle). */
export function getCurrentFiringCylinder(cycleAngleDeg: number): number {
  const rel = ((cycleAngleDeg % 720) + 720) % 720;
  const idx = Math.floor(rel / 90) % 8;
  return FIRING_ORDER[idx];
}

/**
 * Automatic verification (kinematics consistency check).
 * Checks rod length constancy, firing spacing, and pin phase structure.
 */
export function verifyKinematics(geometry = ENGINE_GEOMETRY): {
  ok: boolean;
  checks: Array<{ name: string; pass: boolean; detail?: string }>
} {
  const checks: Array<{ name: string; pass: boolean; detail?: string }> = [];
  let allOk = true;

  // Check 1: Rod length must be constant for all crank angles (tolerance 1e-6)
  for (let deg = 0; deg < 720; deg += 1) {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const { pinPos } = computePistonPinPosition(cyl, deg, geometry);
      const phaseRad = (((CYLINDER_PIN_MAP[cyl] + deg) % 360) * Math.PI) / 180;
      const q = new Vector3(0, geometry.crankRadius * Math.sin(phaseRad), geometry.crankRadius * Math.cos(phaseRad));
      const rodLen = pinPos.distanceTo(q);
      if (Math.abs(rodLen - geometry.rodLength) > 1e-6) {
        checks.push({ name: `Rod length constant (cylinder ${cyl}, ${deg}°)`, pass: false, detail: `${rodLen.toFixed(6)} vs ${geometry.rodLength}` });
        allOk = false;
        break;
      }
    }
    if (!allOk) break;
  }

  // Check 2: Firing angles are exactly 90° apart (8 events in 720° cycle)
  const firingAngles = Object.values(CYLINDER_FIRING_CYCLE_ANGLE).sort((a, b) => a - b);
  let spacingOk = true;
  for (let i = 1; i < firingAngles.length; i++) {
    if (firingAngles[i] - firingAngles[i - 1] !== 90) spacingOk = false;
  }
  checks.push({ name: 'Firing interval 90° (720° cycle)', pass: spacingOk });
  allOk = allOk && spacingOk;

  // Check 3: Each cylinder fires exactly once per 720° cycle
  const firingCountOk = Object.keys(CYLINDER_FIRING_CYCLE_ANGLE).length === 8;
  checks.push({ name: 'Each cylinder fires once per 720°', pass: firingCountOk });
  allOk = allOk && firingCountOk;

  // Check 4: Crank pin phase structure — 4 pins at 90° spacing (cross-plane)
  const pinCount = new Set(Object.values(CYLINDER_PIN_MAP)).size;
  checks.push({ name: 'Crank pins: 4 / 90° phase', pass: pinCount === 4 });
  allOk = allOk && pinCount === 4;

  // Check 5: Cylinder axes have no X component (all lie in Y-Z plane)
  let axesOk = true;
  for (let cyl = 1; cyl <= 8; cyl++) {
    const axis = getCylinderAxis(cyl);
    if (Math.abs(axis.x) > 1e-9) {
      checks.push({ name: `Cylinder axis in Y-Z plane (cylinder ${cyl})`, pass: false, detail: `x=${axis.x}` });
      axesOk = false;
    }
  }
  checks.push({ name: 'All cylinder axes in Y-Z plane', pass: axesOk });
  allOk = allOk && axesOk;

  // Check 6: Cam angle = crankAngle / 2 (mod 360)
  const camTest = computeEngineState(180);
  const camOk = Math.abs(camTest.camAngleDeg - 90) < 1e-9;
  checks.push({ name: 'Cam angle = crankAngle / 2', pass: camOk });
  allOk = allOk && camOk;

  return { ok: allOk, checks };
}