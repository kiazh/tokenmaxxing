// Four-stroke cycle bookkeeping for the V8 engine.
//
// The cycle angle is derived from the crank angle (the single source of
// truth), and the firing order 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 is spaced 90°
// apart in crank degrees. Compression-TDC mapping: throw 0 carries 1 (0°)
// and 5 (360°), throw 1 carries 2 (180°) and 6 (540°), throw 2 carries 3
// (270°) and 7 (630°), throw 3 carries 4 (450°) and 8 (90°).

export const FULL_CYCLE = 720;
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

/** 4-stroke stroke labels used by the HUD (pure Hangul). */
export const STROKE_NAMES = ["인테이크", "컴프레션", "파워", "엑조스트"] as const;

export type StrokeName = typeof STROKE_NAMES[number];

export interface CylinderState {
  /** 0 intake, 1 compression, 2 power, 3 exhaust */
  stroke: StrokeName;
  /** crank angle (deg) where this cylinder's compression TDC happens */
  ignitionTdc: number;
}

/**
 * Per-cylinder stroke derived from the cycle angle. Each cylinder's phase is
 * (cyl-1)*90° in crank degrees so the firing sequence 1→8→4→3→6→5→7→2 falls
 * exactly 90° apart at the compression-TDC boundary of the crank mechanism.
 */
export function cylinderState(cycleDeg: number, cylinder: number): CylinderState {
  const cycle = ((cycleDeg % FULL_CYCLE) + FULL_CYCLE) % FULL_CYCLE;
  const phase = (cylinder - 1) * 90;
  const rel = (cycle - phase + FULL_CYCLE) % FULL_CYCLE;
  const idx = Math.min(3, Math.floor(rel / 180));
  return { stroke: STROKE_NAMES[idx], ignitionTdc: (360 + phase + FULL_CYCLE) % FULL_CYCLE };
}

/** Which cylinder of the firing order is firing at a given crank angle. */
export function firingCylinder(crankDeg: number): number {
  const cycle = ((crankDeg % FULL_CYCLE) + FULL_CYCLE) % FULL_CYCLE;
  const slot = Math.round(cycle / 90) % 8;
  return FIRING_ORDER[slot];
}
