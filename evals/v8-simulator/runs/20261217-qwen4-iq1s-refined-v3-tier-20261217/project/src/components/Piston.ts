import * as THREE from "three";
import { EngineKinematics } from "../core/EngineKinematics";

/**
 * Piston — a real mechanical piston built procedurally.
 *
 * Parts:
 *   - Piston head (crown)
 *   - Piston skirt
 *   - Ring grooves + 3 piston rings (2 compression rings + 1 oil control ring)
 *   - Piston pin (wrist pin)
 *
 * The piston reciprocates exactly along its cylinder center axis. Its axial
 * position is computed by the slider-crank kinematics (EngineKinematics), so
 * it is not a simple sine wave — it accounts for the real rod length and the
 * rod-angle offset.
 */

export class Piston {
  readonly group: THREE.Group;
  private kin: EngineKinematics;
  private cylId: number;

  constructor(kin: EngineKinematics, cylinderId: number) {
    this.kin = kin;
    this.cylId = cylinderId;
    this.group = new THREE.Group();
    this.group.name = `Piston_${cylinderId}`;

    this.buildBody();
  }

  /**
   * Update the piston's position and orientation from the current crank angle.
   * @param crankAngleRad current crankshaft rotation
   */
  update(crankAngleRad: number): void {
    const cyl = this.kin.cylinders.find((c) => c.id === this.cylId)!;
    const st = this.kin.computePistonState(cyl, crankAngleRad, 0);

    // Position the piston group so its pin sits at s along the cylinder axis.
    // We orient the group to align with the cylinder axis (u) and place the
    // body centered on the pin.
    this.group.position.copy(st.pistonPin);
    // Orient: the piston's local +Y should align with the cylinder axis u.
    // We build a quaternion that rotates (0,1,0) to u.
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      cyl.axisU,
    );
    this.group.quaternion.copy(q);
  }

  private buildBody(): void {
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xc0c4cc,
      metalness: 0.7,
      roughness: 0.4,
    });
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0xa8acb4,
      metalness: 0.6,
      roughness: 0.5,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x6b6e78,
      metalness: 0.95,
      roughness: 0.2,
    });
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x8a8f99,
      metalness: 0.9,
      roughness: 0.3,
    });

    const boreRadius = 0.042; // cylinder bore radius ~42mm

    // Piston head (crown): a slightly domed disc at the top.
    const headGeo = new THREE.CylinderGeometry(boreRadius * 0.98, boreRadius, 0.03, 32);
    headGeo.rotateX(Math.PI / 2); // align along local Y (the axis)
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 0.05, 0); // above the pin
    head.name = "PistonHead";
    this.group.add(head);

    // Piston skirt: a cylinder below the head.
    const skirtGeo = new THREE.CylinderGeometry(boreRadius * 0.97, boreRadius * 0.97, 0.06, 32);
    skirtGeo.rotateX(Math.PI / 2);
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.set(0, -0.02, 0);
    skirt.name = "PistonSkirt";
    this.group.add(skirt);

    // Ring grooves: 3 thin grooves (we'll represent rings as thin tori).
    const ringPositions = [0.045, 0.02, -0.01];
    for (let i = 0; i < 3; i++) {
      const ringGeo = new THREE.TorusGeometry(boreRadius * 0.985, 0.004, 8, 32);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, ringPositions[i], 0);
      // Orient the torus perpendicular to the axis (local Y).
      ring.rotation.x = Math.PI / 2;
      ring.name = `PistonRing_${i}`;
      this.group.add(ring);
    }

    // Piston pin (wrist pin): a small cylinder through the skirt.
    const pinGeo = new THREE.CylinderGeometry(0.008, 0.008, boreRadius * 1.6, 16);
    pinGeo.rotateZ(Math.PI / 2); // align along local X (perpendicular to axis)
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.set(0, 0, 0);
    pin.name = "PistonPin";
    this.group.add(pin);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
  }
}