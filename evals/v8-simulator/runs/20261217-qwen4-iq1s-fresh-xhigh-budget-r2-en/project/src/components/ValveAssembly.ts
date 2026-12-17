import * as THREE from "three";
import { EngineKinematics } from "../core/EngineKinematics";

/**
 * ValveAssembly — one valve (intake or exhaust) for a cylinder, built
 * procedurally.
 *
 * Parts:
 *   - Valve stem + head (poppet valve)
 *   - Valve spring (coil spring)
 *   - Valve lifter / follower (hydraulic lifter style)
 *
 * The valve opens and closes according to the engine's four-stroke cycle,
 * linked to the intake, compression, power, and exhaust strokes. Lift is
 * computed by EngineKinematics.valveLift() so the motion is real kinematics,
 * not an arbitrary animation.
 */

export type ValveKind = "intake" | "exhaust";

export class ValveAssembly {
  readonly group: THREE.Group;
  private kin: EngineKinematics;
  private cylId: number;
  private kind: ValveKind;
  private stemGroup!: THREE.Group; // moves with lift
  private springGroup!: THREE.Group; // compresses with lift

  constructor(kin: EngineKinematics, cylinderId: number, kind: ValveKind) {
    this.kin = kin;
    this.cylId = cylinderId;
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = `Valve_${kind}_${cylinderId}`;

    this.buildValve();
    this.buildSpring();
    this.buildLifter();
  }

  /**
   * Update the valve lift from the current cycle angle.
   * @param cycleAngleDeg 0..720 cycle angle
   */
  update(cycleAngleDeg: number): void {
    const cyl = this.kin.cylinders.find((c) => c.id === this.cylId)!;
    const lift = this.kin.valveLift(cyl, this.kind, cycleAngleDeg);

    // Maximum valve lift (mm-scale). We move the stem by `lift * maxLift`.
    const maxLift = 0.012; // 12 mm maximum lift
    const displacement = lift * maxLift;

    // Move the valve stem group down (into the cylinder) by the displacement.
    // The stem's local direction is along the cylinder axis (negative Y in our
    // assembly frame points into the combustion chamber).
    this.stemGroup.position.y = -displacement;

    // Compress the spring by the same amount (the spring retainer moves with
    // the stem, so we scale/compress the spring group).
    this.springGroup.scale.y = 1 - displacement / maxLift * 0.3;
  }

  private buildValve(): void {
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xb0b6c2,
      metalness: 0.9,
      roughness: 0.3,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: this.kind === "intake" ? 0x8fb8d0 : 0xc07040,
      metalness: 0.7,
      roughness: 0.45,
    });

    // Valve stem group (moves with lift).
    this.stemGroup = new THREE.Group();
    this.stemGroup.name = "ValveStem";

    // Stem: a long thin cylinder.
    const stemGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.12, 16);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(0, 0.06, 0);
    this.stemGroup.add(stem);

    // Valve head: a disc at the bottom of the stem (the poppet).
    const headGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.012, 24);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, -0.006, 0);
    this.stemGroup.add(head);

    this.group.add(this.stemGroup);
  }

  private buildSpring(): void {
    const springMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0ab,
      metalness: 0.8,
      roughness: 0.4,
    });

    // Valve spring: a helical coil. We model it with a TubeGeometry along a
    // helix path. The spring group compresses with lift.
    this.springGroup = new THREE.Group();
    this.springGroup.name = "ValveSpring";

    const turns = 6;
    const radius = 0.012;
    const pitch = 0.014;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= turns * 24; i++) {
      const t = i / (turns * 24);
      const angle = t * turns * Math.PI * 2;
      points.push(
        new THREE.Vector3(
          Math.cos(angle) * radius,
          t * pitch * turns,
          Math.sin(angle) * radius,
        ),
      );
    }
    const springCurve = new THREE.CatmullRomCurve3(points);
    const springGeo = new THREE.TubeGeometry(
      springCurve,
      turns * 24,
      0.003,
      8,
      false,
    );
    const spring = new THREE.Mesh(springGeo, springMat);
    spring.position.set(0, 0.02, 0);
    this.springGroup.add(spring);

    this.group.add(this.springGroup);
  }

  private buildLifter(): void {
    const lifterMat = new THREE.MeshStandardMaterial({
      color: 0x8a8f99,
      metalness: 0.85,
      roughness: 0.35,
    });

    // Valve lifter / follower: a cylinder that sits below the valve stem and
    // is pushed by the cam lobe. We model it as a static guide + a moving
    // lifter body. For simplicity we'll represent it as a fixed guide cup.
    const guideGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.04, 24);
    const guide = new THREE.Mesh(guideGeo, lifterMat);
    guide.position.set(0, -0.04, 0);
    guide.name = "LifterGuide";
    this.group.add(guide);

    // Lifter body (decorative).
    const lifterBodyGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 24);
    const lifterBody = new THREE.Mesh(lifterBodyGeo, lifterMat);
    lifterBody.position.set(0, -0.06, 0);
    lifterBody.name = "LifterBody";
    this.group.add(lifterBody);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
  }
}