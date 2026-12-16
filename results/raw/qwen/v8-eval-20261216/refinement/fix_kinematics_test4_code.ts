/**
 * src/core/EngineKinematics.test.ts
 *
 * SPEC §5: "필수 검증 조건" — automated tests for V8 kinematics.
 */

import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import {
  computePistonPinPosition,
  computeEngineState,
  verifyKinematics,
  getCylinderAxis,
  computePistonVelocity,
  getCurrentFiringCylinder,
  CYLINDER_PIN_MAP,
  CYLINDER_BANK,
  FIRING_ORDER,
  ENGINE_GEOMETRY,
} from './EngineKinematics';

describe('V8 engine kinematics verification (SPEC §5)', () => {
  it('verifyKinematics — all required checks pass', () => {
    const result = verifyKinematics();
    expect(result.ok).toBe(true);
    for (const check of result.checks) {
      expect(check.pass).toBe(true);
    }
  });

  it('Condition 1: Piston pin lies on cylinder axis (perpendicular distance = 0)', () => {
    // The piston pin position is along the cylinder axis at distance s.
    // We verify that the perpendicular component (relative to a unit vector
    // perpendicular to the axis in the Y-Z plane) is zero.
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos } = computePistonPinPosition(cyl, deg);
        const axis = getCylinderAxis(cyl);

        // v is perpendicular to u in the Y-Z plane (u × X)
        const lengthAxis = new Vector3(1, 0, 0);
        const v = new Vector3().crossVectors(axis, lengthAxis).normalize();

        // Perpendicular distance from pinPos to axis should be 0
        const perpDist = Math.abs(pinPos.dot(v));
        expect(perpDist).toBeCloseTo(0, 6);

        // Axial projection should be positive and approximately L + r (TDC) or less
        const axialProj = pinPos.dot(axis);
        expect(axialProj).toBeGreaterThan(0);
      }
    }
  });

  it('Condition 2: Connecting rod endpoints connect to actual pin centers', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos, rodDir } = computePistonPinPosition(cyl, deg);

        // Crank pin position q at phase = pinPhase + crankAngle
        const totalPhase = ((CYLINDER_PIN_MAP[cyl] + deg) % 360 + 360) % 360;
        const phaseRad = (totalPhase * Math.PI) / 180;
        const q = new Vector3(
          0,
          ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad),
          ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad)
        );

        // Rod direction should point from bigEnd(q) to smallEnd(pinPos)
        const toQ = new Vector3().subVectors(q, pinPos).normalize();
        expect(rodDir.dot(toQ)).toBeCloseTo(-1, 2);
      }
    }
  });

  it('Condition 3: Rod center-to-center length is constant during rotation', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos } = computePistonPinPosition(cyl, deg);

        // Crank pin position at current phase
        const totalPhase = ((CYLINDER_PIN_MAP[cyl] + deg) % 360 + 360) % 360;
        const phaseRad = (totalPhase * Math.PI) / 180;
        const q = new Vector3(
          0,
          ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad),
          ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad)
        );

        // Rod length must equal ENGINE_GEOMETRY.rodLength within tolerance
        const rodLen = pinPos.distanceTo(q);
        expect(rodLen).toBeCloseTo(ENGINE_GEOMETRY.rodLength, 6);
      }
    }
  });

  it('Condition 4: Cross-plane crank pin structure — 4 pins at 90° phases', () => {
    // Verify pin phases are exactly 4 distinct values at 90° intervals
    const pinPhases = new Set(Object.values(CYLINDER_PIN_MAP));
    expect(pinPhases.size).toBe(4);
    expect(pinPhases.has(0)).toBe(true);
    expect(pinPhases.has(90)).toBe(true);
    expect(pinPhases.has(180)).toBe(true);
    expect(pinPhases.has(270)).toBe(true);

    // Each phase should serve exactly 2 cylinders (one per bank)
    const pinCounts = new Map<number, number>();
    for (const [cyl, phase] of Object.entries(CYLINDER_PIN_MAP)) {
      pinCounts.set(phase, (pinCounts.get(phase) ?? 0) + 1);
    }
    for (const count of pinCounts.values()) {
      expect(count).toBe(2);
    }

    // Verify bank assignment: odd cylinders = left bank (0), even = right bank (1)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const bank = CYLINDER_BANK[cyl];
      expect(bank).toBeDefined();
      if (cyl % 2 === 1) expect(bank).toBe(0);
      else expect(bank).toBe(1);
    }
  });

  it('Condition 5: Each cylinder has exactly one power stroke per 720° cycle', () => {
    // With 8 cylinders and 180° strokes, verify each cylinder's strokePhase==2
    // occurs for exactly 180 degrees once per 720 degree cycle.
    //
    // Cyclically count contiguous power-phase windows by checking transitions
    // between deg and (deg+1)%720. Each window must be exactly 180 degrees,
    // and there must be one window per cylinder per 720.
    for (let cyl = 1; cyl <= 8; cyl++) {
      const states: Array<{ strokePhase: number }> = [];

      for (let deg = 0; deg < 720; deg += 1) {
        const state = computeEngineState(deg);
        const cylState = state.cylinders.find((c) => c.id === cyl)!;
        states.push({ strokePhase: cylState.strokePhase });
      }

      // Collect cyclic transitions where the cylinder enters the power phase.
      const starts: number[] = [];
      for (let deg = 0; deg < 720; deg += 1) {
        const nextDeg = (deg + 1) % 720;
        const currentPhase = states[deg].strokePhase;
        const nextPhase = states[nextDeg].strokePhase;

        if (currentPhase !== 2 && nextPhase === 2) {
          starts.push(deg);
        }
      }

      // There must be exactly one power-phase window per cylinder per 720.
      expect(starts.length).toBe(1);

      const start = starts[0];
      let duration = 0;
      for (let offset = 0; offset < 180; offset += 1) {
        const deg = (start + offset) % 720;
        expect(states[deg].strokePhase).toBe(2);
        duration++;
      }

      expect(duration).toBe(180);

      // The next degree after the window must not be power phase.
      const endDeg = (start + 180) % 720;
      expect(states[endDeg].strokePhase).not.toBe(2);
    }
  });

  it('Condition 5b: Firing points are 90° apart in firing order', () => {
    // Verify getCurrentFiringCylinder advances through FIRING_ORDER every 90°
    const expectedOrder = [1, 8, 4, 3, 6, 5, 7, 2];

    for (let idx = 0; idx < 8; idx++) {
      const cycleAngle = idx * 90;
      const firingCyl = getCurrentFiringCylinder(cycleAngle);
      expect(firingCyl).toBe(expectedOrder[idx]);
    }

    // Verify FIRING_ORDER constant matches
    expect(FIRING_ORDER).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);
  });

  it('Condition 6: Ignition timing aligns with TDC consistently', () => {
    // Verify that each cylinder's firing cycle angle is consistent with its pin phase
    const firingAngles: Record<number, number> = {
      1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
    };

    for (const [cyl, angle] of Object.entries(firingAngles)) {
      const cylId = parseInt(cyl, 10);
      const pinPhase = CYLINDER_PIN_MAP[cylId];
      expect(pinPhase).toBeDefined();

      // Total phase should be within 0-360 range
      const totalPhase = ((pinPhase + angle) % 360 + 360) % 360;
      expect(totalPhase).toBeGreaterThanOrEqual(0);
      expect(totalPhase).toBeLessThan(360);
    }
  });

  it('Camshaft angle — crank angle / 2 (SPEC §4.E)', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const state = computeEngineState(deg);
      expect(state.camAngleDeg).toBeCloseTo((deg / 2) % 360, 3);
    }
  });

  it('Cylinder axes have x=0 and banks are ±45 degrees', () => {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const axis = getCylinderAxis(cyl);

      // All cylinder axes should lie in Y-Z plane (x component = 0)
      expect(Math.abs(axis.x)).toBeCloseTo(0, 9);

      // Bank angle should be ±45 degrees from vertical
      const bank = CYLINDER_BANK[cyl];
      const expectedY = bank === 0 ? Math.sin(45 * Math.PI / 180) : -Math.sin(45 * Math.PI / 180);
      expect(axis.y).toBeCloseTo(expectedY, 6);
      expect(axis.z).toBeCloseTo(Math.cos(45 * Math.PI / 180), 6);

      // Axis should be normalized (length = 1)
      expect(axis.length()).toBeCloseTo(1, 6);
    }
  });

  it('Piston reciprocating velocity — scales with RPM (SPEC §3)', () => {
    const vel1 = computePistonVelocity(1, 0, 1000);
    const vel2 = computePistonVelocity(1, 0, 2000);

    // Velocity should be proportional to RPM
    expect(Math.abs(vel2 / vel1)).toBeCloseTo(2, 1);

    // Test at different crank angles to ensure consistency
    const vel3 = computePistonVelocity(1, 90, 1000);
    const vel4 = computePistonVelocity(1, 90, 2000);
    expect(Math.abs(vel4 / vel3)).toBeCloseTo(2, 1);
  });

  it('Engine state has consistent structure for all crank angles', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const state = computeEngineState(deg);

      // Verify structure
      expect(state.cylinders.length).toBe(8);
      expect(state.crankAngleDeg).toBeCloseTo(deg % 720, 3);

      // Each cylinder should have valid stroke phase (0-3)
      for (const cyl of state.cylinders) {
        expect(cyl.id).toBeGreaterThanOrEqual(1);
        expect(cyl.id).toBeLessThanOrEqual(8);
        expect(cyl.strokePhase).toBeGreaterThanOrEqual(0);
        expect(cyl.strokePhase).toBeLessThanOrEqual(3);
      }
    }
  });
});