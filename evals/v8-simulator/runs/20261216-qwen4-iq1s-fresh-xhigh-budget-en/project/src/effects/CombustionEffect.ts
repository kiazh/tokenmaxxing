/**
 * CombustionEffect.ts
 * ------------------------------------------------------------------
 * Visualizes the gas flow inside each cylinder according to its stroke:
 *   - Intake:      blue translucent particles flowing into the cylinder
 *   - Compression: fuel-air mixture compressed (denser, yellowish)
 *   - Power:       red/orange combustion effect
 *   - Exhaust:     gray/orange particles discharged through the port
 *
 * Ignition occurs at each cylinder's compression TDC. The effects are
 * tuned so they do not obscure the screen excessively (low particle
 * counts, additive blending, small radii).
 */

import * as THREE from 'three';
import { StrokeState } from '../core/EngineKinematics';

export interface CombustionEffectParts {
  group: THREE.Group;
  /** Update one cylinder's effect for the current stroke state. */
  updateCylinder(cylId: number, stroke: StrokeState, cycleAngle: number): void;
  /** Set whether combustion effects are visible. */
  setVisible(visible: boolean): void;
}

const PARTICLES_PER_CYLINDER = 24;

/** Stroke colors for the gas particles. */
const COLORS: Record<StrokeState, THREE.Color> = {
  intake: new THREE.Color(0x3080ff), // blue
  compression: new THREE.Color(0xffcc00), // yellow
  power: new THREE.Color(0xff4010), // red-orange
  exhaust: new THREE.Color(0x909090), // gray
};

interface CylinderEffect {
  points: THREE.Points;
  /** Per-particle phase offsets (0..1) used for motion. */
  phases: Float32Array;
  /** Base particle positions (local to the cylinder). */
  basePositions: Float32Array;
}

export function createCombustionEffect(): CombustionEffectParts {
  const group = new THREE.Group();

  // Additive blending so the effects glow without obscuring the screen.
  const mat = new THREE.PointsMaterial({
    size: 0.012,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
  });

  const effectsByCylinder = new Map<number, CylinderEffect>();

  for (let id = 1; id <= 8; id++) {
    const bank: 'R' | 'L' = id % 2 === 1 ? 'R' : 'L';
    const z = (id - 4.5) * 0.082;

    const n = PARTICLES_PER_CYLINDER;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const phases = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      // Random position within a small sphere around the cylinder axis.
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = 0.015 + Math.random() * 0.025;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.03;
      phases[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const points = new THREE.Points(geometry, mat.clone());
    // Orient into the bank and position near the cylinder.
    points.position.set(bank === 'R' ? 0.03 : -0.03, 0, z);
    group.add(points);

    effectsByCylinder.set(id, { points, phases, basePositions: positions });
  }

  return {
    group,
    updateCylinder(cylId: number, stroke: StrokeState, cycleAngle: number) {
      const effect = effectsByCylinder.get(cylId);
      if (!effect) return;

      const color = COLORS[stroke];
      const posAttr = effect.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = effect.points.geometry.getAttribute('color') as THREE.BufferAttribute;

      for (let i = 0; i < PARTICLES_PER_CYLINDER; i++) {
        // Color: set to the stroke color.
        colAttr.setXYZ(i, color.r, color.g, color.b);

        // Motion: subtle radial breathing based on the stroke and phase.
        // Compression gathers particles; power expands them.
        const breathe =
          stroke === 'compression'
            ? 0.7 + 0.3 * Math.sin(cycleAngle * 0.1 + effect.phases[i] * Math.PI * 2)
            : stroke === 'power'
              ? 1.2 + 0.4 * Math.sin(cycleAngle * 0.15 + effect.phases[i] * Math.PI * 2)
              : 1.0;

        const bp = effect.basePositions;
        posAttr.setXYZ(
          i,
          bp[i * 3] * breathe,
          bp[i * 3 + 1] * breathe,
          bp[i * 3 + 2] * breathe,
        );
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
    setVisible(visible: boolean) {
      for (const effect of effectsByCylinder.values()) {
        effect.points.visible = visible;
      }
    },
  };
}