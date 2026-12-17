import * as THREE from "three";

/**
 * EngineKinematics — slider-crank kinematics for a 90° V8 cross-plane crank.
 *
 * Coordinate system (consistent with the rest of the project):
 *   - Crankshaft rotates about the engine's longitudinal axis = +Z.
 *   - Crank center is at the origin (0, 0, 0).
 *   - Each cylinder axis lies in a plane perpendicular to Z and makes ±45°
 *     with the vertical (+Y) axis. Bank A (cylinders 1,3,5,7) tilts toward
 *     +X; bank B (cylinders 2,4,6,8) tilts toward −X.
 *   - u = cylinder-axis unit vector (pointing outward from the crank center).
 *   - v = unit vector perpendicular to u, lying in the same plane as u and Z
 *     (v = u × Ẑ). The crank pin orbits in the XY plane, so q·v is the
 *     "offset" component that the rod must accommodate.
 *
 * Piston-pin axial position (the spec's required formula):
 *   s = dot(q, u) + sqrt(L² − dot(q, v)²)
 * where L is the center-to-center connecting-rod length and q is the crank-pin
 * position relative to the crank center. We take the positive root so the
 * piston stays on the outward (cylinder-head) side of the crank center.
 */

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

/** One cylinder's kinematic parameters, fixed at construction. */
export interface CylinderKinematics {
  readonly id: number; // 1..8
  readonly bank: 0 | 1; // 0 = left bank (1,3,5,7), 1 = right bank (2,4,6,8)
  readonly crankPhaseDeg: number; // TDC crank angle for this cylinder (mod 360)
  readonly axisU: THREE.Vector3; // cylinder-axis unit vector (outward)
  readonly axisV: THREE.Vector3; // perpendicular to u (in u–Z plane)
  readonly pinZ: number; // axial position of this cylinder's crank pin along Z
  readonly rodLength: number; // L, center-to-center rod length
  readonly crankRadius: number; // r
}

/** Live state computed for one cylinder from the current crank angle. */
export interface PistonState {
  s: number; // piston-pin axial position (distance from crank center along u)
  q: THREE.Vector3; // crank-pin position (relative to crank center)
  pistonPin: THREE.Vector3; // piston-pin position (relative to crank center)
  velocity: number; // ds/dt in m/s (positive = outward / toward head)
  acceleration: number; // d²s/dt² in m/s²
}

/**
 * Cross-plane V8 crank phasing.
 *
 * A cross-plane crank has 4 crank pins at 90° phases. Each pin serves two
 * cylinders (one per bank). The pin pairs are offset by 90° from each other,
 * which is what "cross-plane" means. We encode this as:
 *   - Bank A cylinder k (1,3,5,7) shares crank pin with bank B cylinder
 *     (2,4,6,8) of the same throw index.
 *   - Throw j's crank pin phase = 90° * j (cross-plane offset).
 *
 * Firing order 1→8→4→3→6→5→7→2 with 90° intervals is satisfied by choosing
 * each cylinder's TDC phase so that successive firings are 90° apart.
 */
export class EngineKinematics {
  /** All 8 cylinders' kinematic parameters. */
  readonly cylinders: CylinderKinematics[] = [];

  constructor(opts: {
    crankRadius?: number; // r, meters
    rodLength?: number; // L, meters (center-to-center)
    bankAngleDeg?: number; // 45 for a 90° V
    pinSpacingZ?: number; // axial spacing between the two shared-pin halves
  }) {
    const crankRadius = opts.crankRadius ?? 0.045; // 45 mm stroke radius
    const rodLength = opts.rodLength ?? 0.16; // 160 mm rod length
    const bankAngle = (opts.bankAngleDeg ?? 45) * DEG2RAD;
    const pinSpacingZ = opts.pinSpacingZ ?? 0.09; // axial offset to avoid rod interference

    const sinB = Math.sin(bankAngle);
    const cosB = Math.cos(bankAngle);

    // Cylinder layout: bank A = 1,3,5,7 (tilt +X), bank B = 2,4,6,8 (tilt −X).
    // Throw index j = 0..3 maps to cylinder pairs (each throw's crank pin is
    // shared by one bank-A and one bank-B cylinder).
    //
    // Firing order 1→8→4→3→6→5→7→2 with 90° intervals. We assign each
    // cylinder's crank-pin phase so that:
    //   - TDC occurs when the crank pin points along the cylinder axis u_i.
    //   - Successive firings in the order are 90° apart (mod 720).
    //
    // The phase is chosen as: phase_i = angle(u_i) − ignitionCrankAngle_i,
    // where ignitionCrankAngle_i is the crank angle at which cylinder i fires.
    // We set ignitionCrankAngle_i from the firing order so that cylinder 1
    // fires at 0° and each later cylinder is +90°.
    const firingOrder = [1, 8, 4, 3, 6, 5, 7, 2];

    // The angle of each cylinder's axis (from +X) — bank A is +45°, bank B −45°
    // (i.e. 135° measured from +X toward +Y).
    const axisAngleByCylinder = new Map<number, number>();
    for (let i = 1; i <= 8; i++) {
      const bank = i % 2 === 1 ? 0 : 1;
      // Bank A: u points up-right (+X,+Y) → angle +45°.
      // Bank B: u points up-left (−X,+Y) → angle 135°.
      axisAngleByCylinder.set(i, bank === 0 ? 45 : 135);
    }

    // Ignition crank angle per cylinder (mod 720), from the firing order.
    const ignitionCrankByCylinder = new Map<number, number>();
    firingOrder.forEach((cyl, idx) => {
      ignitionCrankByCylinder.set(cyl, (idx * 90) % 720);
    });

    for (let i = 1; i <= 8; i++) {
      const bank = i % 2 === 1 ? 0 : 1; // odd = bank A (1,3,5,7), even = bank B
      const throwIndex = Math.floor((i - 1) / 2); // 0..3
      const axisAngle = axisAngleByCylinder.get(i)!;
      const ignitionCrank = ignitionCrankByCylinder.get(i)!;

      // Crank-pin phase: chosen so that TDC (pin along +u_i) coincides with
      // the cylinder's ignition crank angle. phase_i = axisAngle − ignitionCrank.
      const phaseDeg = ((axisAngle - ignitionCrank) % 360 + 360) % 360;

      // Cylinder axis unit vector: tilted ±45° from +Y, in the XY plane.
      const u = new THREE.Vector3(
        (bank === 0 ? 1 : -1) * sinB,
        cosB,
        0,
      ).normalize();

      // Perpendicular to u, in the u–Z plane: v = u × Ẑ.
      const v = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 0, 1)).normalize();

