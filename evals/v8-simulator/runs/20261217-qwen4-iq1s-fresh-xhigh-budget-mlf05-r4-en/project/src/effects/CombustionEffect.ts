import * as THREE from 'three';
import { ENGINE, degToRad } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';
import type { EngineKinematics } from '../core/EngineKinematics.js';
import type { FourStrokeCycle } from '../core/FourStrokeCycle.js';

/** Number of gas-flow particles per cylinder. */
const PARTICLES_PER_CYLINDER = 40;

/**
 * Visualizes gas flow inside each cylinder according to its four-stroke
 * state: blue intake flow, compressed mixture, red/orange combustion and
 * gray exhaust discharge. Uses a small Points system per cylinder so that
 * each cylinder can be individually highlighted or made transparent.
 */
export class CombustionEffect {
  readonly group = new THREE.Group();

  private systems: Map<number, THREE.Points> = new Map();
  private positions: Map<number, Float32Array> = new Map();
  private colors: Map<number, Float32Array> = new Map();
  private phases: Map<number, number[]> = new Map();

  constructor(
    private materials: MaterialLibrary,
    private kinematics: EngineKinematics,
    private cycle: FourStrokeCycle,
  ) {
    this.build();
  }

  private build(): void {
    for (let id = 1; id <= 8; id++) {
      const cyl = this.kinematics.getCylinder(id);
      const n = PARTICLES_PER_CYLINDER;
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const phase: number[] = [];
      for (let i = 0; i < n; i++) {
        phase.push(Math.random());
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.012,
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(geo, mat);
      // Position the system at the cylinder chamber (head region).
      const center = cyl.axis.clone().multiplyScalar(ENGINE.rodLengthM + 0.05);
      center.z += cyl.zOffsetM;
      points.position.copy(center);
      this.systems.set(id, points);
      this.positions.set(id, pos);
      this.colors.set(id, col);
      this.phases.set(id, phase);
      this.group.add(points);
    }
  }

  /** Update all cylinder gas-flow effects from the crank angle. */
  update(crankAngleRad: number): void {
    for (let id = 1; id <= 8; id++) {
      const stroke = this.cycle.getStroke(id);
      const cycleAngle = this.cycle.getCycleAngle(id);
      this.updateCylinder(id, stroke, cycleAngle, crankAngleRad);
    }
  }

  private updateCylinder(
    id: number,
    stroke: number,
    cycleAngle: number,
    crankAngleRad: number,
  ): void {
    const pos = this.positions.get(id)!;
    const col = this.colors.get(id)!;
    const phase = this.phases.get(id)!;
    const n = PARTICLES_PER_CYLINDER;
    const cyl = this.kinematics.getCylinder(id);

    // Color per stroke.
    let baseColor: THREE.Color;
    if (stroke === 0) baseColor = new THREE.Color(0x3b82f6); // intake blue
    else if (stroke === 1) baseColor = new THREE.Color(0xa855f7); // compression purple
    else if (stroke === 2) baseColor = new THREE.Color(0xef4444); // power red
    else baseColor = new THREE.Color(0x94a3b8); // exhaust gray

    // Flow direction per stroke: intake fills the cylinder, compression
    // squeezes toward TDC, power expands from TDC, exhaust exits upward.
    const flowDir = stroke === 0 ? -1 : stroke === 1 ? 1 : stroke === 2 ? -1 : 1;

    for (let i = 0; i < n; i++) {
      const t = (phase[i] + cycleAngle / 720) % 1;
      // Particles flow along the cylinder axis within the chamber.
      const axial = (t - 0.5) * 0.1 * flowDir;
      const radial = 0.02 * Math.sin(phase[i] * Math.PI * 2 + t * Math.PI * 2);
      const lateral = 0.02 * Math.cos(phase[i] * Math.PI * 2 + t * Math.PI * 2);

      pos[i * 3] = radial;
      pos[i * 3 + 1] = axial;
      pos[i * 3 + 2] = lateral;

      // Brightness scales with stroke intensity.
      let brightness = 0.6;
      if (stroke === 2) brightness = 1.2; // combustion is brighter
      col[i * 3] = baseColor.r * brightness;
      col[i * 3 + 1] = baseColor.g * brightness;
      col[i * 3 + 2] = baseColor.b * brightness;
    }

    const geo = this.systems.get(id)!.geometry as THREE.BufferGeometry;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  /** Set the visibility of all combustion effects. */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /** Set opacity for a specific cylinder's effect. */
  setCylinderOpacity(id: number, value: number): void {
    const points = this.systems.get(id);
    if (points) {
      const mat = points.material as THREE.PointsMaterial;
      mat.opacity = value;
    }
  }

  /** Highlight a specific cylinder's combustion effect. */
  setCylinderHighlight(id: number, highlight: boolean): void {
    const points = this.systems.get(id);
    if (points) {
      const mat = points.material as THREE.PointsMaterial;
      mat.size = highlight ? 0.02 : 0.012;
    }
  }

  dispose(): void {
    for (const p of this.systems.values()) {
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    }
  }
}