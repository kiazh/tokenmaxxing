import * as THREE from "three";

/**
 * V8 engine kinematics constants and computation.
 *
 * Coordinate system:
 *   - Engine longitudinal axis (crankshaft rotation axis): Z
 *   - Crank pins rotate in the XY plane at radius r (crank radius)
 *   - Bank angle: 45 degrees from vertical (Y axis)
 *
 * Cylinder numbering:
 *   - Bank A (left, +X side): cylinders 1, 3, 5, 7
 *   - Bank B (right, -X side): cylinders 2, 4, 6, 8
 *
 * Firing order: 1 -> 8 -> 4 -> 3 -> 6 -> 5 -> 7 -> 2
 * Firing interval: 90 degrees of crankshaft rotation
 * Full cycle: 720 degrees
 */

export const ENGINE_SPECS = {
  numCylinders: 8,
  bankAngleDeg: 45,
  crankRadiusMm: 40,
  rodLengthMm: 120,
  firingOrder: [1, 8, 4, 3, 6, 5, 7, 2] as const,
  firingIntervalDeg: 90,
  cycleAngleDeg: 720,
  camshaftRatio: 0.5,
} as const;

export type CylinderIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Per-cylinder kinematic data computed from engine geometry */
export interface CylinderKinematics {
  index: CylinderIndex;
  bank: "A" | "B";
  /** Cylinder axis unit vector (tilted 45 deg from vertical) */
  axis: THREE.Vector3;
  /** Perpendicular to axis in the XY plane */
  perp: THREE.Vector3;
  /** Crank pin phase angle for this cylinder (degrees, from +X axis) */
  crankPhaseDeg: number;
  /** Which crank pin this cylinder shares (0-3) */
  crankPinIndex: number;
  /** Axial offset of the rod big end along Z (mm) */
  rodZOffset: number;
  /** Firing angle within the 720-degree cycle (degrees from TDC reference) */
  firingAngleDeg: number;
}

