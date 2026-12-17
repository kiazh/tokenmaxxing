import * as THREE from 'three';
import {
  ENGINE,
  degToRad,
  normalizeAngleRad,
  normalizeAngle720Deg,
  radToDeg,
} from './EngineSpec.js';

/** Which crank pin serves a cylinder. */
export type CrankPinRole = 'main' | 'secondary';

/** One cylinder's kinematic description. */
export interface CylinderKinematics {
  /** Cylinder number (1..8). */
  id: number;
  /** 'A' = left bank (1,3,5,7), 'B' = right bank (2,4,6,8). */
  bank: 'A' | 'B';
  /** Unit cylinder axis vector u (in the XY plane, pointing toward the head). */
  axis: THREE.Vector3;
  /** Unit vector perpendicular to u lying in the XY plane (v). */
  perp: THREE.Vector3;
  /** Crank phase for TDC-compression in degrees (mod 720). */
  phaseDeg: number;
  /** Which crank pin (0..3) serves this cylinder. */
  pinIndex: number;
  /** Axial offset of the piston pin along Z (m). */
  zOffsetM: number;
  /** Axial offset of the crank pin serving this cylinder (m). */
  crankPinZM: number;
}

/** One crank pin's description. */
export interface CrankPinKinematics {
  index: number;
  /** Fixed angular offset of the pin from the crank reference (deg). */
  offsetDeg: number;
  /** Axial offset of the pin along Z (m). */
  zM: number;
}

/** Stroke index: 0=intake, 1=compression, 2=power, 3=exhaust. */
export type StrokeIndex = 0 | 1 | 2 | 3;

/** Valve type. */
export type ValveType = 'intake' | 'exhaust';

/** Result of a piston kinematics computation. */
export interface PistonState {
  /** Axial position s along the cylinder axis (m), measured from the crank center. */
  strokeM: number;
  /** World position of the piston pin. */
  pinWorld: THREE.Vector3;
  /** Velocity of the piston along its axis (m/s) per radian of crank rotation. */
  velocityPerRad: number;
  /** Current stroke index. */
  stroke: StrokeIndex;
}

/** Result of a valve kinematics computation. */
export interface ValveState {
  /** Lift in meters. */
  liftM: number;
  /** Whether the valve is open. */
  open: boolean;
}

/**
 * Pure kinematics for the 90-degree V8 cross-plane crankshaft.
 *
 * The single source of truth is the crankshaft rotation angle. Every part
 * position is computed from it, so changing RPM only changes the rate of
 * change of that angle and never introduces arbitrary interpolation.
 */
export class EngineKinematics {
  readonly cylinders: CylinderKinematics[] = [];
  readonly crankPins: CrankPinKinematics[] = [];

