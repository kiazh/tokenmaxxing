/**
 * CombustionEffect.ts
 *
 * Visualizes gas flow inside each cylinder according to its stroke:
 *   - Intake: blue translucent particles flow into the cylinder
 *   - Compression: visual effect of fuel-air mixture being compressed
 *   - Power: red and orange combustion effect
 *   - Exhaust: gray or orange particles discharged through exhaust port
 *
 * Ignition occurs at each cylinder's compression TDC in the 720-degree cycle.
 * Effects are tuned so they do not obscure the screen excessively.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export interface CombustionMaterials {
  particleMaterial: THREE.MeshStandardMaterial;
  glowMaterial: THREE.MeshBasicMaterial;
}

/**
 * CombustionEffect — manages particle systems for each cylinder's stroke visualization.
 */
export class CombustionEffect {
  public group: THREE.Group;
  private materials: CombustionMaterials;
  private particleSystems: Map<number, THREE.Points>;
  private glowMeshes: Map<number, THREE.Mesh>;

  constructor(materials: CombustionMaterials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffects';

    this.particleSystems = new Map();
    this.glowMeshes = new Map();

    this.buildParticleSystems();
  }

  /**
   * Build particle systems for all 8 cylinders.
   */
  private buildParticleSystems(): void {
    const layout = this.getLayout();

    for (const cyl of layout) {
      // Particle system for gas flow visualization
      const particles = this.createParticleSystem(200, cyl.axis);
      particles.position.copy(cyl.axis).multiplyScalar(0.3);
      this.group.add(particles);
      this.particleSystems.set(cyl.id, particles);

      // Glow mesh for combustion flash
      const glow = this.createGlowMesh(0.15, cyl.axis);
      glow.position.copy(cyl.axis).multiplyScalar(0.25);
      this.group.add(glow);
      this.glowMeshes.set(cyl.id, glow);
    }
  }

  /**
   * Create a particle system for gas flow.
   */
  private createParticleSystem(count: number, axis: THREE.Vector3): THREE.Points {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      // Random position within the cylinder bore area
      const spread = 0.15;
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;

      // Velocity along the cylinder axis
      velocities[i * 3] = axis.x * (0.5 + Math.random());
      velocities[i * 3 + 1] = axis.y * (0.5 + Math.random());
      velocities[i * 3 + 2] = axis.z * (0.5 + Math.random());
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.04,
      transparent: true,
      opacity: 0.6,
      color: 0x4a90e2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }

  /**
   * Create a glow mesh for combustion flash.
   */
  private createGlowMesh(radius: number, axis: THREE.Vector3): THREE.Mesh {
    const geo = new THREE.SphereGeometry(radius, 16, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff4422,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    return mesh;
  }

  /**
   * Get the cylinder layout (placeholder — will be injected).
   */
  private getLayout(): { id: number; axis: THREE.Vector3 }[] {
    // Simplified layout for particle positioning
    const layout: { id: number; axis: THREE.Vector3 }[] = [];
    for (let cyl = 1; cyl <= 8; cyl++) {
      const isLeft = cyl % 2 === 1;
      const tiltSign = isLeft ? 1 : -1;
      const axis = new THREE.Vector3(
        Math.sin(ENGINE_SPEC.BANK_ANGLE) * tiltSign,
        Math.cos(ENGINE_SPEC.BANK_ANGLE),
        0
      ).normalize();
      layout.push({ id: cyl, axis });
    }
    return layout;
  }

  /**
   * Update the combustion effects based on stroke state.
   * @param strokeStates - map of cylinder ID to current stroke
   * @param dtSeconds - time delta for particle animation
   */
  public update(
    strokeStates: Map<number, string>,
    dtSeconds: number
  ): void {
    for (const [cylId, particles] of this.particleSystems) {
      const stroke = strokeStates.get(cylId);
      if (!stroke) continue;

      const mat = (particles.material as THREE.PointsMaterial);

      // Set particle color and opacity based on stroke
      switch (stroke) {
        case 'intake':
          mat.color.set(0x4a90e2); // blue
          mat.opacity = 0.6;
          break;
        case 'compression':
          mat.color.set(0xf5c542); // yellow
          mat.opacity = 0.4;
          break;
        case 'power':
          mat.color.set(0xff4422); // red-orange
          mat.opacity = 0.8;
          break;
        case 'exhaust':
          mat.color.set(0x8a8a8a); // gray
          mat.opacity = 0.5;
          break;
      }

      // Animate particles: move them along the cylinder axis
      const positions = (particles.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute;
      const posArray = positions.array as Float32Array;

      for (let i = 0; i < posArray.length / 3; i++) {
        // Simple drift animation
        posArray[i * 3] += Math.sin(Date.now() * 0.001 + i) * 0.001;
        posArray[i * 3 + 1] += Math.cos(Date.now() * 0.001 + i) * 0.001;
      }

      positions.needsUpdate = true;
    }

    // Update glow meshes for ignition flash
    for (const [cylId, glow] of this.glowMeshes) {
      const stroke = strokeStates.get(cylId);
      const mat = (glow.material as THREE.MeshBasicMaterial);

      if (stroke === 'power') {
        // Combustion flash
        mat.opacity = 0.3 + Math.sin(Date.now() * 0.01) * 0.1;
        mat.color.set(0xff6622);
      } else {
        mat.opacity = 0;
      }
    }
  }

  /**
   * Set visibility of all combustion effects.
   */
  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * Set opacity for particle systems.
   */
  public setOpacity(opacity: number): void {
    for (const particles of this.particleSystems.values()) {
      const mat = particles.material as THREE.PointsMaterial;
      mat.opacity = opacity;
    }
  }
}