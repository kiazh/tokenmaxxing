import * as THREE from "three";
import { ENGINE_SPECS, computePistonPosition, type CylinderKinematics } from "../core/EngineKinematics";

/** Shared piston materials (created once, reused across all pistons) */
export interface PistonMaterials {
  head: THREE.Material;
  skirt: THREE.Material;
  rings: THREE.Material;
  pin: THREE.Material;
}

/**
 * Procedural piston model.
 * Local frame: +Y points from piston pin toward the crown (TDC direction).
 * The group is positioned at the piston pin world position and oriented
 * so that +Y aligns with the cylinder axis.
 */
export class Piston {
  readonly group: THREE.Group;
  private cyl: CylinderKinematics;

  constructor(cyl: CylinderKinematics, mats: PistonMaterials) {
    this.cyl = cyl;
    this.group = new THREE.Group();
    this.group.name = `piston-${cyl.index}`;

    const r = ENGINE_SPECS.crankRadiusMm; // bore radius approximation
    const boreR = 34; // cylinder bore radius (mm)

    // --- Piston head (crown) ---
    const headGeo = new THREE.CylinderGeometry(boreR, boreR, 18, 24);
    const head = new THREE.Mesh(headGeo, mats.head);
    head.position.y = 30; // crown above pin
    head.name = "head";
    this.group.add(head);

    // --- Piston skirt ---
    const skirtGeo = new THREE.CylinderGeometry(boreR - 1, boreR - 1, 40, 24);
    const skirt = new THREE.Mesh(skirtGeo, mats.skirt);
    skirt.position.y = -8; // below pin
    skirt.name = "skirt";
    this.group.add(skirt);

    // --- Ring grooves (visual) ---
    for (let i = 0; i < 3; i++) {
      const grooveGeo = new THREE.TorusGeometry(boreR, 1.2, 8, 24);
      const groove = new THREE.Mesh(grooveGeo, mats.rings);
      groove.rotation.x = Math.PI / 2;
      groove.position.y = 22 + i * 6;
      groove.name = `groove-${i}`;
      this.group.add(groove);
    }

    // --- Piston rings ---
    for (let i = 0; i < 3; i++) {
      const ringGeo = new THREE.TorusGeometry(boreR + 0.5, 1.6, 8, 24);
      const ring = new THREE.Mesh(ringGeo, mats.rings);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 24 + i * 6;
      ring.name = `ring-${i}`;
      this.group.add(ring);
    }

    // --- Piston pin ---
    const pinGeo = new THREE.CylinderGeometry(4, 4, boreR * 1.6, 12);
    const pin = new THREE.Mesh(pinGeo, mats.pin);
    pin.rotation.z = Math.PI / 2; // pin axis along local X (parallel to crank axis)
    pin.position.y = 0;
    pin.name = "pin";
    this.group.add(pin);

    // --- Piston pin bosses ---
    for (const side of [-1, 1]) {
      const bossGeo = new THREE.CylinderGeometry(6, 6, 8, 12);
      const boss = new THREE.Mesh(bossGeo, mats.skirt);
      boss.rotation.z = Math.PI / 2;
      boss.position.set(side * (boreR * 0.7), 0, 0);
      boss.name = `boss-${side}`;
      this.group.add(boss);
    }

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Update piston transform from engine state */
  update(crankAngleRad: number, rpm: number): void {
    const { s, pinWorld } = computePistonPosition(
      crankAngleRad,
      this.cyl,
      ENGINE_SPECS.crankRadiusMm,
      ENGINE_SPECS.rodLengthMm
    );

    // Position group at piston pin world location
    this.group.position.copy(pinWorld);

    // Orient +Y along cylinder axis (pin toward crown)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.cyl.axis);
    this.group.quaternion.copy(q);
  }

  getCylinder(): CylinderKinematics {
    return this.cyl;
  }
}