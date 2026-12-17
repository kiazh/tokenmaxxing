/**
 * ValveAssembly.ts
 *
 * Builds valve assemblies: intake valves, exhaust valves, valve springs,
 * and valve lifters/followers. 16 valves total (1 intake + 1 exhaust per cylinder).
 *
 * Valves open/close according to the engine's four-stroke cycle,
 * linked to intake, compression, power, and exhaust strokes.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface ValveMaterials {
  valveStem: THREE.MeshStandardMaterial;
  valveHead: THREE.MeshStandardMaterial;
  spring: THREE.MeshStandardMaterial;
  lifter: THREE.MeshStandardMaterial;
}

/**
 * ValveAssembly — creates a single valve assembly (intake or exhaust).
 * The valve lift is computed from the cam angle and stroke state.
 */
export class ValveAssembly {
  public group: THREE.Group;
  private materials: ValveMaterials;
  private valveType: 'intake' | 'exhaust';

  // Maximum valve lift in scene units
  private maxLift = 0.12;

  constructor(materials: ValveMaterials, valveType: 'intake' | 'exhaust') {
    this.materials = materials;
    this.valveType = valveType;
    this.group = new THREE.Group();
    this.group.name = `Valve${valveType}`;

    this.buildValve();
  }

  /**
   * Build the full valve assembly.
   */
  private buildValve(): void {
    const stemLength = 0.5;

    // Valve stem — a long thin cylinder
    const stem = this.createValveStem(0.02, stemLength, this.materials.valveStem);
    stem.position.y = stemLength / 2;
    this.group.add(stem);

    // Valve head — a disc at the bottom of the stem
    const head = this.createValveHead(0.1, 0.04, this.materials.valveHead);
    head.position.y = -0.02;
    this.group.add(head);

    // Valve spring — coils around the stem
    const spring = this.createValveSpring(0.06, 0.3, this.materials.spring);
    spring.position.y = 0.15;
    this.group.add(spring);

    // Valve lifter/follower — a disc that rides on the cam lobe
    const lifter = this.createValveLifter(0.08, 0.06, this.materials.lifter);
    lifter.position.y = 0.35;
    this.group.add(lifter);
  }

  /**
   * Create the valve stem.
   */
  private createValveStem(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 12);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create the valve head (mushroom-shaped disc).
   */
  private createValveHead(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius * 0.7, height, 20);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Create the valve spring (simplified as a helix).
   */
  private createValveSpring(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    // Simplified: use a torus knot or stacked tori
    const group = new THREE.Group();
    const coils = 6;
    for (let i = 0; i < coils; i++) {
      const torusGeo = new THREE.TorusGeometry(radius, 0.012, 6, 16);
      const torus = new THREE.Mesh(torusGeo, material);
      torus.position.y = (i / (coils - 1)) * length;
      torus.rotation.x = Math.PI / 2;
      group.add(torus);
    }
    return group as unknown as THREE.Mesh;
  }

  /**
   * Create the valve lifter/follower.
   */
  private createValveLifter(radius: number, height: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 16);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /**
   * Set the valve lift based on cam angle and stroke.
   * @param liftAmount - current lift in scene units (0..maxLift)
   */
  public setLift(liftAmount: number): void {
    // Move the valve stem up by the lift amount
    this.group.position.y = liftAmount;
  }

  /**
   * Compute valve lift from cam angle.
   * @param camAngleRad - camshaft rotation angle
   * @param stroke - current stroke of the cylinder
   * @param maxLift - maximum lift value
   */
  public computeLift(camAngleRad: number, stroke: string, maxLift: number = this.maxLift): number {
    // Valve timing based on stroke:
    //   Intake stroke: intake valve opens (lift > 0)
    //   Exhaust stroke: exhaust valve opens (lift > 0)
    //   Compression/Power: both valves closed (lift = 0)

    if (stroke === 'intake' && this.valveType === 'intake') {
      // Intake valve is open during the intake stroke
      return maxLift * Math.sin(camAngleRad);
    } else if (stroke === 'exhaust' && this.valveType === 'exhaust') {
      // Exhaust valve is open during the exhaust stroke
      return maxLift * Math.sin(camAngleRad + Math.PI);
    }

    // Otherwise, valve is closed
    return 0;
  }

  /**
   * Get the valve type.
   */
  public getValveType(): 'intake' | 'exhaust' {
    return this.valveType;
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