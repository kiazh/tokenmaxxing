/**
 * Piston.ts
 *
 * Builds a realistic piston: head, skirt, ring grooves, rings, and pin.
 * Each piston reciprocates exactly along its cylinder center axis.
 * Motion is computed by slider-crank kinematics (not sine wave).
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface PistonMaterials {
  pistonBody: THREE.MeshStandardMaterial;
  pistonRings: THREE.MeshStandardMaterial;
  pistonPin: THREE.MeshStandardMaterial;
}

/**
 * Piston — creates a single piston as an Object3D group.
 * The group is positioned/rotated by the engine simulation each frame.
 */
export class Piston {
  public group: THREE.Group;
  private materials: PistonMaterials;

  constructor(materials: PistonMaterials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'Piston';

    this.buildPiston();
  }

  /**
   * Build the full piston structure.
   */
  private buildPiston(): void {
    const pistonRadius = 0.25; // matches cylinder bore
    const pistonHeight = 0.4;

    // Piston head (top) — a domed cap
    const head = this.createPistonHead(pistonRadius, 0.12, this.materials.pistonBody);
    head.position.y = pistonHeight / 2 - 0.06;
    this.group.add(head);

    // Piston skirt (body) — cylindrical section below the head
    const skirt = this.createPistonSkirt(pistonRadius, pistonHeight - 0.12, this.materials.pistonBody);
    skirt.position.y = 0;
    this.group.add(skirt);

    // Ring grooves — three grooves near the top of the skirt
    const groovePositions = [
      pistonHeight / 2 - 0.15,
      pistonHeight / 2 - 0.22,
      pistonHeight / 2 - 0.29,
    ];
    for (const y of groovePositions) {
      const groove = this.createRingGroove(pistonRadius + 0.01, 0.03, this.materials.pistonRings);
      groove.position.y = y;
      this.group.add(groove);
    }

    // Piston rings — three rings sitting in the grooves
    for (const y of groovePositions) {
      const ring = this.createPistonRing(pistonRadius + 0.02, 0.025, this.materials.pistonRings);
      ring.position.y = y;
      this.group.add(ring);
    }

    // Piston pin — a cylinder through the skirt
    const pin = this.createPistonPin(0.06, 0.3, this.materials.pistonPin);
    pin.rotation.z = Math.PI / 2; // horizontal orientation
    pin.position.y = -0.05;
    this.group.add(pin);
  }

  /**
   * Create the piston head (domed top).
   */
  private createPistonHead(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    // Use a lathe geometry for a domed shape
    const points: THREE.Vector2[] = [];
    const segments = 16;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const y = t * height;
      const r = radius * Math.cos(t * Math.PI / 2); // dome curve
      points.push(new THREE.Vector2(r, y));
    }

    const geo = new THREE.LatheGeometry(points, 24);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create the piston skirt (cylindrical body).
   */
  private createPistonSkirt(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 24);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create a ring groove (recessed channel).
   */
  private createRingGroove(radius: number, width: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.TorusGeometry(radius, width / 2, 8, 24);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = Math.PI / 2; // lay flat
    return mesh;
  }

  /**
   * Create a piston ring.
   */
  private createPistonRing(radius: number, width: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.TorusGeometry(radius, width / 2, 8, 24);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  /**
   * Create the piston pin.
   */
  private createPistonPin(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 12);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Position the piston group at a given axial position along its cylinder axis.
   * @param axialPos - distance from crank center along the cylinder axis
   * @param axis - the cylinder axis unit vector
   */
  public placeAt(axialPos: number, axis: THREE.Vector3): void {
    this.group.position.copy(axis).multiplyScalar(axialPos);
  }

  /**
   * Orient the piston to face along its cylinder axis.
   */
  public orientAlong(axis: THREE.Vector3): void {
    // The piston's local +Y should align with the cylinder axis
    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis
    );
    this.group.quaternion.copy(quaternion);
  }

  /**
   * Set highlight state (for cylinder focus mode).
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
   * Set opacity for semi-transparent display.
   */
  public setOpacity(opacity: number): void {
    for (const mat of Object.values(this.materials)) {
      mat.opacity = opacity;
      mat.transparent = opacity < 1;
    }
  }
}