import * as THREE from "three";
import { ENGINE_SPECS, computePistonPosition, computeRodTransform, type CylinderKinematics } from "../core/EngineKinematics";

/** Shared rod materials */
export interface RodMaterials {
  body: THREE.Material;
  bearing: THREE.Material;
}

/**
 * Procedural connecting rod.
 * Local frame: +Y points from big end (crank pin) to small end (piston pin).
 * The group is positioned at the rod midpoint and oriented so that +Y
 * aligns with the direction from crank pin to piston pin.
 */
export class ConnectingRod {
  readonly group: THREE.Group;
  private cyl: CylinderKinematics;

  constructor(cyl: CylinderKinematics, mats: RodMaterials) {
    this.cyl = cyl;
    this.group = new THREE.Group();
    this.group.name = `rod-${cyl.index}`;

    const L = ENGINE_SPECS.rodLengthMm;

    // --- Big end (crank pin bearing) ---
    const bigEndGeo = new THREE.TorusGeometry(14, 5, 12, 24);
    const bigEnd = new THREE.Mesh(bigEndGeo, mats.bearing);
    bigEnd.rotation.x = Math.PI / 2; // torus in XZ plane, axis along Y
    bigEnd.position.y = -L / 2 + 8; // near big end
    bigEnd.name = "big-end";
    this.group.add(bigEnd);

    // --- Small end (piston pin bearing) ---
    const smallEndGeo = new THREE.TorusGeometry(9, 4, 12, 24);
    const smallEnd = new THREE.Mesh(smallEndGeo, mats.bearing);
    smallEnd.rotation.x = Math.PI / 2;
    smallEnd.position.y = L / 2 - 8;
    smallEnd.name = "small-end";
    this.group.add(smallEnd);

    // --- Rod body (I-beam style) ---
    const bodyGeo = new THREE.CylinderGeometry(6, 9, L - 20, 16);
    const body = new THREE.Mesh(bodyGeo, mats.body);
    body.position.y = 0;
    body.name = "body";
    this.group.add(body);

    // --- Rod bolts (visual detail) ---
    for (const side of [-1, 1]) {
      const boltGeo = new THREE.CylinderGeometry(2, 2, 10, 8);
      const bolt = new THREE.Mesh(boltGeo, mats.bearing);
      bolt.position.set(side * 10, -L / 2 + 14, 0);
      bolt.name = `bolt-${side}`;
      this.group.add(bolt);
    }

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Update rod transform from engine state */
  update(crankAngleRad: number): void {
    const { pinWorld } = computePistonPosition(
      crankAngleRad,
      this.cyl,
      ENGINE_SPECS.crankRadiusMm,
      ENGINE_SPECS.rodLengthMm
    );

    // Crank pin world position (rotating in XY plane)
    const phi = crankAngleRad + (this.cyl.crankPhaseDeg * Math.PI) / 180;
    const crankPinWorld = new THREE.Vector3(
      ENGINE_SPECS.crankRadiusMm * Math.cos(phi),
      ENGINE_SPECS.crankRadiusMm * Math.sin(phi),
      this.cyl.rodZOffset
    );

    const { position, quaternion } = computeRodTransform(crankPinWorld, pinWorld);
    this.group.position.copy(position);
    this.group.quaternion.copy(quaternion);
  }

  getCylinder(): CylinderKinematics {
    return this.cyl;
  }
}