      // Axial position of this cylinder's crank pin along Z. The two banks'
      // cylinders share a pin, but we offset them axially so the rods do not
      // interfere (a real V8 uses a single crank pin per throw with the rods
      // side-by-side; here we model a small axial offset for clarity).
      const pinZ = (throwIndex - 1.5) * pinSpacingZ;

      this.cylinders.push({
        id: i,
        bank,
        crankPhaseDeg: phaseDeg,
        axisU: u.clone(),
        axisV: v.clone(),
        pinZ,
        rodLength,
        crankRadius,
      });
    }
  }

  /**
   * Compute the full piston state for one cylinder at a given crank angle.
   * @param crankAngleRad crankshaft rotation angle (radians), any value; we
   *                      reduce it mod 2π internally for kinematics.
   * @param omegaRadPerSec angular velocity of the crankshaft (rad/s).
   */
  computePistonState(
    cyl: CylinderKinematics,
    crankAngleRad: number,
    omegaRadPerSec: number,
  ): PistonState {
    const r = cyl.crankRadius;
    const L = cyl.rodLength;

    // Crank-pin angle for this cylinder: crank rotation + its TDC phase offset.
    // At TDC (crankAngle ≡ phase), the pin points along +u.
    const pinAngle = crankAngleRad + cyl.crankPhaseDeg * DEG2RAD;

    // Crank-pin position relative to crank center, in the orbit plane (XY)
    // plus the axial offset z.
    const q = new THREE.Vector3(
      r * Math.cos(pinAngle),
      r * Math.sin(pinAngle),
      cyl.pinZ,
    );

    // Spec formula: s = dot(q, u) + sqrt(L² − dot(q, v)²)
    const du = q.dot(cyl.axisU);
    const dv = q.dot(cyl.axisV);
    const under = L * L - dv * dv;
    if (under < 0) {
      // Should not happen for a real engine (L >> r). Clamp defensively.
      throw new Error(
        `Rod offset exceeds rod length for cylinder ${cyl.id} (dv=${dv})`,
      );
    }
    const s = du + Math.sqrt(under);

    // Piston-pin position: p = s * u (the pin sits on the cylinder axis).
    const pistonPin = new THREE.Vector3().copy(cyl.axisU).multiplyScalar(s);

    // Velocity and acceleration via finite differences of the analytic form.
    // ds/dθ = −r sin(θ+φ) + (−r cos(θ+φ)·dv)/sqrt(...) ... we differentiate
    // s(θ) = r cos(θ+φ) + sqrt(L² − (−r sin(θ+φ))²) numerically for robustness.
    const eps = 1e-6;
    const dsdtheta =
      (this.computeS(cyl, pinAngle + eps) - this.computeS(cyl, pinAngle - eps)) /
      (2 * eps);
    const velocity = dsdtheta * omegaRadPerSec;

    const d2sdtheta2 =
      (this.computeS(cyl, pinAngle + 2 * eps) - 2 * this.computeS(cyl, pinAngle) +
        this.computeS(cyl, pinAngle - 2 * eps)) /
      (4 * eps * eps);
    const acceleration = d2sdtheta2 * omegaRadPerSec * omegaRadPerSec;

    return { s, q, pistonPin, velocity, acceleration };
  }

  /** Internal: compute s for a given pin angle (used for finite differences). */
  private computeS(cyl: CylinderKinematics, pinAngle: number): number {
    const r = cyl.crankRadius;
    const L = cyl.rodLength;
    const q = new THREE.Vector3(
      r * Math.cos(pinAngle),
      r * Math.sin(pinAngle),
      cyl.pinZ,
    );
    const du = q.dot(cyl.axisU);
    const dv = q.dot(cyl.axisV);
    return du + Math.sqrt(Math.max(0, L * L - dv * dv));
  }

  /**
   * Piston position as a fraction of stroke (0 = TDC, 1 = BDC).
   * Used for visualizing stroke state and gas flow.
   */
  pistonStrokeFraction(cyl: CylinderKinematics, crankAngleRad: number): number {
    const st = this.computePistonState(cyl, crankAngleRad, 0);
    // TDC and BDC pin angles (the pin points along +u at TDC, −u at BDC).
    const tdcPinAngle = 0;
    const bdcPinAngle = Math.PI;
    const tdc = this.computeS(cyl, tdcPinAngle);
    const bdc = this.computeS(cyl, bdcPinAngle);
    const span = tdc - bdc; // positive (TDC is outward)
    return THREE.MathUtils.clamp((tdc - st.s) / span, 0, 1);
  }

  /**
   * Determine which stroke a cylinder is in at a given cycle angle.
   * Cycle angle is measured within the 720° four-stroke cycle.
   *
   * Returns: "intake" | "compression" | "power" | "exhaust"
   *
   * The power stroke (ignition) begins at the cylinder's TDC in the cycle.
   * We map strokes onto the cycle angle so that:
   *   - 0°..180°  (relative to ignition TDC) = intake + compression... 
   * Actually, let's define relative to the ignition TDC:
   *   - [0°, 90°)   = power stroke (expansion) — wait.
   *
   * Let me re-derive. For a four-stroke cycle, starting at the ignition TDC:
   *   - Power stroke: TDC → BDC (0° → 180° crank)
   *   - Exhaust stroke: BDC → TDC (180° → 360°)
   *   - Intake stroke: TDC → BDC (360° → 540°)
   *   - Compression stroke: BDC → TDC (540° → 720°)
   *
   * So relative to ignition TDC (cycleAngle = 0 at ignition):
   *   - [0°, 180°)     = power
   *   - [180°, 360°)   = exhaust
   *   - [360°, 540°)   = intake
   *   - [540°, 720°)   = compression
   */
  strokeAt(cyl: CylinderKinematics, cycleAngleDeg: number): string {
    // Relative to this cylinder's ignition TDC, over the full 720° cycle.
    const rel = ((cycleAngleDeg - cyl.crankPhaseDeg) % 720 + 720) % 720;
    // Map to the four-stroke sequence relative to ignition TDC:
    //   [0°, 180°)     = power (expansion)
    //   [180°, 360°)   = exhaust
    //   [360°, 540°)   = intake
    //   [540°, 720°)   = compression
    if (rel < 180) return "power";
    if (rel < 360) return "exhaust";
    if (rel < 540) return "intake";
    return "compression";
  }

  /**
   * Valve timing: intake valve opens during intake stroke, exhaust valve
   * closes during exhaust stroke. We use a simple cam profile keyed to the
   * cycle angle so valves track the strokes.
   *
   * Returns lift fraction (0..1) for a given valve at a given cycle angle.
   */
  valveLift(
    cyl: CylinderKinematics,
    valve: "intake" | "exhaust",
    cycleAngleDeg: number,
  ): number {
    const rel = ((cycleAngleDeg - cyl.crankPhaseDeg) % 360 + 360) % 360;
    // Intake valve: opens near the start of the intake stroke (rel ≈ 360..540),
    // peaks mid-intake, closes near the end.
    // Exhaust valve: opens near the start of the exhaust stroke (rel ≈ 180..360),
    // peaks mid-exhaust, closes near the end.
    let lift = 0;
    if (valve === "intake") {
      // Intake window: rel in [360°, 540°) → peak at ~450°.
      const t0 = 360;
      const t1 = 540;
      if (rel >= t0 && rel < t1) {
        const x = (rel - t0) / (t1 - t0); // 0..1
        lift = Math.sin(x * Math.PI); // smooth open/close
      }
    } else {
      // Exhaust window: rel in [180°, 360°) → peak at ~270°.
      const t0 = 180;
      const t1 = 360;
      if (rel >= t0 && rel < t1) {
        const x = (rel - t0) / (t1 - t0);
        lift = Math.sin(x * Math.PI);
      }
    }
    return lift;
  }

  /**
   * Which cylinder is currently firing at a given cycle angle, per the firing
   * order. Each cylinder fires once per 720°, spaced 90° apart; we report the
   * cylinder whose most recent ignition (at a 90° boundary) is the latest.
   */
  firingCylinderAt(cycleAngleDeg: number): number {
    const firingOrder = [1, 8, 4, 3, 6, 5, 7, 2];
    // The most recent firing occurred at the last 90° boundary before the
    // current cycle angle.
    const idx = Math.floor(((cycleAngleDeg % 720) + 720) / 90) % 8;
    return firingOrder[idx];
  }

  /** Firing order as a numeric list. */
  get firingOrder(): number[] {
    return [1, 8, 4, 3, 6, 5, 7, 2];
  }
}