// Cylinder geometry definitions for the V8 cross-plane engine, shared by
// the kinematics core (no Three.js dependency so the tests can use them).

import type { VectorShape } from "../core/vector-types";

export type { VectorShape };

/** One cylinder's kinematic reference: phase, bank axis and perpendicular. */
export interface CylinderGeometry {
  /** Cylinder number, 1..8 */
  id: number;
  /** Crank phase in degrees for the throw this cylinder belongs to */
  crankPhase: number;
  /** Bank axis unit vector (u) */
  u: VectorShape;
  /** In-bank perpendicular unit vector (v) */
  v: VectorShape;
  /** Crank journal offset angle in degrees (cross-plane) */
  journalPhase: number;
}

/**
 * Builds the 8 cylinders: bank 1 → cylinders 1, 3, 5, 7 (0°, 270°, 0°, 270°),
 * bank 2 → cylinders 2, 4, 6, 8 (180°, 450°, 180°, 450°), matching the
 * cross-plane throw phases and the firing order 1→8→4→3→6→5→7→2.
 */
export function buildCylinderList(
  bankLeft: VectorShape,
  bankRight: VectorShape,
): CylinderGeometry[] {
  const odd: CylinderGeometry[] = [];
  const even: CylinderGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    odd.push({
      id: i * 2 + 1,
      crankPhase: (i * 90 + (i % 2 === 0 ? 0 : 90)) % 360,
      u: bankLeft,
      v: bankLeft,
      journalPhase: 45,
    });
    even.push({
      id: i * 2 + 2,
      crankPhase: (i * 90 + 180) % 360,
      u: bankRight,
      v: bankRight,
      journalPhase: 270,
    });
  }
  return [...odd, ...even];
}
