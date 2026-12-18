import * as THREE from "three";
import { EngineKinematics } from "./EngineKinematics";

/**
 * FourStrokeCycle — manages the 720° four-stroke cycle, firing order, and
 * stroke-state tracking for all 8 cylinders.
 *
 * The cycle angle is measured within the 720° four-stroke cycle. Each
 * cylinder performs exactly one power stroke (with ignition at its TDC) per
 * 720°, and successive firings are spaced 90° apart per the firing order
 * 1→8→4→3→6→5→7→2.
 */

export type StrokeName = "intake" | "compression" | "power" | "exhaust";

export interface CylinderCycleState {
  id: number;
  stroke: StrokeName;
  /** 0..1 position of the piston within its stroke (TDC=0, BDC=1). */
  pistonFraction: number;
  /** True while this cylinder is in its power stroke (firing window). */
  firing: boolean;
  /** Valve lifts (0..1) for intake and exhaust valves. */
  intakeLift: number;
  exhaustLift: number;
}

export class FourStrokeCycle {
  private kin: EngineKinematics;

  constructor(kin: EngineKinematics) {
    this.kin = kin;
  }

  /**
   * Compute the cycle state for all cylinders at a given crank angle.
   * @param crankAngleRad current crankshaft rotation (radians)
   * @param cycleAngleDeg 0..720 cycle angle (derived from crank angle + phase)
   */
  computeAllStates(
    crankAngleRad: number,
    cycleAngleDeg: number,
  ): CylinderCycleState[] {
    const states: CylinderCycleState[] = [];
    for (const cyl of this.kin.cylinders) {
      states.push(this.computeCylinderState(cyl, crankAngleRad, cycleAngleDeg));
    }
    return states;
  }

  private computeCylinderState(
    cyl: EngineKinematics["cylinders"][number],
    crankAngleRad: number,
    cycleAngleDeg: number,
  ): CylinderCycleState {
    const stroke = this.kin.strokeAt(cyl, cycleAngleDeg) as StrokeName;
    const pistonFraction = this.kin.pistonStrokeFraction(cyl, crankAngleRad);
    const intakeLift = this.kin.valveLift(cyl, "intake", cycleAngleDeg);
    const exhaustLift = this.kin.valveLift(cyl, "exhaust", cycleAngleDeg);

    // Firing: the cylinder is "firing" while in its power stroke.
    const firing = stroke === "power";

    return { id: cyl.id, stroke, pistonFraction, firing, intakeLift, exhaustLift };
  }

  /** Which cylinder is currently firing (in the power stroke). */
  get firingCylinder(): number {
    // Placeholder; callers pass the current cycle angle.
    return this.kin.firingCylinderAt(0);
  }

  /**
   * Determine the firing cylinder at a given cycle angle.
   */
  firingCylinderAt(cycleAngleDeg: number): number {
    return this.kin.firingCylinderAt(cycleAngleDeg);
  }

  /**
   * Compute the cycle angle (0..720) from the crank angle. The cycle angle is
   * offset so that cylinder 1's ignition TDC corresponds to cycleAngle = 0.
   * Cylinder 1 ignites at crankAngle ≡ its TDC angle (axisAngle − phase), so
   * we subtract that reference.
   */
  cycleAngleFromCrank(crankAngleRad: number): number {
    const deg = (crankAngleRad * 180 / Math.PI) % 720;
    // Cylinder 1's TDC crank angle: axisAngle(45°) − phase. We want that to be
    // cycleAngle 0, so we subtract the TDC reference from the crank angle.
    const cyl1 = this.kin.cylinders.find((c) => c.id === 1)!;
    const cyl1TdcCrank = ((45 - cyl1.crankPhaseDeg) % 360 + 360) % 360;
    return ((deg - cyl1TdcCrank) % 720 + 720) % 720;
  }

  /** Stroke colors for visualization (Korean labels included). */
  static strokeColors(): Record<StrokeName, THREE.Color> {
    return {
      intake: new THREE.Color(0x3b82f6), // blue
      compression: new THREE.Color(0xa855f7), // purple
      power: new THREE.Color(0xff6b1a), // orange-red
      exhaust: new THREE.Color(0x9ca3af), // gray
    };
  }

  static strokeLabelsKo(): Record<StrokeName, string> {
    return {
      intake: " 흡기",
      compression: " 압축",
      power: " 연소/동력",
      exhaust: " 배기",
    };
  }
}