/** Compute per-cylinder kinematic data for a V8 cross-plane crankshaft */
export function computeCylinderKinematics(): CylinderKinematics[] {
  const bankAngleRad = (ENGINE_SPECS.bankAngleDeg * Math.PI) / 180;
  const sinB = Math.sin(bankAngleRad);
  const cosB = Math.cos(bankAngleRad);

  const cyls: CylinderKinematics[] = [];

  // Bank A: cylinders 1,3,5,7 (front-to-back order along -Z..+Z)
  // Bank B: cylinders 2,4,6,8
  //
  // Cross-plane crank pins at phases 0, 90, 180, 270 degrees.
  // Each pin is shared by one cylinder from each bank.
  //
  // For a cylinder whose axis angle in the XY plane is psi,
  // TDC occurs when the crank pin phase equals psi.
  // Bank A axis angle: 45 deg (from +X). Bank B axis angle: 135 deg.
  //
  // Pin phases: P0=0, P1=90, P2=180, P3=270.
  // Bank A cylinders must align with pins at 45 deg mod 90 -> impossible directly,
  // so we use the standard V8 arrangement where each bank's cylinders
  // fire at 90 deg intervals offset from the pin phases.
  //
  // Standard GM cross-plane arrangement:
  //   Cyl 1 & 4 share pin at phase 0 deg  (bank A cyl fires at 0+? )
  // Actually we derive phases so that firing order works out.

  // Firing order positions within the 720 cycle:
  //   1 -> 8 -> 4 -> 3 -> 6 -> 5 -> 7 -> 2
  // Each fires every 90 deg of crank rotation.
  // Assign firing angles (mod 720) so that cylinder 1 fires at 0:
  //   1:0, 8:90, 4:180, 3:270, 6:360, 5:450, 7:540, 2:630
  const firingAngles: Record<number, number> = {};
  const order = ENGINE_SPECS.firingOrder;
  for (let i = 0; i < order.length; i++) {
    firingAngles[order[i]] = i * ENGINE_SPECS.firingIntervalDeg;
  }

  // Crank pin phase assignment:
  // Bank A cylinders (1,3,5,7) share pins; Bank B (2,4,6,8) share the other set.
  // For cross-plane, pins at 0/90/180/270.
  // Cyl 1 fires at crank angle 0 -> its crank pin must be at phase such that
  //   when crank angle = 0, pin points along cylinder axis (45 deg in XY).
  // So cyl 1's pin phase = 45 deg. But pins are at 90 deg multiples...
  // Resolution: the "crankPhaseDeg" is the pin phase relative to the pin's own
  // reference; we instead compute the effective crank angle offset per cylinder.

  // Simpler robust approach: define for each cylinder an angular offset
  // delta such that piston position uses crank angle (theta + delta).
  // For TDC alignment, delta must satisfy: axis angle psi = phi0 + delta
  // where phi0 is the pin phase. We choose pin phases to match.

  // Let's define pin phases directly per cylinder pair:
  //   Cyl 1 (bank A, axis 45deg): pin phase 45deg  -> fires at crank=0 when pin at 45
  //   Cyl 4 (bank A? no, bank B): ...
  // We'll compute per-cylinder phase offsets from firing order instead.

  for (let i = 0; i < 8; i++) {
    const cylNum = i + 1;
    const bank = cylNum % 2 === 1 ? "A" : "B";
    // Bank A cylinders: 1,3,5,7 ; Bank B: 2,4,6,8
    const bankOrder = [1, 3, 5, 7];
    const bankBOrder = [2, 4, 6, 8];
    const posInBank = bank === "A" ? bankOrder.indexOf(cylNum) : bankBOrder.indexOf(cylNum);

    // Cylinder axis direction:
    // Bank A (+X side): axis = (sin45, cos45, 0)
    // Bank B (-X side): axis = (-sin45, cos45, 0)
    const axis = bank === "A" ? new THREE.Vector3(sinB, cosB, 0) : new THREE.Vector3(-sinB, cosB, 0);
    const perp = new THREE.Vector3(-axis.y, axis.x, 0).normalize();

    // Crank pin phase for this cylinder:
    // TDC when crank angle theta satisfies pin phase = axis angle.
    // For bank A axis angle 45deg; bank B 135deg.
    // Pins at 90deg multiples: assign so that firing works.
    // Cyl 1 fires at 0 -> pin phase must be 45 (bank A).
    // Cyl 3 fires at 270 -> its pin phase 45 + 270 = 315? but pins are 90-multiples.
    // We use per-cylinder phase offsets instead of absolute pin phases:
    // effectiveCrankAngle = theta - firingAngle + something.
    //
    // Standard approach: each cylinder's piston TDC aligns with its own
    // crank pin phase. We compute crankPhaseDeg as the angle (mod 360) at which
    // this cylinder's pin is "up" relative to a fixed reference, derived from
    // firing order and cross-plane geometry.

    // For cross-plane V8 with pins at 0/90/180/270:
    // Bank A cyls share pins at phases {45, 315}? Not 90-multiples.
    // Actually GM cross-plane: pins at 0, 90, 180, 270 but cylinder TDCs
    // occur at crank angles that are NOT multiples of 90 for all cylinders.
    // The correct model: piston position depends on (theta - phaseOffset).
    // We'll define phaseOffset per cylinder from firing order:
    //   For cylinder k firing at angle f_k (in 720 cycle),
    //   its TDC crank angle is f_k mod 360 (for power stroke TDC).
    //   Piston position s = dot(q(theta + phaseOffset), axis) + sqrt(...)
    // where phaseOffset chosen so that at theta = f_k, pin aligns with axis.

    // Let's compute: we want pin phase phi(theta) = phi0 + theta to equal
    // axis angle psi when theta = f_k (mod 360).
    // So phi0 + f_k ≡ psi (mod 360) -> phi0 ≡ psi - f_k.
    // For cyl 1: psi=45, f_1=0 -> phi0=45.
    // For cyl 3: psi=45, f_3=270 -> phi0 = 45-270 = -225 ≡ 135 (mod 360).
    // For cyl 5: psi=45, f_5=450 -> phi0 = 45-450 = -405 ≡ -45 ≡ 315.
    // For cyl 7: psi=45, f_7=540 -> phi0 = 45-540 = -495 ≡ -135 ≡ 225.
    // These are not 90-multiples... but that's fine for a simulator;
    // we treat each cylinder independently with its own phase offset.

    const f_k = firingAngles[cylNum];
    const psi = bank === "A" ? 45 : 135;
    const crankPhaseDeg = ((psi - f_k) % 360 + 360) % 360;

    // Rod big end axial offset along Z to avoid interference:
    // Bank A rods at z = -offset, Bank B rods at z = +offset.
    const rodZOffset = bank === "A" ? -12 : 12;

    cyls.push({
      index: cylNum as CylinderIndex,
      bank,
      axis,
      perp,
      crankPhaseDeg,
      crankPinIndex: Math.floor((cylNum - 1) / 2), // pairs 1&4,2&5,3&6,7&8 share pins
      rodZOffset,
      firingAngleDeg: f_k,
    });
  }

  return cyls;
}

