import * as THREE from "three";
import { type CylinderKinematics } from "../core/EngineKinematics";
import { computeValveLift, DEFAULT_VALVE_TIMING, type ValveTiming } from "../core/FourStrokeCycle";

/** Shared valve materials */
export interface ValveMaterials {
  stem: THREE.Material;
  head: THREE.Material;
  spring: THREE.Material;
  lifter: THREE.Material;
}

/**
 * Procedural valve assembly for one cylinder (intake + exhaust valves).
 * Each valve group's local +Y aligns with the cylinder axis (stem direction).
 * Valves open by moving along +Y (away from the seat) by the computed lift.
 */
export class ValveAssembly {
  readonly group: THREE.Group;
  private cyl: CylinderKinematics;
  private intakeValve: THREE.Group;
  private exhaustValve: THREE.Group;
  private maxLiftMm = 8;
  private basePositions: Map<THREE.Group, THREE.Vector3> = new Map();

  constructor(cyl: CylinderKinematics, mats: ValveMaterials) {
    this.cyl = cyl;
    this.group = new THREE.Group();
    this.group.name = `valves-${cyl.index}`;

    this.intakeValve = this.buildValve(mats, "intake");
    this.exhaustValve = this.buildValve(mats, "exhaust");

    // Position valves near the cylinder head, offset along the perpendicular
    const axis = cyl.axis;
    const perp = cyl.perp;
    const valveSpacing = 16;
    const headOffset = 34; // distance from crank center to valve seat region

    this.intakeValve.position
      .copy(axis.clone().multiplyScalar(headOffset))
      .add(perp.clone().multiplyScalar(-valveSpacing));
    this.exhaustValve.position
      .copy(axis.clone().multiplyScalar(headOffset))
      .add(perp.clone().multiplyScalar(valveSpacing));

    // Orient each valve so +Y aligns with the cylinder axis (stem direction)
    const stemQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    this.intakeValve.quaternion.copy(stemQuat);
    this.exhaustValve.quaternion.copy(stemQuat);

    // Store base positions for lift application
    this.basePositions.set(this.intakeValve, this.intakeValve.position.clone());
    this.basePositions.set(this.exhaustValve, this.exhaustValve.position.clone());

    this.group.add(this.intakeValve);
    this.group.add(this.exhaustValve);

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private buildValve(mats: ValveMaterials, type: "intake" | "exhaust"): THREE.Group {
    const valve = new THREE.Group();
    valve.name = `valve-${type}`;

    // Valve stem (extends in +Y toward the camshaft)
    const stemGeo = new THREE.CylinderGeometry(2.5, 2.5, 36, 12);
    const stem = new THREE.Mesh(stemGeo, mats.stem);
    stem.position.y = 18;
    stem.name = "stem";
    valve.add(stem);

    // Valve head (poppet) at the bottom (-Y), pointing into the cylinder
    const headGeo = new THREE.ConeGeometry(7, 6, 16);
    const head = new THREE.Mesh(headGeo, mats.head);
    head.position.y = -3;
    head.rotation.x = Math.PI;
    head.name = "head";
    valve.add(head);

    // Valve spring (around the stem)
    const springGeo = new THREE.TorusKnotGeometry(5, 1.1, 48, 6, 9, 3);
    const spring = new THREE.Mesh(springGeo, mats.spring);
    spring.position.y = 10;
    spring.name = "spring";
    valve.add(spring);

    // Valve lifter / follower (below the seat)
    const lifterGeo = new THREE.CylinderGeometry(5.5, 5.5, 7, 12);
    const lifter = new THREE.Mesh(lifterGeo, mats.lifter);
    lifter.position.y = -9;
    lifter.name = "lifter";
    valve.add(lifter);

    return valve;
  }

  /** Update valve lifts from engine state */
  update(crankAngleRad: number): void {
    const crankAngleDeg = (crankAngleRad * 180) / Math.PI;
    const lifts = computeValveLift(this.cyl, crankAngleDeg, DEFAULT_VALVE_TIMING, this.maxLiftMm);

    // Move each valve along the cylinder axis by its lift amount
    this.applyLift(this.intakeValve, lifts.intakeLift);
    this.applyLift(this.exhaustValve, lifts.exhaustLift);
  }

  private applyLift(valveGroup: THREE.Group, liftMm: number): void {
    const base = this.basePositions.get(valveGroup);
    if (!base) return;
    // Offset along the cylinder axis direction by lift
    const offset = this.cyl.axis.clone().multiplyScalar(liftMm);
    valveGroup.position.copy(base).add(offset);
  }

  setMaxLift(mm: number): void {
    this.maxLiftMm = mm;
  }

  getCylinder(): CylinderKinematics {
    return this.cyl;
  }
}