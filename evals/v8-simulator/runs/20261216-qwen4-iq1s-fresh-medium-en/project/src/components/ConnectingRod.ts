/**
 * ConnectingRod.ts
 *
 * Builds a connecting rod: big end, small end, rod body, bearing sections.
 * The rod connects the piston pin and crank pin exactly.
 * When the crankshaft rotates, the rod tilts naturally and maintains constant length.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface RodMaterials {
  rodBody: THREE.MeshStandardMaterial;
  bigEnd: THREE.MeshStandardMaterial;
  smallEnd: THREE.MeshStandardMaterial;
  bearing: THREE.MeshStandardMaterial;
}

/**
 * ConnectingRod — creates a single connecting rod as an Object3D group.
 * The group is positioned and oriented each frame to connect two pin centers.
 */
export class ConnectingRod {
  public group: THREE.Group;
  private materials: RodMaterials;

  constructor(materials: RodMaterials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'ConnectingRod';

    this.buildRod();
  }

  /**
   * Build the full connecting rod structure.
   */
  private buildRod(): void {
    const rodLength = ENGINE_SPEC.ROD_LENGTH;

    // Rod body — a tapered I-beam shape (simplified as a box)
    const body = this.createRodBody(0.12, rodLength - 0.3, this.materials.rodBody);
    body.position.y = rodLength / 2 - 0.15;
    this.group.add(body);

    // Big end — the crank end (wider)
    const bigEnd = this.createBigEnd(0.18, 0.12, this.materials.bigEnd);
    bigEnd.position.y = 0.06;
    this.group.add(bigEnd);

    // Small end — the piston pin end (narrower)
    const smallEnd = this.createSmallEnd(0.1, 0.1, this.materials.smallEnd);
    smallEnd.position.y = rodLength - 0.05;
    this.group.add(smallEnd);

    // Bearing sections — rings at both ends
    const bigBearing = this.createBearingRing(0.16, 0.04, this.materials.bearing);
    bigBearing.position.y = 0.08;
    bigBearing.rotation.x = Math.PI / 2;
    this.group.add(bigBearing);

    const smallBearing = this.createBearingRing(0.09, 0.03, this.materials.bearing);
    smallBearing.position.y = rodLength - 0.08;
    smallBearing.rotation.x = Math.PI / 2;
    this.group.add(smallBearing);
  }

  /**
   * Create the rod body (I-beam cross section, simplified).
   */
  private createRodBody(width: number, length: number, material: THREE.Material): THREE.Mesh {
    // Simplified as a flat box with rounded edges
    const geo = new THREE.BoxGeometry(width, length, width * 0.6);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create the big end (crank side).
   */
  private createBigEnd(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 20);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create the small end (piston pin side).
   */
  private createSmallEnd(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 16);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create a bearing ring.
   */
  private createBearingRing(radius: number, width: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.TorusGeometry(radius, width / 2, 8, 20);
    const mesh = new THREE.Mesh(geo, material);
    return mesh;
  }

  /**
   * Position and orient the rod to connect two pin centers.
   * @param pistonPin - world position of the piston pin (small end)
   * @param crankPin - world position of the crank pin (big end)
   */
  public connect(pistonPin: THREE.Vector3, crankPin: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(crankPin, pistonPin);
    const length = dir.length();

    if (length < 1e-6) return;

    // Position the rod at the midpoint between the two pins
    const midpoint = new THREE.Vector3()
      .addVectors(pistonPin, crankPin)
      .multiplyScalar(0.5);
    this.group.position.copy(midpoint);

    // Orient the rod so its local +Y points from piston pin to crank pin
    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize()
    );
    this.group.quaternion.copy(quaternion);

    // Scale the rod body to match the actual distance
    // (The rod geometry has a fixed length; we adjust position only.)
  }

  /**
   * Set highlight state.
   */
  public setHighlight(highlighted: boolean): void {
    for (const mat of Object.values(this.materials)) {
      if (highlighted) {
        mat.emissive.set(0x331100);
        mat.emissiveIntensity = 0.5;
      } else {
        mat.emissive.set(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  }

  /**
   * Set opacity.
   */
  public setOpacity(opacity: number): void {
    for (const mat of Object.values(this.materials)) {
      mat.opacity = opacity;
      mat.transparent = opacity < 1;
    }
  }
}