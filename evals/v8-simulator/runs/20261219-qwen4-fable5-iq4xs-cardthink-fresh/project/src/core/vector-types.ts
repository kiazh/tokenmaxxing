// Minimal 2-component vector shape used by the kinematics core. In the
// running app these are replaced by Three.js Vector3 values from the scene,
// but keeping them structural lets the vitest tests run without Three.js.

export interface VectorShape {
  /** axial component (along the cylinder axis u) */
  u: number;
  /** perpendicular component (in-bank perpendicular v) */
  v: number;
}
