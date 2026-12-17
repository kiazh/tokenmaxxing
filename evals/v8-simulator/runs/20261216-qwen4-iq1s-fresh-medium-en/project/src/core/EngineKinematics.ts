/**
 * EngineKinematics.ts
 *
 * Core kinematic calculations for the 90-degree V8 cross-plane crankshaft engine.
 * All part positions are derived from a single crankshaft rotation angle
 * (crankAngle) — the Single Source of Truth.
 *
 * Coordinate system:
 *   - Engine longitudinal axis = +Z (crankshaft axis).
 *   - Crank center at origin.
 *   - Left bank (cylinders 1,3,5,7) tilted +45° about Z toward +X.
 *   - Right bank (cylinders 2,4,6,8) tilted -45° about Z toward -X.
 *   - Crank pins arranged at 90° phases: pin 1 at 0°, pin 2 at 90°,
 *     pin 3 at 180°, pin 4 at 270° (cross-plane).
 */

import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Engine geometry constants                                           */
/* ------------------------------------------------------------------ */

export const ENGINE_SPEC = {
  /** Crank radius (half stroke) in scene units */
  CRANK_RADIUS: 0.5,
  /** Center-to-center connecting rod length */
  ROD_LENGTH: 1.6,
  /** Piston pin offset from wrist pin center (none — symmetric) */
  PIN_OFFSET: 0.0,
  /** Bank angle in radians (45°) */
  BANK_ANGLE: Math.PI / 4,
  /** Crank pin phase offsets in degrees (cross-plane V8) */
  CRANK_PIN_PHASES_DEG: [0, 90, 180, 270],
  /** Firing order for a 90° V8: 1-8-4-3-6-5-7-2 */
  FIRING_ORDER: [1, 8, 4, 3, 6, 5, 7, 2] as readonly number[],
  /** Full four-stroke cycle = 720 crank degrees */
  CYCLE_DEG: 720,
  /** Camshaft runs at half crank speed */
  CAM_RATIO: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* Cylinder layout data                                                */
/* ------------------------------------------------------------------ */

export interface CylinderLayout {
  /** Cylinder number (1..8) */
  id: number;
  /** Bank: 'L' for left bank (1,3,5,7), 'R' for right bank (2,4,6,8) */
  bank: 'L' | 'R';
  /** Which crank pin this cylinder shares (0..3) */
  crankPinIndex: number;
  /** Crank phase offset in degrees for this cylinder's pin */
  crankPhaseDeg: number;
  /** Cylinder axis unit vector (world space) */
  axis: THREE.Vector3;
  /** Perpendicular vector to cylinder axis (in the plane of motion) */
  perp: THREE.Vector3;
  /** Piston stroke in scene units (2 * crank radius) */
  stroke: number;
}

/**
 * Build the full cylinder layout for the V8.
 *
 * Left bank cylinders: 1, 3, 5, 7 — each sharing a crank pin at phase 0/90/180/270.
 * Right bank cylinders: 2, 4, 6, 8 — mirrored across the crank center plane.
 *
 * The crank pins are arranged so that corresponding cylinders in both banks
 * share the same pin (no axial interference between rods).
 */
export function buildCylinderLayout(): CylinderLayout[] {
  const layout: CylinderLayout[] = [];
  const { CRANK_RADIUS, BANK_ANGLE } = ENGINE_SPEC;

  // Crank pin phase table (cross-plane): pin i has phase i*90°
  const phases = ENGINE_SPEC.CRANK_PIN_PHASES_DEG;

  for (let cyl = 1; cyl <= 8; cyl++) {
    // Cylinder numbering: odd cylinders -> left bank, even -> right bank
    const isLeft = cyl % 2 === 1;
    const bank: 'L' | 'R' = isLeft ? 'L' : 'R';

    // Which crank pin does this cylinder use?
    // In a cross-plane V8, cylinders 1&2 share pin at phase 0,
    // 3&4 share pin at phase 90, 5&6 at phase 180, 7&8 at phase 270.
    const crankPinIndex = Math.floor((cyl - 1) / 2); // 0..3
    const crankPhaseDeg = phases[crankPinIndex];

    // Cylinder axis direction: bank tilt angle about Z axis
    // Left bank points toward +X, right bank toward -X
    const tiltSign = isLeft ? 1 : -1;
    const axis = new THREE.Vector3(
      Math.sin(BANK_ANGLE) * tiltSign,
      Math.cos(BANK_ANGLE),
      0
    ).normalize();

    // Perpendicular vector in the plane containing the axis and Z (motion plane)
    const perp = new THREE.Vector3(
      Math.cos(BANK_ANGLE) * tiltSign,
      -Math.sin(BANK_ANGLE),
      0
    ).normalize();

    layout.push({
      id: cyl,
      bank,
      crankPinIndex,
      crankPhaseDeg,
      axis,
      perp,
      stroke: CRANK_RADIUS * 2,
    });
  }

  return layout;
}

/* ------------------------------------------------------------------ */
/* Slider-crank kinematics                                             */
/* ------------------------------------------------------------------ */

/**
 * Compute the axial position of the piston pin along the cylinder axis.
 *
 * Formula (from SPEC section 5):
 *   s = dot(q, u) + sqrt(L² - dot(q, v)²)
 *
 * where:
 *   q = crank pin position relative to crank center
 *   u = cylinder axis unit vector
 *   v = perpendicular vector (in the plane of motion)
 *   L = center-to-center connecting rod length
 *
 * This is the standard slider-crank equation that accounts for the actual
 * rod length, not a simple sine wave. The second term captures the rod's
 * obliquity (secondary motion), which is essential for realistic piston
 * behavior.
 *
 * The crank pin rotates about the Z axis. In the cylinder's axis/perp frame:
 *   q = r * [cos(θ+φ) along axis + sin(θ+φ) along perp]
 * where θ is the crank angle and φ is the cylinder's phase offset.
 */
export function computePistonPinPosition(
  crankAngleRad: number,
  cyl: CylinderLayout,
  crankRadius: number = ENGINE_SPEC.CRANK_RADIUS,
  rodLength: number = ENGINE_SPEC.ROD_LENGTH
): { axialPos: number; pinWorld: THREE.Vector3 } {
  const phaseRad = (cyl.crankPhaseDeg * Math.PI) / 180;
  const angle = crankAngleRad + phaseRad;

  // Decompose the crank pin position into the cylinder's axis/perp frame.
  // The crank pin has components along and perpendicular to the cylinder axis.
  const qAlongAxis = crankRadius * Math.cos(angle);
  const qAlongPerp = crankRadius * Math.sin(angle);

  // Slider-crank formula: s = dot(q,u) + sqrt(L² - dot(q,v)²)
  const L2 = rodLength * rodLength;
  const perpSq = qAlongPerp * qAlongPerp;
  const discriminant = L2 - perpSq;

  // Guard against negative discriminant (rod length shorter than crank throw)
  if (discriminant < 0) {
    throw new Error(
      `Rod length too short for cylinder ${cyl.id}: L=${rodLength}, r=${crankRadius}`
    );
  }

  const axialPos = qAlongAxis + Math.sqrt(discriminant);

  // Piston pin world position: crank center + axialPos * axis
  const pinWorld = new THREE.Vector3(0, 0, 0).addScaledVector(cyl.axis, axialPos);

  return { axialPos, pinWorld };
}

/**
 * Compute the crank pin world position for a given cylinder.
 * Used to orient the connecting rod between crank pin and piston pin.
 *
 * The crank pin rotates about the Z axis (engine longitudinal axis).
 * Its position is computed in the plane perpendicular to the cylinder axis,
 * using the cylinder's own axis/perp frame so that the rod geometry is consistent.
 */
export function computeCrankPinPosition(
  crankAngleRad: number,
  cyl: CylinderLayout,
  crankRadius: number = ENGINE_SPEC.CRANK_RADIUS
): THREE.Vector3 {
  const phaseRad = (cyl.crankPhaseDeg * Math.PI) / 180;
  const angle = crankAngleRad + phaseRad;

  // Crank pin position relative to crank center, expressed in the cylinder's
  // axis/perp frame. The pin rotates in the plane containing the axis and Z.
  //
  // In this frame:
  //   alongAxis component = r * cos(angle)  (projection onto cylinder axis)
  //   alongPerp component = r * sin(angle)  (projection onto perp vector)
  //
  // The crank pin world position is then:
  //   pinWorld = r*cos(angle)*axis + r*sin(angle)*perp
  const pinWorld = new THREE.Vector3(
    crankRadius * Math.cos(angle) * cyl.axis.x + crankRadius * Math.sin(angle) * cyl.perp.x,
    crankRadius * Math.cos(angle) * cyl.axis.y + crankRadius * Math.sin(angle) * cyl.perp.y,
    0
  );

  return pinWorld;
}

/**
 * Compute the connecting rod orientation: direction from piston pin to crank pin.
 * Returns a unit direction vector and the rod center position.
 */
export function computeRodOrientation(
  pistonPin: THREE.Vector3,
  crankPin: THREE.Vector3
): { direction: THREE.Vector3; midpoint: THREE.Vector3 } {
  const dir = new THREE.Vector3().subVectors(crankPin, pistonPin);
  const length = dir.length();
  if (length < 1e-6) {
    throw new Error('Rod endpoints coincide — cannot orient rod');
  }
  dir.normalize();
  const midpoint = new THREE.Vector3()
    .addVectors(pistonPin, crankPin)
    .multiplyScalar(0.5);
  return { direction: dir, midpoint };
}

/**
 * Verify that the center-to-center rod length stays constant during rotation.
 * Returns the measured length for a given crank angle.
 */
export function measureRodLength(
  crankAngleRad: number,
  cyl: CylinderLayout,
  crankRadius: number = ENGINE_SPEC.CRANK_RADIUS,
  rodLength: number = ENGINE_SPEC.ROD_LENGTH
): number {
  const { axialPos } = computePistonPinPosition(crankAngleRad, cyl, crankRadius, rodLength);
  const crankPin = computeCrankPinPosition(crankAngleRad, cyl, crankRadius);
  const pistonPin = new THREE.Vector3(0, 0, 0).addScaledVector(cyl.axis, axialPos);
  return pistonPin.distanceTo(crankPin);
}

/* ------------------------------------------------------------------ */
/* Four-stroke cycle phase mapping                                     */
/* ------------------------------------------------------------------ */

/** Stroke names in order: intake -> compression -> power -> exhaust */
export type StrokeName = 'intake' | 'compression' | 'power' | 'exhaust';

export const STROKE_LABELS_KO: Record<StrokeName, string> = {
  intake: '흡입',
  compression: '압축',
  power: '연소',
  exhaust: '배기',
};

/**
 * Determine which stroke a cylinder is in at a given cycle angle.
 *
 * The cycle angle (0..720°) maps to the four strokes, each spanning 180°.
 * For each cylinder, the cycle angle is offset so that its power stroke
 * (ignition) occurs at the correct TDC position.
 *
 * Ignition happens at compression TDC. The power stroke begins right after
 * ignition. For cylinder N in firing order position i:
 *   - The ignition TDC is at cycle angle = i * 90°
 *   - The power stroke spans [ignition, ignition + 180°)
 *
 * To make the offset mapping work correctly, we offset so that:
 *   offsetAngle = (cycleAngle - ignitionAngle + 720) % 720
 *
 * Then map the offset to strokes as follows:
 *   [0, 180)        = power      (starts right after ignition)
 *   [180, 360)      = exhaust    (after power)
 *   [360, 540)      = intake     (after exhaust)
 *   [540, 720)      = compression (before ignition)
 *
 * This way, at offset=0 (the ignition angle), the cylinder is in power stroke.
 */
export function getStrokeAtCycleAngle(
  cycleAngleDeg: number,
  cylId: number,
  layout: CylinderLayout[]
): StrokeName {
  // Normalize to 0..720
  let a = ((cycleAngleDeg % 720) + 720) % 720;

  // Each cylinder's firing position in the order.
  const firingOrder = ENGINE_SPEC.FIRING_ORDER;
  const firingIndex = firingOrder.indexOf(cylId);
  if (firingIndex < 0) {
    throw new Error(`Cylinder ${cylId} not in firing order`);
  }

  // The ignition TDC for this cylinder is at cycle angle = firingIndex * 90°.
  const ignitionAngle = firingIndex * 90;
  const offsetAngle = (a - ignitionAngle + 720) % 720;

  // Stroke mapping within the offset:
  //   [0, 180)        = power      (starts right after ignition)
  //   [180, 360)      = exhaust    (after power)
  //   [360, 540)      = intake     (after exhaust)
  //   [540, 720)      = compression (before ignition)
  if (offsetAngle < 180) return 'power';
  if (offsetAngle < 360) return 'exhaust';
  if (offsetAngle < 540) return 'intake';
  return 'compression';
}

/**
 * Compute the camshaft angle for a given crank angle.
 * Camshafts run at exactly half crank speed.
 */
export function computeCamAngle(crankAngleRad: number): number {
  return crankAngleRad * ENGINE_SPEC.CAM_RATIO;
}

/* ------------------------------------------------------------------ */
/* Piston velocity (reciprocating)                                     */
/* ------------------------------------------------------------------ */

/**
 * Compute the instantaneous piston velocity along its axis.
 * Used by the HUD to show reciprocating speed.
 *
 * The piston position is:
 *   s(θ) = r·cos(θ+φ) + sqrt(L² - r²·sin²(θ+φ))
 *
 * Taking the derivative with respect to θ:
 *   ds/dθ = -r·sin(θ+φ)·[1 + (r·cos(θ+φ)·sin(θ+φ)) / sqrt(L² - r²·sin²(θ+φ))]
 *
 * At TDC (θ+φ = 0 or π), sin(θ+φ) = 0, so velocity = 0.
 * At BDC (θ+φ = π/2 or 3π/2), velocity is maximum.
 */
export function computePistonVelocity(
  crankAngleRad: number,
  cyl: CylinderLayout,
  crankRadius: number = ENGINE_SPEC.CRANK_RADIUS,
  rodLength: number = ENGINE_SPEC.ROD_LENGTH
): number {
  const phaseRad = (cyl.crankPhaseDeg * Math.PI) / 180;
  const angle = crankAngleRad + phaseRad;

  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  const rSin = crankRadius * sinA;
  const rCos = crankRadius * cosA;

  const L2 = rodLength * rodLength;
  const denom = Math.sqrt(L2 - rSin * rSin);
  if (denom < 1e-6) return 0;

  // d(s)/dθ — the standard slider-crank velocity equation
  const velocity = -rSin * (1 + (rCos * rSin) / denom);
  return velocity;
}

/* ------------------------------------------------------------------ */
/* Crankshaft phase verification                                       */
/* ------------------------------------------------------------------ */

/**
 * Verify cross-plane crank phasing: pins at 0/90/180/270 degrees.
 * Returns true if the phase table matches a cross-plane V8.
 */
export function verifyCrossPlanePhasing(): boolean {
  const phases = ENGINE_SPEC.CRANK_PIN_PHASES_DEG;
  return (
    phases.length === 4 &&
    phases[0] === 0 &&
    phases[1] === 90 &&
    phases[2] === 180 &&
    phases[3] === 270
  );
}

/**
 * Verify firing order matches the standard 90° V8 order.
 */
export function verifyFiringOrder(): boolean {
  const order = ENGINE_SPEC.FIRING_ORDER;
  return (
    order.length === 8 &&
    order[0] === 1 &&
    order[1] === 8 &&
    order[2] === 4 &&
    order[3] === 3 &&
    order[4] === 6 &&
    order[5] === 5 &&
    order[6] === 7 &&
    order[7] === 2
  );
}