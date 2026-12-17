/**
 * Crankshaft.ts
 *
 * Builds a real V8 cross-plane crankshaft:
 *   - Main journals
 *   - Crank pins (4, at 90° phases)
 *   - Crank webs
 *   - Counterweights
 *   - Flywheel
 *
 * The crankshaft rotates about the engine's longitudinal axis (Z).
 * Corresponding cylinders in both banks share a crank pin.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface CrankshaftMaterials {
  crankBody: THREE.MeshStandardMaterial;
  counterweight: THREE.MeshStandardMaterial;
  flywheel: THREE.MeshStandardMaterial;
}

/**
 * Crankshaft — creates the full crankshaft as an Object3D group.
 * The group rotates about Z each frame based on crankAngle.
 */
export class Crankshaft {
  public group: THREE.Group;
  private materials: CrankshaftMaterials;

  constructor(materials: CrankshaftMaterials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    this.buildCrankshaft();
  }

  /**
   * Build the full crankshaft structure.
   */
  private buildCrankshaft(): void {
    const crankRadius = ENGINE_SPEC.CRANK_RADIUS;
    const shaftLength = 1.8;

    // Main shaft — a cylinder along Z
    const mainShaft = this.createMainShaft(0.12, shaftLength, this.materials.crankBody);
    mainShaft.rotation.x = Math.PI / 2; // align with Z axis
    this.group.add(mainShaft);

    // Crank pins — 4 pins at 90° phases (cross-plane)
    const pinPositions = [
      { z: -0.6, phase: 0 },
      { z: -0.3, phase: 90 },
      { z: 0.0, phase: 180 },
      { z: 0.3, phase: 270 },
    ];

    for (const pin of pinPositions) {
      const crankPin = this.createCrankPin(0.1, 0.25, pin.phase, this.materials.crankBody);
      crankPin.position.z = pin.z;
      this.group.add(crankPin);

      // Crank webs — connecting the pin to the main shaft
      const web = this.createCrankWeb(0.2, 0.06, pin.phase, this.materials.crankBody);
      web.position.z = pin.z;
      this.group.add(web);

      // Counterweight — opposite the crank pin
      const cw = this.createCounterweight(0.25, 0.1, pin.phase + 180, this.materials.counterweight);
      cw.position.z = pin.z;
      this.group.add(cw);
    }

    // Flywheel — at the rear of the crankshaft
    const flywheel = this.createFlywheel(0.4, 0.15, this.materials.flywheel);
    flywheel.position.z = 0.9;
    this.group.add(flywheel);
  }

  /**
   * Create the main shaft cylinder.
   */
  private createMainShaft(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 20);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create a crank pin at a given phase angle.
   */
  private createCrankPin(radius: number, length: number, phaseDeg: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 16);
    const mesh = new THREE.Mesh(geo, material);

    // Position the pin at the crank radius distance from the shaft center
    const phaseRad = (phaseDeg * Math.PI) / 180;
    mesh.position.x = ENGINE_SPEC.CRANK_RADIUS * Math.cos(phaseRad);
    mesh.position.y = ENGINE_SPEC.CRANK_RADIUS * Math.sin(phaseRad);

    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create a crank web connecting the pin to the shaft.
   */
  private createCrankWeb(width: number, thickness: number, phaseDeg: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.BoxGeometry(width, thickness, 0.15);
    const mesh = new THREE.Mesh(geo, material);

    const phaseRad = (phaseDeg * Math.PI) / 180;
    mesh.position.x = ENGINE_SPEC.CRANK_RADIUS * Math.cos(phaseRad) * 0.5;
    mesh.position.y = ENGINE_SPEC.CRANK_RADIUS * Math.sin(phaseRad) * 0.5;

    // Orient the web to point from shaft center to crank pin
    const angle = Math.atan2(mesh.position.y, mesh.position.x);
    mesh.rotation.z = angle;

    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create a counterweight opposite the crank pin.
   */
  private createCounterweight(radius: number, thickness: number, phaseDeg: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, thickness, 20);
    const mesh = new THREE.Mesh(geo, material);

    const phaseRad = (phaseDeg * Math.PI) / 180;
    mesh.position.x = ENGINE_SPEC.CRANK_RADIUS * Math.cos(phaseRad);
    mesh.position.y = ENGINE_SPEC.CRANK_RADIUS * Math.sin(phaseRad);

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create the flywheel.
   */
  private createFlywheel(radius: number, width: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, width, 32);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = Math.PI / 2; // align with Z axis
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Rotate the crankshaft by a given angle.
   * @param crankAngleRad - rotation angle in radians
   */
  public rotate(crankAngleRad: number): void {
    this.group.rotation.z = crankAngleRad;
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