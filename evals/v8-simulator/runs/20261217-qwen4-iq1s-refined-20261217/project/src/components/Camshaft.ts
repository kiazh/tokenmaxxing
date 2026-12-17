import * as THREE from "three";
import { EngineKinematics, DEG2RAD } from "../core/EngineKinematics";

/**
 * Camshaft — one camshaft per bank (2 total), built procedurally.
 *
 * Structure:
 *   - Camshaft shaft (cylinder along Z).
 *   - Cam lobes for intake and exhaust valves (eccentric profiles).
 *   - The camshaft rotates at exactly 1/2 the crankshaft speed.
 *
 * Because a four-stroke cycle is 720° of crank rotation, each camshaft makes
 * one full revolution per 720°, so each valve opens/closes once per cycle.
 */

export class Camshaft {
  readonly group: THREE.Group;
  private kin: EngineKinematics;
  private bank: 0 | 1;

  constructor(kin: EngineKinematics, bank: 0 | 1) {
    this.kin = kin;
    this.bank = bank;
    this.group = new THREE.Group();
    this.group.name = `Camshaft_Bank_${bank}`;

    this.buildShaft();
    this.buildLobes();
  }

  /**
   * Update the camshaft rotation. Speed is exactly 1/2 the crankshaft speed.
   * @param crankAngleRad current crankshaft rotation
   */
  update(crankAngleRad: number): void {
    // Camshaft angle = crank angle / 2 (half-speed).
    this.group.rotation.z = crankAngleRad / 2;
  }

  private buildShaft(): void {
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0x8a8f99,
      metalness: 0.9,
      roughness: 0.35,
    });
    // Camshaft spans the length of its bank.
    const shaftLen = 0.42;
    const shaftGeo = new THREE.CylinderGeometry(0.014, 0.014, shaftLen, 24);
    shaftGeo.rotateX(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.name = "CamShaft";
    this.group.add(shaft);

    // Bearing journals (decorative collars).
    const journalMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0ab,
      metalness: 0.85,
      roughness: 0.3,
    });
    for (const z of [-0.16, -0.08, 0, 0.08, 0.16]) {
      const collarGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.015, 24);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, journalMat);
      collar.position.set(0, 0, z);
      collar.name = "CamJournal";
      this.group.add(collar);
    }
  }

  private buildLobes(): void {
    const lobeMat = new THREE.MeshStandardMaterial({
      color: 0x6b6e78,
      metalness: 0.9,
      roughness: 0.25,
    });

    // For each bank, place intake and exhaust lobes for the 4 cylinders in
    // that bank. The lobe angle is keyed to the valve event so that the lobe
    // peak corresponds to the valve opening.
    const cylIds = this.bank === 0 ? [1, 3, 5, 7] : [2, 4, 6, 8];

    for (const id of cylIds) {
      const cyl = this.kin.cylinders.find((c) => c.id === id)!;
      // Intake lobe: peaks during the intake stroke.
      // Exhaust lobe: peaks during the exhaust stroke.
      // We place them at angles derived from the cylinder's phase so the
      // camshaft rotation lines up with the valve events.
      const phaseRad = cyl.crankPhaseDeg * DEG2RAD;

      // Intake lobe (offset to one side).
      this.addLobe(0.12, phaseRad + Math.PI / 4, lobeMat, "Intake");
      // Exhaust lobe (offset to the other side).
      this.addLobe(-0.12, phaseRad - Math.PI / 4, lobeMat, "Exhaust");
    }
  }

  private addLobe(
    z: number,
    angle: number,
    mat: THREE.Material,
    kind: string,
  ): void {
    // Cam lobe: an eccentric cylinder with a "nose" (peak). We model it as a
    // cylinder plus a small protrusion.
    const baseGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.02, 24);
    baseGeo.rotateX(Math.PI / 2);
    const base = new THREE.Mesh(baseGeo, mat);
    base.position.set(0, 0, z);
    base.rotation.z = angle;
    base.name = `CamLobe_${kind}`;
    this.group.add(base);

    // Nose: a small protrusion indicating the peak direction.
    const noseGeo = new THREE.CylinderGeometry(0.008, 0.014, 0.012, 16);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, mat);
    nose.position.set(
      Math.cos(angle) * 0.02,
      Math.sin(angle) * 0.02,
      z,
    );
    nose.rotation.z = angle;
    nose.name = `CamLobeNose_${kind}`;
    this.group.add(nose);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
  }
}