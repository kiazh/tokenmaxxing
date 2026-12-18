import * as THREE from "three";
import { EngineKinematics } from "../core/EngineKinematics";
import { FourStrokeCycle, CylinderCycleState } from "../core/FourStrokeCycle";

/**
 * CombustionEffect — visualizes gas flow inside each cylinder according to
 * its stroke, using particle systems.
 *
 *   - Intake:      blue translucent particles flow into the cylinder
 *   - Compression: fuel-air mixture compressed (particles cluster)
 *   - Power:       red/orange combustion effect
 *   - Exhaust:     gray/orange particles discharged through the exhaust port
 *
 * Ignition occurs at each cylinder's compression TDC in the 720° cycle.
 * Effects are tuned not to obscure the screen excessively.
 *
 * Each cylinder gets its own lightweight Points system (low particle count,
 * shared geometry/material where possible) to keep draw calls and GPU cost low.
 */

const PARTICLES_PER_CYLINDER = 48;

export class CombustionEffect {
  readonly group: THREE.Group;
  private kin: EngineKinematics;
  private cycle: FourStrokeCycle;

  // Per-cylinder particle systems.
  private systems: Map<number, THREE.Points> = new Map();
  private positions: Map<number, Float32Array> = new Map();
  private colors: Map<number, Float32Array> = new Map();
  private phases: Map<number, Float32Array> = new Map();

  constructor(kin: EngineKinematics, cycle: FourStrokeCycle) {
    this.kin = kin;
    this.cycle = cycle;
    this.group = new THREE.Group();
    this.group.name = "CombustionEffects";

    for (const cyl of kin.cylinders) {
      this.buildSystem(cyl.id);
    }
  }

  private buildSystem(cylinderId: number): void {
    const cyl = this.kin.cylinders.find((c) => c.id === cylinderId)!;

    const count = PARTICLES_PER_CYLINDER;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    // Initial particle distribution: a small cloud near the cylinder head.
    for (let i = 0; i < count; i++) {
      phases[i] = Math.random();
      positions[i * 3 + 0] = (Math.random() - 0.5) * 0.05;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.05;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
      colors[i * 3 + 0] = 0.5;
      colors[i * 3 + 1] = 0.6;
      colors[i * 3 + 2] = 0.7;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.012,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geo, mat);
    points.name = `CombustionParticles_${cylinderId}`;

    // Position the system at the cylinder head (above TDC), oriented along
    // the cylinder axis.
    const headPos = cyl.axisU.clone().multiplyScalar(0.28);
    headPos.z = cyl.pinZ;
    points.position.copy(headPos);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      cyl.axisU,
    );
    points.quaternion.copy(q);

    this.group.add(points);
    this.systems.set(cylinderId, points);
    this.positions.set(cylinderId, positions);
    this.colors.set(cylinderId, colors);
    this.phases.set(cylinderId, phases);
  }

  /**
   * Update all particle systems from the current engine state.
   * @param crankAngleRad current crank angle (radians)
   * @param states per-cylinder cycle states
   */
  update(crankAngleRad: number, states: CylinderCycleState[]): void {
    this.updateInternal(crankAngleRad, states);
  }

  private updateInternal(crankAngleRad: number, states: CylinderCycleState[]): void {
    for (const st of states) {
      const cylId = st.id;
      const posAttr = this.positions.get(cylId)!;
      const colAttr = this.colors.get(cylId)!;
      const phaseAttr = this.phases.get(cylId)!;

      const stroke = st.stroke;
      const color = FourStrokeCycle.strokeColors()[stroke];

      // Animate particles according to the stroke.
      for (let i = 0; i < PARTICLES_PER_CYLINDER; i++) {
        const idx = i * 3;
        const phase = phaseAttr[i];

        // Move particles along the cylinder axis based on stroke direction.
        let flow = 0;
        if (stroke === "intake") {
          // Particles flow INTO the cylinder (downward toward the piston).
          flow = -phase * 0.1;
        } else if (stroke === "exhaust") {
          // Particles flow OUT of the cylinder (upward, discharged).
          flow = phase * 0.1;
        }

        // Lateral jitter for a "flowing" look.
        const jitterX = Math.sin(phase * Math.PI * 2 + crankAngleRad) * 0.02;
        const jitterZ = Math.cos(phase * Math.PI * 2 + crankAngleRad) * 0.02;

        posAttr[idx + 0] = jitterX;
        posAttr[idx + 1] = flow;
        posAttr[idx + 2] = jitterZ;

        // Color by stroke, with a brightness boost during power stroke.
        let r = color.r, g = color.g, b = color.b;
        if (stroke === "power") {
          // Bright red/orange combustion.
          r = 1.0; g = 0.4 + phase * 0.2; b = 0.1;
        } else if (stroke === "compression") {
          // Mixture compressed — slightly brighter blue/purple.
          r = color.r * 1.2; g = color.g * 1.2; b = color.b * 1.2;
        }

        colAttr[idx + 0] = r;
        colAttr[idx + 1] = g;
        colAttr[idx + 2] = b;
      }

      const geo = (this.systems.get(cylId)! as THREE.Points).geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
  }

  /** Set the overall opacity of the combustion effects. */
  setOpacity(opacity: number): void {
    for (const points of this.systems.values()) {
      const mat = points.material as THREE.PointsMaterial;
      mat.opacity = opacity;
    }
  }

  /** Show/hide the whole effect group. */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  dispose(): void {
    for (const points of this.systems.values()) {
      points.geometry.dispose();
      (points.material as THREE.Material).dispose();
    }
  }
}