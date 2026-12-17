/**
 * Camshaft.ts
 *
 * Builds camshafts for each bank (2 total).
 * Camshaft rotation speed = exactly 1/2 of crankshaft speed.
 * Includes cam lobes for intake and exhaust valves.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface CamshaftMaterials {
  camShaft: THREE.MeshStandardMaterial;
  camLobe: THREE.MeshStandardMaterial;
}

/**
 * Camshaft — creates one camshaft per bank.
 * The group rotates about Z at half crank speed.
 */
export class Camshaft {
  public group: THREE.Group;
  private materials: CamshaftMaterials;
  private bank: 'L' | 'R';

  constructor(materials: CamshaftMaterials, bank: 'L' | 'R') {
    this.materials = materials;
    this.bank = bank;
    this.group = new THREE.Group();
    this.group.name = `Camshaft${bank}`;

    this.buildCamshaft();
  }

  /**
   * Build the camshaft structure.
   */
  private buildCamshaft(): void {
    const shaftLength = 1.6;

    // Main camshaft — a cylinder along Z
    const shaft = this.createShaft(0.08, shaftLength, this.materials.camShaft);
    shaft.rotation.x = Math.PI / 2;
    this.group.add(shaft);

    // Cam lobes — positioned for intake and exhaust valve timing
    // In a V8, each bank has 4 cylinders. We place lobes at appropriate positions.
    const lobePositions: { z: number; type: 'intake' | 'exhaust' }[] = [
      { z: -0.5, type: 'intake' },
      { z: -0.25, type: 'exhaust' },
      { z: 0.0, type: 'intake' },
      { z: 0.25, type: 'exhaust' },
      { z: 0.5, type: 'intake' },
    ];

    for (const lobe of lobePositions) {
      const camLobe = this.createCamLobe(0.12, 0.08, lobe.type, this.materials.camLobe);
      camLobe.position.z = lobe.z;
      this.group.add(camLobe);
    }
  }

  /**
   * Create the camshaft cylinder.
   */
  private createShaft(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 16);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create a cam lobe (egg-shaped profile).
   */
  private createCamLobe(radius: number, width: number, type: 'intake' | 'exhaust', material: THREE.Material): THREE.Mesh {
    // Use a lathe geometry to create an egg-shaped lobe profile
    const points: THREE.Vector2[] = [];
    const segments = 24;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 2;
      // Egg shape: base circle + lobe extension
      const r = radius * (1 + 0.3 * Math.max(0, Math.sin(angle - Math.PI / 2)));
      points.push(new THREE.Vector2(r, t * width - width / 2));
    }

    const geo = new THREE.LatheGeometry(points, 20);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Rotate the camshaft by a given angle.
   * @param camAngleRad - rotation angle in radians (half crank speed)
   */
  public rotate(camAngleRad: number): void {
    this.group.rotation.z = camAngleRad;
  }

  /**
   * Get which bank this camshaft belongs to.
   */
  public getBank(): 'L' | 'R' {
    return this.bank;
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