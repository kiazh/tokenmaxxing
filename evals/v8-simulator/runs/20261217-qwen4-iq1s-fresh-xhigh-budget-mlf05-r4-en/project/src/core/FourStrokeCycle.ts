import { ENGINE, STROKE_COLORS } from './EngineSpec.js';
import type { StrokeIndex } from './EngineKinematics.js';

/**
 * Four-stroke cycle state machine for the 90-degree V8.
 *
 * Each cylinder performs intake -> compression -> power -> exhaust once per
 * 720 degrees of crankshaft rotation. The firing order 1-8-4-3-6-5-7-2 with
 * 90 degree intervals is encoded here and used to drive the ignition timing.
 */
export class FourStrokeCycle {
  /** Per-cylinder stroke index, updated from the crank angle. */
  private strokes: StrokeIndex[] = [0, 0, 0, 0, 0, 0, 0, 0];

  /** Per-cylinder cycle angle in degrees (mod 720), for visualization. */
  private cycleAngles: number[] = [0, 0, 0, 0, 0, 0, 0, 0];

  /** The cylinder currently in the power stroke (most recently fired). */
  firingCylinder = 1;

  constructor(private kinematics: { getCycleAngleDeg(crankAngleRad: number, id: number): number }) {}

  /** Update all cylinder states from a single crank angle. */
  update(crankAngleRad: number): void {
    for (let id = 1; id <= 8; id++) {
      const cycleAngle = this.kinematics.getCycleAngleDeg(crankAngleRad, id);
      this.cycleAngles[id - 1] = cycleAngle;
      this.strokes[id - 1] = this.strokeFromCycleAngle(cycleAngle);
    }
    this.firingCylinder = this.computeFiringCylinder(crankAngleRad);
  }

  /** Map a cycle angle to the stroke index. */
  private strokeFromCycleAngle(cycleAngleDeg: number): StrokeIndex {
    if (cycleAngleDeg < 180) return 2; // power
    if (cycleAngleDeg < 360) return 3; // exhaust
    if (cycleAngleDeg < 540) return 0; // intake
    return 1; // compression
  }

  /** Compute the most recently fired cylinder. */
  private computeFiringCylinder(crankAngleRad: number): number {
    const crankDeg = ((crankAngleRad * 180) / Math.PI + 720) % 720;
    const firingPhases: Record<number, number> = {
      1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
    };
    let best = 1;
    let bestDist = Infinity;
    for (const [idStr, phase] of Object.entries(firingPhases)) {
      const id = Number(idStr);
      const dist = ((crankDeg - phase) + 720) % 720;
      if (dist < bestDist) {
        bestDist = dist;
        best = id;
      }
    }
    return best;
  }

  getStroke(id: number): StrokeIndex {
    return this.strokes[id - 1];
  }

  getCycleAngle(id: number): number {
    return this.cycleAngles[id - 1];
  }

  /** Color for a cylinder's current stroke. */
  getStrokeColor(id: number): string {
    const stroke = this.getStroke(id);
    const names = ['intake', 'compression', 'power', 'exhaust'] as const;
    return STROKE_COLORS[names[stroke]];
  }

  /** Korean stroke name for a cylinder. */
  getStrokeNameKo(id: number): string {
    const stroke = this.getStroke(id);
    const names = ['흡입', '압축', '폭발', '배기'] as const;
    return names[stroke];
  }

  /** Whether a cylinder is currently in the power stroke. */
  isInPowerStroke(id: number): boolean {
    return this.getStroke(id) === 2;
  }

  /** Whether a cylinder is currently firing (near TDC-compression). */
  isFiring(id: number): boolean {
    const cycleAngle = this.getCycleAngle(id);
    return cycleAngle < 5 || cycleAngle > 715;
  }
}