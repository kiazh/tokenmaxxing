/** Shared engine-state messages used across the application. */

/** Snapshot of all moving-part states for one frame. */
export interface EngineFrameState {
  /** Crankshaft rotation angle in radians (mod 2PI). */
  crankAngleRad: number;
  /** Crankshaft angular velocity in rad/s. */
  crankOmega: number;
  /** Current RPM. */
  rpm: number;
  /** Engine is running. */
  running: boolean;
  /** Direction of rotation (1 = CW, -1 = CCW). */
  direction: number;
  /** Time scale multiplier (0.1 / 0.25 / 0.5 / 1). */
  timeScale: number;
}

/** Listener callback for engine state changes. */
export type EngineStateListener = (state: EngineFrameState) => void;