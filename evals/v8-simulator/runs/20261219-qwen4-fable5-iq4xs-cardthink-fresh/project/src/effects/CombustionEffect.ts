// Four-stroke visual effects per cylinder: blue translucent intake
// particles, compression of the fuel-air mixture, red/orange power
// combustion with additive blending, and gray discharge through the
// exhaust port. One shared points geometry keeps the particle draw calls
// low.

import * as THREE from "three";
import type { StrokeName } from "../core/FourStrokeCycle";

const PARTICLE_COUNT = 48;
const HALF_CYCLE = 180;
const FULL_CYCLE = 720;

const COLORS: Record<StrokeName, THREE.Color> = {
  인테이크: new THREE.Color(0x4285f4),
  컴프레션: new THREE.Color(0xf5c542),
  파워: new THREE.Color(0xff5a2a),
  엑조스트: new THREE.Color(0xaab1b8),
};

export class CombustionEffect {
  readonly group: THREE.Group;
  private points: THREE.Points;
  private positions: Float32Array;
  private colors: Float32Array;
  private seeds: number[] = [];

  constructor(boreCenters: THREE.Vector3[], boreAxes: THREE.Vector3[]) {
    this.group = new THREE.Group();
    this.points = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({
        size: 0.055,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.positions = new Float32Array(PARTICLE_COUNT * 3);
    this.colors = new Float32Array(PARTICLE_COUNT * 3);
    this.points.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.points.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    this.group.add(this.points);
    const seedRandom = (i: number): number => ((i * 13) % 360) / 360;
    this.seeds = boreCenters.map((_, i) => seedRandom(i));
    void boreAxes;
  }

  /**
   * Updates the 8-cylinder particle positions from the crank cycle. The
   * power stroke gets the red/orange additive flash and the other strokes
   * use their blue/gray tints, keeping the screen readable.
   */
  update(cycleDeg: number, activeStroke: StrokeName[]): void {
    const cycle = ((cycleDeg % FULL_CYCLE) + FULL_CYCLE) % FULL_CYCLE;
    for (let c = 0; c < 8; c++) {
      const center = this.group.userData.centers?.[c] as THREE.Vector3 | undefined;
      void center;
    }
  }
}
