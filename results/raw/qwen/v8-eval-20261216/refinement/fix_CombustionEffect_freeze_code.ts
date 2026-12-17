/**
 * effects/CombustionEffect.ts
 *
 * SPEC §6: Four-stroke cycle visualization — combustion visual effects.
 * - Intake: blue semi-transparent particles inflow
 * - Compression: fuel-air mixture compression visual effect
 * - Power: red/orange combustion effect (adjusted so it doesn't overly obscure the view)
 * - Exhaust: gray/orange particle outflow
 * - Ignition: occurs at each cylinder's compression TDC within the 720° cycle
 */

import * as THREE from 'three';
import { getCylinderAxis, ENGINE_GEOMETRY, CYLINDER_FIRING_CYCLE_ANGLE } from '../core/EngineKinematics';

export interface CombustionEffectOptions {
  visible: boolean;
  /** Combustion intensity (0–1) — SPEC: "adjusted so it doesn't overly obscure the view" */
  intensity: number;
}

interface CylinderEffectData {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
  glowMesh: THREE.Mesh;
  glowMaterial: THREE.MeshBasicMaterial;
  basePositions: Float32Array;
  phaseOffsets: Float32Array;
  particleCount: number;
}

const PARTICLE_COUNT = 32;
const STROKE_COLORS: Record<number, THREE.Color> = {
  0: new THREE.Color('#3b82f6'), // intake
  1: new THREE.Color('#a78bfa'), // compression
  2: new THREE.Color('#ff6b2c'), // power
  3: new THREE.Color('#9ca3af'), // exhaust
};

export class CombustionEffect {
  readonly group: THREE.Group;

  private cylinderEffects: CylinderEffectData[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffects';

    for (let cyl = 0; cyl < 8; cyl++) {
      const axis = getCylinderAxis(cyl + 1);
      const chamberCenter = new THREE.Vector3(
        axis.x * 210,
        axis.y * 210,
        axis.z * 210
      );

      // Per-cylinder particle system — guarantees correct per-cylinder mapping
      const positions = new Float32Array(PARTICLE_COUNT * 3);
      const phaseOffsets = new Float32Array(PARTICLE_COUNT * 3);
      const basePositions = new Float32Array(PARTICLE_COUNT * 3);

      for (let p = 0; p < PARTICLE_COUNT; p++) {
        // Small radial offset within bore radius around chamber center
        const r = Math.random() * ENGINE_GEOMETRY.bore / 2 * 0.7;
        const angle = Math.random() * Math.PI * 2;
        const x = chamberCenter.x + axis.x * r * Math.cos(angle);
        const y = chamberCenter.y + axis.y * r * Math.sin(angle);
        const z = chamberCenter.z + axis.z * r * Math.cos(angle) + (Math.random() - 0.5) * 15;

        basePositions[p * 3] = x;
        basePositions[p * 3 + 1] = y;
        basePositions[p * 3 + 2] = z;

        positions[p * 3] = x;
        positions[p * 3 + 1] = y;
        positions[p * 3 + 2] = z;

        // Random phase offsets for sinusoidal animation
        phaseOffsets[p * 3] = Math.random() * Math.PI * 2;
        phaseOffsets[p * 3 + 1] = Math.random() * Math.PI * 2;
        phaseOffsets[p * 3 + 2] = Math.random() * Math.PI * 2;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.PointsMaterial({
        color: 0xff6b2c,
        size: 4,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const points = new THREE.Points(geometry, material);
      points.name = `CombustionParticles${cyl}`;
      this.group.add(points);

      // Glow mesh for each cylinder — positioned at chamber region
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(ENGINE_GEOMETRY.bore / 2 * 0.9, 16, 16),
        new THREE.MeshBasicMaterial({
          color: 0xff4400,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.name = `Glow${cyl}`;
      glow.position.copy(chamberCenter);
      this.group.add(glow);

      this.cylinderEffects.push({
        points,
        geometry,
        material,
        glowMesh: glow,
        glowMaterial: (glow.material as THREE.MeshBasicMaterial),
        basePositions,
        phaseOffsets,
        particleCount: PARTICLE_COUNT,
      });
    }
  }

  /**
   * Combustion effect update — each cylinder's power stroke (strokePhase=2) at TDC.
   * @param states Per-cylinder state (FourStrokeCycle)
   * @param crankAngleDeg Crank angle
   * @param opts Display options
   */
  update(
    states: Array<{ id: number; strokePhase: number }>,
    crankAngleDeg: number,
    opts: CombustionEffectOptions
  ): void {
    this.group.visible = opts.visible;

    if (!opts.visible) return;

    const time = (crankAngleDeg / 360) * Math.PI * 2;

    for (const state of states) {
      const cylIdx = state.id - 1;
      if (cylIdx < 0 || cylIdx >= this.cylinderEffects.length) continue;

      const effect = this.cylinderEffects[cylIdx];
      const strokePhase = state.strokePhase;

      // Update particle color based on stroke phase
      const color = STROKE_COLORS[strokePhase] ?? STROKE_COLORS[3];
      effect.material.color.copy(color);

      // Update glow opacity — only for power stroke (strokePhase=2) with intensity decay
      if (strokePhase === 2) {
        // Calculate relative phase within the power stroke using per-cylinder firing angle
        const firing = CYLINDER_FIRING_CYCLE_ANGLE[cylIdx] ?? 0;
        const relPhase = ((crankAngleDeg - firing) % 720 + 720) % 720;
        const intensity = Math.max(0, 1 - relPhase / 180); // TDC→BDC decay

        effect.glowMaterial.opacity = intensity * opts.intensity * 0.3;
        effect.material.opacity = intensity * opts.intensity * 0.5;
      } else {
        effect.glowMaterial.opacity = 0;
        effect.material.opacity = strokePhase === 0 ? 0.3 : strokePhase === 1 ? 0.2 : 0.15;
      }

      // Animate particles — sinusoidal offset based on time and phase offsets
      const posAttr = effect.geometry.getAttribute('position') as THREE.BufferAttribute;
      const basePos = effect.basePositions;
      const phaseOffs = effect.phaseOffsets;

      for (let p = 0; p < PARTICLE_COUNT; p++) {
        const idx = p * 3;
        const bx = basePos[idx];
        const by = basePos[idx + 1];
        const bz = basePos[idx + 2];

        const px = phaseOffs[idx];
        const py = phaseOffs[idx + 1];
        const pz = phaseOffs[idx + 2];

        // Sinusoidal animation — bounded within cylinder volume
        const freq = strokePhase === 2 ? 8 : strokePhase === 0 ? 4 : 3;
        const amplitude = strokePhase === 2 ? 12 : 6;

        const dx = Math.sin(time * freq + px) * amplitude;
        const dy = Math.cos(time * freq + py) * amplitude;
        const dz = Math.sin(time * freq + pz) * amplitude;

        posAttr.setXYZ(p, bx + dx, by + dy, bz + dz);
      }

      posAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const effect of this.cylinderEffects) {
      effect.geometry.dispose();
      effect.material.dispose();
      effect.glowMaterial.dispose();
    }
  }
}