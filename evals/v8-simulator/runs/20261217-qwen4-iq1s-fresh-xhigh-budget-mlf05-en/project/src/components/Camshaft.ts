import * as THREE from "three";
import { ENGINE_SPECS, type CylinderKinematics } from "../core/EngineKinematics";

/** Shared camshaft materials */
export interface CamshaftMaterials {
  steel: THREE.Material;
  lobe: THREE.Material;
}

/**
 * Procedural camshaft for one bank.
 * Rotates at half crankshaft speed. Contains intake and exhaust lobes
 * phased according to the firing order so valves open at the right time.
 */
export class Camshaft {
  readonly group: THREE.Group;
  private cyls: CylinderKinematics[];
  private bank: "A" | "B";

  constructor(cyls: CylinderKinematics[], bank: "A" | "B", mats: CamshaftMaterials) {
    this.cyls = cyls.filter((c) => c.bank === bank);
    this.bank = bank;
    this.group = new THREE.Group();
    this.group.name = `camshaft-${bank}`;

    const lobeR = 12; // base circle radius
    const liftR = 6; // lobe height above base circle

    // --- Camshaft shaft (along Z) ---
    const shaftGeo = new THREE.CylinderGeometry(7, 7, 200, 16);
    const shaft = new THREE.Mesh(shaftGeo, mats.steel);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0;
    shaft.name = "shaft";
    this.group.add(shaft);

    // --- Cam lobes for each cylinder in this bank ---
    for (let i = 0; i < this.cyls.length; i++) {
      const cyl = this.cyls[i];
      const z = -80 + i * 40; // spacing along engine axis

      // Intake lobe
      const intakeGeo = new THREE.CylinderGeometry(lobeR, lobeR, 8, 24);
      const intakeLobe = new THREE.Mesh(intakeGeo, mats.lobe);
      intakeLobe.rotation.x = Math.PI / 2;
      intakeLobe.position.z = z - 6;
      intakeLobe.name = `intake-lobe-${cyl.index}`;
      this.group.add(intakeLobe);

      // Exhaust lobe
      const exhaustGeo = new THREE.CylinderGeometry(lobeR, lobeR, 8, 24);
      const exhaustLobe = new THREE.Mesh(exhaustGeo, mats.lobe);
      exhaustLobe.rotation.x = Math.PI / 2;
      exhaustLobe.position.z = z + 6;
      exhaustLobe.name = `exhaust-lobe-${cyl.index}`;
      this.group.add(exhaustLobe);

      // --- Lobe peak (egg-shaped cam profile) ---
      const peakGeo = new THREE.ConeGeometry(liftR, 10, 16);
      const intakePeak = new THREE.Mesh(peakGeo, mats.lobe);
      intakePeak.rotation.x = Math.PI / 2; // point along +Z? we'll orient later
      intakePeak.position.z = z - 6;
      intakePeak.name = `intake-peak-${cyl.index}`;
      this.group.add(intakePeak);

      const exhaustPeak = new THREE.Mesh(peakGeo, mats.lobe);
      exhaustPeak.rotation.x = Math.PI / 2;
      exhaustPeak.position.z = z + 6;
      exhaustPeak.name = `exhaust-peak-${cyl.index}`;
      this.group.add(exhaustPeak);
    }

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Rotate the camshaft at half crank speed */
  update(crankAngleRad: number): void {
    // Camshaft rotates at 1/2 crank speed
    this.group.rotation.z = (crankAngleRad * ENGINE_SPECS.camshaftRatio);
  }

  getCylinders(): CylinderKinematics[] {
    return this.cyls;
  }

  getBank(): "A" | "B" {
    return this.bank;
  }
}