/**
 * Compute piston pin axial position s using slider-crank kinematics.
 * s = dot(q, u) + sqrt(L^2 - dot(q, v)^2)
 * where q is the crank pin position relative to crank center,
 * u is the cylinder axis unit vector, v its perpendicular, L rod length.
 */
export function computePistonPosition(
  crankAngleRad: number,
  cyl: CylinderKinematics,
  crankRadiusMm: number,
  rodLengthMm: number
): { s: number; pinWorld: THREE.Vector3 } {
  // Crank pin position in the XY plane (crank rotation plane)
  const phi = crankAngleRad + (cyl.crankPhaseDeg * Math.PI) / 180;
  const q = new THREE.Vector3(
    crankRadiusMm * Math.cos(phi),
    crankRadiusMm * Math.sin(phi),
    0
  );

  const u = cyl.axis;
  const v = cyl.perp;

  const a = q.dot(u); // axial component of crank pin
  const b = q.dot(v); // perpendicular component

  const L2 = rodLengthMm * rodLengthMm;
  const discriminant = Math.max(0, L2 - b * b);
  const s = a + Math.sqrt(discriminant);

  const pinWorld = new THREE.Vector3(s * u.x, s * u.y, cyl.rodZOffset);

  return { s, pinWorld };
}

/** Compute connecting rod orientation: from crank pin to piston pin */
export function computeRodTransform(
  crankPinWorld: THREE.Vector3,
  pistonPinWorld: THREE.Vector3
): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const dir = new THREE.Vector3().subVectors(pistonPinWorld, crankPinWorld);
  const length = dir.length();

  // Rod local axis points from big end (crank pin) to small end (piston pin)
  const midpoint = new THREE.Vector3()
    .addVectors(crankPinWorld, pistonPinWorld)
    .multiplyScalar(0.5);

  // Quaternion that rotates +Y (rod's long axis) to dir
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());

  return { position: midpoint, quaternion: q };
}

/** Compute piston reciprocating velocity (mm/s) along cylinder axis */
export function computePistonVelocity(
  crankAngleRad: number,
  cyl: CylinderKinematics,
  crankRadiusMm: number,
  rodLengthMm: number,
  rpm: number
): number {
  const omega = (rpm * 2 * Math.PI) / 60; // rad/s
  const phi = crankAngleRad + (cyl.crankPhaseDeg * Math.PI) / 180;

  // d/dt of s = dot(q,u) + sqrt(L^2 - dot(q,v)^2)
  // dq/dt = omega * (-sin(phi), cos(phi), 0)
  const u = cyl.axis;
  const v = cyl.perp;
  const qDot = new THREE.Vector3(
    -crankRadiusMm * Math.sin(phi) * omega,
    crankRadiusMm * Math.cos(phi) * omega,
    0
  );

  const aDot = qDot.dot(u);
  const bDot = qDot.dot(v);
  const b = new THREE.Vector3(
    crankRadiusMm * Math.sin(phi),
    -crankRadiusMm * Math.cos(phi),
    0
  ).dot(v);

  const L2 = rodLengthMm * rodLengthMm;
  const disc = Math.max(1e-6, L2 - b * b);
  const sqrtDisc = Math.sqrt(disc);

  // s = a + sqrt(L^2 - b^2)
  // ds/dt = aDot + (-b*bDot)/sqrt(L^2-b^2) ... careful with sign
  // d(sqrt(L^2-b^2))/dt = (-2 b bDot)/(2 sqrt) = -b bDot / sqrt
  const vel = aDot - (b * bDot) / sqrtDisc;
  return vel;
}

/** Determine which cylinder is currently firing (power stroke) */
export function getCurrentFiringCylinder(crankAngleDeg: number, cyls: CylinderKinematics[]): number {
  // Normalize to 0..720
  const angle = ((crankAngleDeg % 720) + 720) % 720;
  // Find the cylinder whose firing angle is closest ahead (within window)
  let best = -1;
  let bestDelta = Infinity;
  for (const c of cyls) {
    const delta = (c.firingAngleDeg - angle + 720) % 720;
    if (delta < bestDelta) {
      bestDelta = delta;
      best = c.index;
    }
  }
  return best >= 0 ? best : 1;
}