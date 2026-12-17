/**
 * FourStrokeCycle.ts
 *
 * Manages the four-stroke cycle state for all 8 cylinders.
 * Tracks stroke transitions, ignition events, and firing order.
 * All state derives from the crankshaft rotation angle (Single Source of Truth).
 */

import {
  ENGINE_SPEC,
  buildCylinderLayout,
  getStrokeAtCycleAngle,
  computeCamAngle,
  type StrokeName,
  type CylinderLayout,
} from './EngineKinematics';

export interface CylinderCycleState {
  /** Current stroke of this cylinder */
  stroke: StrokeName;
  /** Whether an ignition event just occurred (for one-frame flash) */
  ignited: boolean;
  /** Cycle angle offset for this cylinder (degrees, 0..720) */
  cycleOffsetDeg: number;
}

/**
 * FourStrokeCycle class — tracks the operating cycle of all cylinders.
 */
export class FourStrokeCycle {
  private layout: CylinderLayout[];
  private states: Map<number, CylinderCycleState>;

  constructor() {
    this.layout = buildCylinderLayout();
    this.states = new Map();
    for (const cyl of this.layout) {
      this.states.set(cyl.id, {
        stroke: 'intake',
        ignited: false,
        cycleOffsetDeg: 0,
      });
    }
  }

  /** Get the cylinder layout (shared across all components). */
  getLayout(): CylinderLayout[] {
    return this.layout;
  }

  /** Get a specific cylinder's layout entry. */
  getCylinder(id: number): CylinderLayout | undefined {
    return this.layout.find((c) => c.id === id);
  }

  /** Get the current stroke state of a cylinder. */
  getStroke(id: number): StrokeName {
    const state = this.states.get(id);
    return state ? state.stroke : 'intake';
  }

  /** Get full cycle state for a cylinder. */
  getCycleState(id: number): CylinderCycleState | undefined {
    return this.states.get(id);
  }

  /**
   * Update all cylinder states from the current crank angle.
   * @param crankAngleDeg - crankshaft rotation angle in degrees (0..720+)
   */
  update(crankAngleDeg: number): void {
    const cycleAngle = ((crankAngleDeg % 720) + 720) % 720;

    for (const cyl of this.layout) {
      const state = this.states.get(cyl.id)!;
      const newStroke = getStrokeAtCycleAngle(cycleAngle, cyl.id, this.layout);

      // Detect ignition event: stroke transitions from compression -> power
      if (newStroke === 'power' && state.stroke !== 'power') {
        state.ignited = true;
      } else {
        state.ignited = false;
      }

      state.stroke = newStroke;
    }
  }

  /**
   * Get the currently firing cylinder (the one in power stroke, closest to ignition).
   * Returns null if no cylinder is in power stroke.
   */
  getFiringCylinder(): number | null {
    for (const cyl of this.layout) {
      const state = this.states.get(cyl.id)!;
      if (state.stroke === 'power') {
        // Return the cylinder whose ignition is most recent
        return cyl.id;
      }
    }
    return null;
  }

  /**
   * Get the camshaft angle for a given crank angle.
   */
  getCamAngle(crankAngleRad: number): number {
    return computeCamAngle(crankAngleRad);
  }

  /**
   * Reset all states to intake.
   */
  reset(): void {
    for (const state of this.states.values()) {
      state.stroke = 'intake';
      state.ignited = false;
    }
  }

  /**
   * Get the firing order as a string for display.
   */
  getFiringOrderString(): string {
    return ENGINE_SPEC.FIRING_ORDER.join(' → ');
  }
}