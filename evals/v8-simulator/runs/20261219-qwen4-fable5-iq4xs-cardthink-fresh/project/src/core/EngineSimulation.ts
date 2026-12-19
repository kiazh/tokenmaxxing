// Shared engine state. The crank angle is the single source of truth that
// every component reads to place itself; the crank angle is derived from
// real-time integration of the configured RPM so rotation speed stays
// consistent even when the frame rate changes.

export interface EngineState {
  /** crank angle in degrees (0..720) */
  crankAngle: number;
  /** target engine speed in RPM */
  rpm: number;
  /** true while the engine is running */
  running: boolean;
  /** slow-motion or speed factor applied to the integration */
  speedFactor: number;
}

const FULL_CYCLE = 720;

/** Integrates the crank angle by dt seconds at the configured RPM. */
export function integrateCrank(state: EngineState, dtSeconds: number): void {
  if (!state.running || state.rpm <= 0) return;
  const degPerSec = (state.rpm / 60) * 360;
  const delta = degPerSec * dtSeconds * state.speedFactor;
  const total = state.crankAngle + delta;
  if (total < 0 || total >= FULL_CYCLE) {
    state.crankAngle = ((total % FULL_CYCLE) + FULL_CYCLE) % FULL_CYCLE;
  } else {
    state.crankAngle = total;
  }
}

export function camAngle(crankAngle: number): number {
  return crankAngle / 2;
}