  /** Scratch vectors reused each frame to avoid allocations. */
  private _scratchQ = new THREE.Vector3();
  private _scratchP = new THREE.Vector3();
  private _scratchDir = new THREE.Vector3();
  private _scratchQuat = new THREE.Quaternion();
  private _scratchUp = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.buildCrankPins();
    this.buildCylinders();
  }

  /** Build the 4 crank pins at 90-degree cross-plane phases. */
  private buildCrankPins(): void {
    // Cross-plane: pins are spaced 90 degrees apart around the shaft.
    // The reference offset is shifted by 45 deg so that each pin lines up with
    // the cylinder axis it serves at TDC-compression (see pinForCylinder).
    for (let k = 0; k < 4; k++) {
      this.crankPins.push({
        index: k,
        offsetDeg: 45 + k * 90,
        zM: (k - 1.5) * ENGINE.crankPinAxialOffsetM,
      });
    }
  }

  /** Build the 8 cylinders with their axes, phases and pin assignments. */
  private buildCylinders(): void {
    const halfBank = degToRad(ENGINE.halfBankAngleDeg);
    // Bank A (left, 1,3,5,7): axis tilted +45 deg from vertical about Z.
    // Bank B (right, 2,4,6,8): axis tilted -45 deg from vertical about Z.
    const bankA = new THREE.Vector3(-Math.sin(halfBank), Math.cos(halfBank), 0);
    const bankB = new THREE.Vector3(Math.sin(halfBank), Math.cos(halfBank), 0);

    // Cylinder phase table derived from the firing order 1-8-4-3-6-5-7-2.
    // Cylinder 1 is the reference (phase 0). Each subsequent firing cylinder
    // is offset by 90 crank degrees.
    const phases: Record<number, number> = {
      1: 0,
      8: 90,
      4: 180,
      3: 270,
      6: 360,
      5: 450,
      7: 540,
      2: 630,
    };

    // Cylinder z positions per bank (front to back).
    const pitch = ENGINE.cylinderPitchM;
    const zPositions = [-1.5 * pitch, -0.5 * pitch, 0.5 * pitch, 1.5 * pitch];

    for (let i = 0; i < 8; i++) {
      const id = i + 1;
      // Bank A = odd cylinder numbers (1,3,5,7); Bank B = even (2,4,6,8).
      const bank: 'A' | 'B' = id % 2 === 1 ? 'A' : 'B';
      const axis = (bank === 'A' ? bankA : bankB).clone();
      const perp = new THREE.Vector3(-axis.y, axis.x, 0);
      const phaseDeg = phases[id];
      // The pin serving cylinder i must point along u_i at TDC-compression.
      const pinIndex = this.pinForCylinder(id);
      const pin = this.crankPins[pinIndex];
      // Position within the bank: bank A uses (id-1)/2, bank B uses (id-2)/2.
      const slot = bank === 'A' ? (id - 1) / 2 : (id - 2) / 2;
      const zOffsetM = zPositions[slot];
      this.cylinders.push({
        id,
        bank,
        axis,
        perp,
        phaseDeg,
        pinIndex,
        zOffsetM,
        crankPinZM: pin.zM,
      });
    }
  }

  /** Determine which crank pin serves a given cylinder. */
  private pinForCylinder(id: number): number {
    // Each crank pin serves one cylinder from each bank (opposite banks).
    // Pin 0 -> cylinders 5,6 ; Pin 1 -> 1,2 ; Pin 2 -> 3,4 ; Pin 3 -> 7,8.
    const map: Record<number, number> = {
      1: 1, 2: 1,
      3: 2, 4: 2,
      5: 0, 6: 0,
      7: 3, 8: 3,
    };
    return map[id];
  }

  getCylinder(id: number): CylinderKinematics {
    const c = this.cylinders.find((x) => x.id === id);
    if (!c) throw new Error(`Unknown cylinder ${id}`);
    return c;
  }

  /**
   * Compute the axial piston stroke s from the slider-crank relation:
   *   s = dot(q, u) + sqrt(L^2 - dot(q, v)^2)
   * where q is the crank pin position relative to the crank center, u is the
   * cylinder axis unit vector and v its perpendicular.
   */
  computeStroke(crankAngleRad: number, cylinderId: number): number {
    const cyl = this.getCylinder(cylinderId);
    const pin = this.crankPins[cyl.pinIndex];
    const q = this.crankPinWorld(crankAngleRad, cyl.pinIndex, this._scratchQ);
    const dotU = q.dot(cyl.axis);
    const dotV = q.dot(cyl.perp);
    const L = ENGINE.rodLengthM;
    const r = ENGINE.crankRadiusM;
    // Guard against floating point under sqrt when the rod ratio is large.
    const discriminant = L * L - dotV * dotV;
    if (discriminant < 0) {
      throw new Error(`Rod length too short for cylinder ${cylinderId}`);
    }
    return dotU + Math.sqrt(discriminant);
  }

  /** World position of a crank pin for a given crank angle. */
  crankPinWorld(crankAngleRad: number, pinIndex: number, out: THREE.Vector3): THREE.Vector3 {
    const pin = this.crankPins[pinIndex];
    const alpha = normalizeAngleRad(crankAngleRad + degToRad(pin.offsetDeg));
    const r = ENGINE.crankRadiusM;
    out.set(r * Math.cos(alpha), r * Math.sin(alpha), pin.zM);
    return out;
  }

  /** World position of the piston pin for a given crank angle. */
  pistonPinWorld(crankAngleRad: number, cylinderId: number, out: THREE.Vector3): THREE.Vector3 {
    const cyl = this.getCylinder(cylinderId);
    const s = this.computeStroke(crankAngleRad, cylinderId);
    out.copy(cyl.axis).multiplyScalar(s);
    out.z += cyl.zOffsetM;
    return out;
  }

  /** Full piston state for a cylinder at a given crank angle. */
  getPistonState(crankAngleRad: number, cylinderId: number): PistonState {
    const cyl = this.getCylinder(cylinderId);
    const pinWorld = this.pistonPinWorld(crankAngleRad, cylinderId, this._scratchP);
    const strokeM = this.computeStroke(crankAngleRad, cylinderId);
    // Analytic derivative of s with respect to crank angle (m/rad).
    // x = theta - phase is the crank angle relative to the cylinder axis.
    const x = normalizeAngleRad(crankAngleRad - degToRad(cyl.phaseDeg));
    const r = ENGINE.crankRadiusM;
    const L = ENGINE.rodLengthM;
    const sinA = Math.sin(x);
    const cosA = Math.cos(x);
    const root = Math.sqrt(Math.max(L * L - (r * sinA) * (r * sinA), 1e-9));
    // ds/dx = -r*sin(x) - (r^2 sin x cos x)/root
    const velocityPerRad = -r * sinA - (r * r * sinA * cosA) / root;
    const stroke = this.strokeFor(crankAngleRad, cylinderId);
    return { strokeM, pinWorld: pinWorld.clone(), velocityPerRad, stroke };
  }

  /** Determine the current stroke of a cylinder from its cycle angle. */
  private strokeFor(crankAngleRad: number, cylinderId: number): StrokeIndex {
    const cyl = this.getCylinder(cylinderId);
    const cycleAngleDeg = normalizeAngle720Deg(radToDeg(crankAngleRad) - cyl.phaseDeg);
    if (cycleAngleDeg < 180) return 2; // power
    if (cycleAngleDeg < 360) return 3; // exhaust
    if (cycleAngleDeg < 540) return 0; // intake
    return 1; // compression
  }

  /** Public accessor for the current stroke of a cylinder. */
  getStroke(crankAngleRad: number, cylinderId: number): StrokeIndex {
    return this.strokeFor(crankAngleRad, cylinderId);
  }

  /** Cycle angle of a cylinder in degrees within [0,720). */
  getCycleAngleDeg(crankAngleRad: number, cylinderId: number): number {
    const cyl = this.getCylinder(cylinderId);
    return normalizeAngle720Deg(radToDeg(crankAngleRad) - cyl.phaseDeg);
  }

  /** Camshaft rotation angle in radians (half the crank speed). */
  getCamAngleRad(crankAngleRad: number, bank: 'A' | 'B'): number {
    // Camshafts rotate at exactly half the crankshaft speed.
    return normalizeAngleRad(crankAngleRad * 0.5);
  }

  /** Valve lift for a given cylinder and valve type at a given crank angle. */
  getValveLift(crankAngleRad: number, cylinderId: number, type: ValveType): ValveState {
    const cyl = this.getCylinder(cylinderId);
    const cycleAngleDeg = normalizeAngle720Deg(radToDeg(crankAngleRad) - cyl.phaseDeg);
    const duration = type === 'intake' ? ENGINE.intakeDurationDeg : ENGINE.exhaustDurationDeg;
    // Valve events are tied to the stroke boundaries:
    //   intake valve opens at TDC-exhaust (cycleAngle 360) and stays open
    //   through the intake stroke; exhaust valve opens at BDC of the power
    //   stroke (cycleAngle 180) and closes after TDC-exhaust.
    const openStart = type === 'intake' ? 360 : 180;
    const openEnd = openStart + duration;
    let liftM = 0;
    let open = false;
    if (cycleAngleDeg >= openStart && cycleAngleDeg < openEnd) {
      // Cosine cam profile: smooth ramp from zero to max and back.
      const t = (cycleAngleDeg - openStart) / duration;
      const phase = t * Math.PI;
      liftM = ENGINE.maxValveLiftM * 0.5 * (1 - Math.cos(phase));
      open = liftM > 1e-6;
    }
    return { liftM, open };
  }

  /** Which cylinder is currently firing (in the power stroke) at this crank angle. */
  getFiringCylinder(crankAngleRad: number): number {
    // The most recently fired cylinder is the one whose firing phase is the
    // smallest non-negative distance behind the current crank angle.
    const crankDeg = normalizeAngle720Deg(radToDeg(crankAngleRad));
    const firingPhases: Record<number, number> = {
      1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
    };
    let best = -1;
    let bestDist = Infinity;
    for (const [idStr, phase] of Object.entries(firingPhases)) {
      const id = Number(idStr);
      // Distance since this cylinder last fired, in [0,720).
      const dist = normalizeAngle720Deg(crankDeg - phase);
      if (dist < bestDist) {
        bestDist = dist;
        best = id;
      }
    }
    return best;
  }

  /** Direction from crank pin to piston pin (for rod orientation). */
  getRodDirection(crankAngleRad: number, cylinderId: number, out: THREE.Vector3): THREE.Vector3 {
    const cyl = this.getCylinder(cylinderId);
    const q = this.crankPinWorld(crankAngleRad, cyl.pinIndex, this._scratchQ);
    const p = this.pistonPinWorld(crankAngleRad, cylinderId, this._scratchP);
    out.copy(p).sub(q).normalize();
    return out;
  }

  /** Quaternion that orients a rod group's local +Y toward the piston pin. */
  getRodQuaternion(crankAngleRad: number, cylinderId: number): THREE.Quaternion {
    const dir = this.getRodDirection(crankAngleRad, cylinderId, this._scratchDir);
    return this._scratchQuat.setFromUnitVectors(this._scratchUp, dir);
  }

  /** Piston pin world position used by the connecting rod small end. */
  getRodSmallEndWorld(crankAngleRad: number, cylinderId: number): THREE.Vector3 {
    return this.pistonPinWorld(crankAngleRad, cylinderId, this._scratchP).clone();
  }

  /** Crank pin world position used by the connecting rod big end. */
  getRodBigEndWorld(crankAngleRad: number, cylinderId: number): THREE.Vector3 {
    const cyl = this.getCylinder(cylinderId);
    return this.crankPinWorld(crankAngleRad, cyl.pinIndex, this._scratchQ).clone();
  }

  /** Verify that a computed rod length equals the nominal rod length. */
  verifyRodLength(crankAngleRad: number, cylinderId: number): boolean {
    const big = this.getRodBigEndWorld(crankAngleRad, cylinderId);
    const small = this.getRodSmallEndWorld(crankAngleRad, cylinderId);
    const len = big.distanceTo(small);
    return Math.abs(len - ENGINE.rodLengthM) < 1e-6;
  }

  /** Verify that a piston pin stays on its cylinder axis line. */
  verifyPistonOnAxis(crankAngleRad: number, cylinderId: number): boolean {
    const cyl = this.getCylinder(cylinderId);
    const p = this.pistonPinWorld(crankAngleRad, cylinderId, this._scratchP);
    // Project onto the axis; the perpendicular component must be ~0.
    const along = p.dot(cyl.axis);
    const perpComp = p.dot(cyl.perp);
    return Math.abs(perpComp) < 1e-6 && Math.abs(along - this.computeStroke(crankAngleRad, cylinderId)) < 1e-6;
  }

  /** Compute all piston states over a full 720-degree range for testing. */
  getAllPistonStates(crankAngleRad: number): Map<number, PistonState> {
    const map = new Map<number, PistonState>();
    for (let i = 1; i <= 8; i++) {
      map.set(i, this.getPistonState(crankAngleRad, i));
    }
    return map;
  }
}