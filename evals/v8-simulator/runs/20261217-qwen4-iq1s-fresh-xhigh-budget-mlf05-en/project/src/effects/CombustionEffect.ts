import * as THREE from "three";
import { type CylinderKinematics } from "../core/EngineKinematics";
import { getStrokeState, STROKE_COLORS, type StrokeState } from "../core/FourStrokeCycle";

/** Number of particles per cylinder (kept small for performance) */
const PARTICLES_PER_CYLINDER = 24;

/**
 * Combustion and gas-flow visual effects for the V8.
 * Each cylinder gets a lightweight particle system whose color, motion,
 * and opacity follow its four-stroke state:
 *   intake      -> blue particles flowing into the cylinder
 *   compression -> mixture compressed (darker, shrinking)
 *   power       -> red/orange combustion expanding
 *   exhaust     -> gray/orange particles discharged
 */
export class CombustionEffect {
  readonly group: THREE.Group;
  private cyls: CylinderKinematics[];
  private systems: Map<number, THREE.Points> = new Map();
  private basePositions: Map<number, Float32Array> = new Map();
  private enabled = true;

  constructor(cyls: CylinderKinematics[]) {
    this.cyls = cyls;
    this.group = new THREE.Group();
    this.group.name = "combustion-effects";

    for (const cyl of cyls) {
      this.buildCylinderSystem(cyl);
    }

    this.group.traverse((o) => {
      if (o instanceof THREE.Points) o.frustumCulled = false;
    });
  }

  private buildCylinderSystem(cyl: CylinderKinematics): void {
    const n = PARTICLES_PER_CYLINDER;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const base = new Float32Array(n * 3);

    // Seed particles randomly within the cylinder bore region (local frame)
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 24 + 5;
      const height = Math.random() * 46 + 12;
      base[i * 3 + 0] = Math.cos(angle) * radius;
      base[i * 3 + 1] = height;
      base[i * 3 + 2] = Math.sin(angle) * radius;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 4.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geo, mat);
    points.name = `gas-${cyl.index}`;

    // Position the system along the cylinder axis near the bore
    const axis = cyl.axis;
    points.position.copy(axis.clone().multiplyScalar(38));
    points.position.y += 35;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    points.quaternion.copy(q);

    this.systems.set(cyl.index, points);
    this.basePositions.set(cyl.index, base);
    this.group.add(points);
  }

  /** Update all cylinder effects based on crank angle and frame time */
  update(crankAngleRad: number, dt: number): void {
    if (!this.enabled) return;

    const crankAngleDeg = (crankAngleRad * 180) / Math.PI;

    for (const cyl of this.cyls) {
      const stroke = getStrokeState(cyl, crankAngleDeg);
      const points = this.systems.get(cyl.index);
      if (!points) continue;

      const geo = points.geometry as THREE.BufferGeometry;
      const posAttr = geo.getAttribute("position") as THREE.BufferAttribute;
      const colAttr = geo.getAttribute("color") as THREE.BufferAttribute;
      const base = this.basePositions.get(cyl.index);
      if (!base) continue;

      // Flow direction: intake/power move the gas away from TDC (down),
      // compression/exhaust move it toward TDC (up).
      const dirSign = stroke === "intake" || stroke === "power" ? -1 : 1;
      const color = new THREE.Color(STROKE_COLORS[stroke]);
      if (stroke === "power") color.lerp(new THREE.Color(0xffaa33), 0.45);

      const speed = stroke === "power" ? 70 : stroke === "intake" ? 35 : 18;
      const t = crankAngleDeg * 0.012 + dt * speed * 0.01;

      for (let i = 0; i < PARTICLES_PER_CYLINDER; i++) {
        const seed = (i / PARTICLES_PER_CYLINDER);
        const phase = ((seed + t) % 1);

        // Drift along local Y (cylinder axis) in the stroke direction
        const y = base[i * 3 + 1] + phase * 30 * dirSign - 15;
        const angle = seed * Math.PI * 2 + t * 1.5;
        const radius = 12 + (seed % 1) * 8;

        posAttr.setXYZ(
          i,
          Math.cos(angle) * radius,
          y,
          Math.sin(angle) * radius
        );
        colAttr.setXYZ(i, color.r, color.g, color.b);
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      // Adjust opacity per stroke so effects don't obscure the screen
      const mat = points.material as THREE.PointsMaterial;
      if (stroke === "intake") mat.opacity = 0.45;
      else if (stroke === "compression") mat.opacity = 0.3;
      else if (stroke === "power") mat.opacity = 0.85;
      else mat.opacity = 0.35;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    for (const points of this.systems.values()) {
      points.visible = enabled;
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }
}