import * as THREE from "three";
import { EngineKinematics } from "../core/EngineKinematics";

/**
 * ConnectingRod — a real connecting rod built procedurally.
 *
 * Parts:
 *   - Big end (crank side) with bearing caps
 *   - Small end (piston pin side)
 *   - Rod body (I-beam / H-section)
 *   - Bearing shells at both ends
 *
 * The rod connects the crank-pin center and the piston-pin center exactly.
 * When the crankshaft rotates, the rod tilts naturally and maintains a
 * constant center-to-center length (the slider-crank constraint).
 */

export class ConnectingRod {
  readonly group: THREE.Group;
  private kin: EngineKinematics;
  private cylId: number;

  constructor(kin: EngineKinematics, cylinderId: number) {
    this.kin = kin;
    this.cylId = cylinderId;
    this.group = new THREE.Group();
    this.group.name = `ConnectingRod_${cylinderId}`;

    this.buildBody();
  }

  /**
   * Update the rod's position and orientation from the current crank angle.
   * The rod is placed so that its big end sits at the crank pin and its small
   * end at the piston pin, with the correct center-to-center length.
   */
  update(crankAngleRad: number): void {
    const cyl = this.kin.cylinders.find((c) => c.id === this.cylId)!;
    const st = this.kin.computePistonState(cyl, crankAngleRad, 0);

    // The rod's local frame: we build it so that +Y points from the big end
    // (crank pin) toward the small end (piston pin). We position the group at
    // the crank pin and orient it toward the piston pin.
    const bigEnd = st.q.clone(); // crank-pin center
    const smallEnd = st.pistonPin.clone(); // piston-pin center

    // Direction from big end to small end.
    const dir = new THREE.Vector3().subVectors(smallEnd, bigEnd).normalize();

    // Position the group at the big end (crank pin).
    this.group.position.copy(bigEnd);

    // Orient: rotate local +Y to point along dir.
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir,
    );
    this.group.quaternion.copy(q);
  }

  private buildBody(): void {
    const bigEndMat = new THREE.MeshStandardMaterial({
      color: 0x8a8f99,
      metalness: 0.85,
      roughness: 0.35,
    });
    const smallEndMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0ab,
      metalness: 0.8,
      roughness: 0.4,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x70747f,
      metalness: 0.7,
      roughness: 0.5,
    });

    // Big end: a ring/cylinder around the crank pin (crank side).
    const bigEndGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.03, 32);
    bigEndGeo.rotateX(Math.PI / 2); // align along local Y? no — we want it around the pin
    // Actually, orient the big end so its axis is along local Y (the rod direction).
    // Hmm, the big end bearing wraps the crank pin which is perpendicular to the rod.
    // Let's place a torus-like ring at the big end.
    const bigRingGeo = new THREE.TorusGeometry(0.03, 0.012, 12, 32);
    const bigRing = new THREE.Mesh(bigRingGeo, bigEndMat);
    bigRing.position.set(0, 0.015, 0); // near the big end (local +Y = crank side)
    bigRing.rotation.x = Math.PI / 2;
    bigRing.name = "RodBigEnd";
    this.group.add(bigRing);

    // Small end: a ring around the piston pin.
    const smallRingGeo = new THREE.TorusGeometry(0.018, 0.008, 12, 24);
    const smallRing = new THREE.Mesh(smallRingGeo, smallEndMat);
    smallRing.position.set(0, 0.16 - 0.015, 0); // near the small end
    smallRing.rotation.x = Math.PI / 2;
    smallRing.name = "RodSmallEnd";
    this.group.add(smallRing);

    // Rod body: an H/I-section beam connecting the two ends. We model it as a
    // tapered box.
    const bodyGeo = new THREE.BoxGeometry(0.018, 0.13, 0.024);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0.08, 0); // centered between the ends
    body.name = "RodBody";
    this.group.add(body);

    // Bearing shells (decorative rings at both ends).
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      metalness: 0.6,
      roughness: 0.5,
    });
    for (const [y, r] of [[0.015, 0.028], [0.145, 0.016]] as const) {
      const shellGeo = new THREE.CylinderGeometry(r, r, 0.012, 24);
      shellGeo.rotateX(Math.PI / 2);
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(0, y, 0);
      shell.name = "BearingShell";
      this.group.add(shell);
    }
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
  }
}