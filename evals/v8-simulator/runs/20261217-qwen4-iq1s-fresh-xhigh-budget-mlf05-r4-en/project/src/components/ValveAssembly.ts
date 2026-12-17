import * as THREE from 'three';
import { ENGINE, degToRad } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';
import type { EngineKinematics, ValveType } from '../core/EngineKinematics.js';

/**
 * Valve train for one cylinder: intake valve, exhaust valve, springs and
 * lifters. Valves open and close according to the four-stroke cycle using
 * kinematic valve lift computed by the shared EngineKinematics instance.
 */
export class ValveAssembly {
  readonly group = new THREE.Group();

  private intakeValve = new THREE.Group();
  private exhaustValve = new THREE.Group();
  private _up = new THREE.Vector3(0, 1, 0);
  private _quat = new THREE.Quaternion();
  private _pos = new THREE.Vector3();

  constructor(
    private materials: MaterialLibrary,
    private kinematics: EngineKinematics,
    readonly cylinderId: number,
  ) {
    this.build();
  }

  private build(): void {
    const cyl = this.kinematics.getCylinder(this.cylinderId);
    // Base position at the head deck along the cylinder axis.
    this._pos.copy(cyl.axis).multiplyScalar(ENGINE.rodLengthM + ENGINE.crankRadiusM + 0.06);
    this._pos.z += cyl.zOffsetM;
    this.group.position.copy(this._pos);
    this._quat.setFromUnitVectors(this._up, cyl.axis);
    this.group.quaternion.copy(this._quat);

    // Build intake and exhaust valves offset to opposite sides.
    this.buildValve(this.intakeValve, 'intake', 1);
    this.buildValve(this.exhaustValve, 'exhaust', -1);
    this.group.add(this.intakeValve, this.exhaustValve);
  }

  private buildValve(group: THREE.Group, type: ValveType, side: number): void {
    const stemR = ENGINE.valveStemDiameterM / 2;
    const headR = 0.018;

    // Valve head (disc) at the top of the stem.
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(headR, headR, 0.006, 16),
      this.materials.valveSteel,
    );
    head.position.y = 0.03;
    group.add(head);

    // Valve stem extending down from the head.
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(stemR, stemR, 0.06, 12),
      this.materials.valveSteel,
    );
    stem.position.y = 0;
    group.add(stem);

    // Valve spring: a helical tube around the stem.
    const springGeo = this.makeSpringGeometry(0.012, 0.05, 6);
    const spring = new THREE.Mesh(springGeo, this.materials.springSteel);
    spring.position.y = -0.02;
    group.add(spring);

    // Valve lifter / follower (tappet) below the stem.
    const lifter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.02, 12),
      this.materials.darkSteel,
    );
    lifter.position.y = -0.05;
    group.add(lifter);

    // Offset the valve to one side of the cylinder axis.
    group.position.x = side * 0.02;
  }

  /** Create a helical spring geometry around the local Y axis. */
  private makeSpringGeometry(radius: number, height: number, coils: number): THREE.TubeGeometry {
    const points: THREE.Vector3[] = [];
    const steps = coils * 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * coils;
      points.push(new THREE.Vector3(
        Math.cos(angle) * radius,
        t * height - height / 2,
        Math.sin(angle) * radius,
      ));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    return new THREE.TubeGeometry(curve, steps, 0.002, 6, false);
  }

  /** Update valve positions from the crank angle. */
  update(crankAngleRad: number): void {
    for (const [type, group] of [['intake', this.intakeValve], ['exhaust', this.exhaustValve]] as const) {
      const state = this.kinematics.getValveLift(crankAngleRad, this.cylinderId, type);
      // Move the valve up by the lift amount when open.
      group.position.y = state.liftM;
    }
  }

  /** Set transparency for valve parts. */
  setOpacity(value: number): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.transparent = value < 1;
        m.opacity = value;
      }
    });
  }

  /** Highlight the valve assembly. */
  setHighlight(highlight: boolean): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        const m = o.material as THREE.MeshStandardMaterial;
        m.emissive.setHex(highlight ? 0x334455 : 0x000000);
        m.emissiveIntensity = highlight ? 0.6 : 0;
      }
    });
  }
}