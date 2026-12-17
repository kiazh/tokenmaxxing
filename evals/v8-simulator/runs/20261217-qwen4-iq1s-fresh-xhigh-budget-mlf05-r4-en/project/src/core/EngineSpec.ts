/**
 * Engine geometry constants for the 90-degree V8 four-stroke simulator.
 * All linear dimensions are in meters (SI). Angles are stored in degrees
 * where the name says "Deg" and in radians otherwise.
 */

export const ENGINE = {
  /** Number of cylinders. */
  cylinderCount: 8,
  /** Cylinders per bank. */
  cylindersPerBank: 4,
  /** Angle between the two cylinder banks (deg). */
  bankAngleDeg: 90,
  /** Tilt of each bank axis from the vertical (deg). Each bank is +/-45 deg. */
  halfBankAngleDeg: 45,
  /** Crank radius = stroke / 2 (m). Stroke 84 mm -> 42 mm. */
  crankRadiusM: 0.042,
  /** Connecting rod center-to-center length (m). */
  rodLengthM: 0.16,
  /** Cylinder bore diameter (m). */
  boreDiameterM: 0.095,
  /** Piston pin offset from the piston crown along the cylinder axis (m). */
  pistonPinOffsetM: 0.028,
  /** Axial spacing between adjacent cylinders along the crank axis (m). */
  cylinderPitchM: 0.12,
  /** Axial offset of each crank pin so the two rod big ends do not interfere (m). */
  crankPinAxialOffsetM: 0.0,
  /** Valve stem diameter (m). */
  valveStemDiameterM: 0.008,
  /** Maximum valve lift (m). */
  maxValveLiftM: 0.012,
  /** Intake valve opening duration in crank degrees. */
  intakeDurationDeg: 200,
  /** Exhaust valve opening duration in crank degrees. */
  exhaustDurationDeg: 200,
  /** Cam lobe angular width (deg) used for the camshaft visual. */
  camLobeWidthDeg: 120,
} as const;

/** Cylinder numbering per bank. Bank A = left bank, Bank B = right bank. */
export const BANK_A_CYLINDERS = [1, 3, 5, 7] as const;
export const BANK_B_CYLINDERS = [2, 4, 6, 8] as const;

/** Firing order of the 90-degree V8: 1 -> 8 -> 4 -> 3 -> 6 -> 5 -> 7 -> 2. */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

/** Stroke names in order: intake, compression, power, exhaust. */
export const STROKE_NAMES_KO = ['흡입', '압축', '폭발', '배기'] as const;
export const STROKE_COLORS = {
  intake: '#3b82f6',
  compression: '#a855f7',
  power: '#ef4444',
  exhaust: '#94a3b8',
} as const;

/** Convert degrees to radians. */
export function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

/** Convert radians to degrees. */
export function radToDeg(r: number): number {
  return (r * 180) / Math.PI;
}

/** Normalize an angle in radians into [0, 2PI). */
export function normalizeAngleRad(a: number): number {
  const twoPi = Math.PI * 2;
  let x = a % twoPi;
  if (x < 0) x += twoPi;
  return x;
}

/** Normalize an angle in degrees into [0, 360). */
export function normalizeAngleDeg(d: number): number {
  const d360 = 360;
  let x = d % d360;
  if (x < 0) x += d360;
  return x;
}

/** Normalize an angle in degrees into [0, 720). */
export function normalizeAngle720Deg(d: number): number {
  const d720 = 720;
  let x = d % d720;
  if (x < 0) x += d720;
  return x;
}