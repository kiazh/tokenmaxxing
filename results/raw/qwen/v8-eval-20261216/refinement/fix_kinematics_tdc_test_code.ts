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
  getCylinderTdcCrankAngle,
  computePistonVelocity,
  getCurrentFiringCylinder,
  computeCylinderState,
  CYLINDER_PIN_MAP,
  CYLINDER_BANK,
  FIRING_ORDER,
  ENGINE_GEOMETRY,
  CYLINDER_FIRING_CYCLE_ANGLE,
} from './EngineKinematics';

describe('V8 engine kinematics verification (SPEC §5)', () => {
  it('verifyKinematics — all required checks pass', () => {
    const result = verifyKinematics();
    expect(result.ok).toBe(true);
    for (const check of result.checks) {
      expect(check.pass).toBe(true);
    }
  });

  it('Cylinder axes lie in Y-Z plane (x=0) and banks are ±45 degrees from vertical Z', () => {
    const sin45 = Math.sin(45 * Math.PI / 180);
    const cos45 = Math.cos(45 * Math.PI / 180);

    for (let cyl = 1; cyl <= 8; cyl++) {
      const axis = getCylinderAxis(cyl);
      const bank = CYLINDER_BANK[cyl];

      // All cylinder axes should lie in Y-Z plane (x component = 0)
      expect(Math.abs(axis.x)).toBeCloseTo(0, 9);

      // Bank angle should be ±45 degrees from vertical Z
      // u_bank0 = (0, +sin45, cos45), u_bank1 = (0, -sin45, cos45)
      const expectedY = bank === 0 ? sin45 : -sin45;
      expect(axis.y).toBeCloseTo(expectedY, 6);
      expect(axis.z).toBeCloseTo(cos45, 6);

      // Axis should be normalized (length = 1)
      expect(axis.length()).toBeCloseTo(1, 6);
    }
  });

  it('Piston pin lies on cylinder axis: perpendicular distance 0 and axial coordinate s between L-r and L+r', () => {
    const r = ENGINE_GEOMETRY.crankRadius;
    const L = ENGINE_GEOMETRY.rodLength;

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

        // Axial projection s should be between L-r and L+r
        const axialProj = pinPos.dot(axis);
        expect(axialProj).toBeGreaterThanOrEqual(L - r - 1e-6);
        expect(axialProj).toBeLessThanOrEqual(L + r + 1e-6);
      }
    }
  });

  it('Rod length |pinPos - q| equals rodLength within 1e-6 for all 8 cylinders and all 720 degrees', () => {
    const r = ENGINE_GEOMETRY.crankRadius;
    const L = ENGINE_GEOMETRY.rodLength;

    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos } = computePistonPinPosition(cyl, deg);

        // Crank pin position at current phase
        const totalPhase = ((CYLINDER_PIN_MAP[cyl] + deg) % 360 + 360) % 360;
        const phaseRad = (totalPhase * Math.PI) / 180;
        const q = new Vector3(0, r * Math.sin(phaseRad), r * Math.cos(phaseRad));

        // Rod length must equal ENGINE_GEOMETRY.rodLength within tolerance
        const rodLen = pinPos.distanceTo(q);
        expect(rodLen).toBeCloseTo(L, 6);
      }
    }
  });

  it('CYLINDER_PIN_MAP has 4 unique phases spaced 90 degrees apart (values 45,135,225,315)', () => {
    const pinPhases = new Set(Object.values(CYLINDER_PIN_MAP));
    expect(pinPhases.size).toBe(4);

    // Verify specific phase values
    expect(pinPhases.has(45)).toBe(true);
    expect(pinPhases.has(135)).toBe(true);
    expect(pinPhases.has(225)).toBe(true);
    expect(pinPhases.has(315)).toBe(true);

    // Verify phases are spaced exactly 90 degrees apart
    const sortedPhases = Array.from(pinPhases).sort((a, b) => a - b);
    for (let i = 1; i < sortedPhases.length; i++) {
      const spacing = (sortedPhases[i] - sortedPhases[i - 1] + 360) % 360;
      expect(spacing).toBe(90);
    }

    // Each phase should be shared by exactly 2 cylinders
    const pinCounts = new Map<number, number>();
    for (const [cyl, phase] of Object.entries(CYLINDER_PIN_MAP)) {
      pinCounts.set(phase, (pinCounts.get(phase) ?? 0) + 1);
    }
    for (const count of pinCounts.values()) {
      expect(count).toBe(2);
    }

    // Each phase should have exactly one odd (bank0) and one even (bank1) cylinder
    for (const [phase, cylinders] of Object.entries(CYLINDER_PIN_MAP)) {
      const cylIds = Object.keys(CYLINDER_PIN_MAP)
        .filter(k => CYLINDER_PIN_MAP[k] === phase)
        .map(Number);
      
      expect(cylIds.length).toBe(2);
      
      const hasOdd = cylIds.some(c => c % 2 === 1);
      const hasEven = cylIds.some(c => c % 2 === 0);
      
      expect(hasOdd).toBe(true);
      expect(hasEven).toBe(true);
    }

    // Verify bank assignment: odd cylinders = left bank (0), even = right bank (1)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const bank = CYLINDER_BANK[cyl];
      expect(bank).toBeDefined();
      if (cyl % 2 === 1) expect(bank).toBe(0);
      else expect(bank).toBe(1);
    }
  });

  it('For every cylinder, its firing cycle angle mod 360 equals its TDC crank angle mod 360', () => {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const tdcAngle = getCylinderTdcCrankAngle(cyl);
      const firingCycleAngle = CYLINDER_FIRING_CYCLE_ANGLE[cyl];

      // Verify firing angle mod 360 equals TDC crankAngle mod 360
      const firingMod360 = ((firingCycleAngle % 360) + 360) % 360;
      const tdcMod360 = ((tdcAngle % 360) + 360) % 360;

      expect(Math.abs(firingMod360 - tdcMod360)).toBeLessThan(1e-6);

      // At that firing crank angle, piston pin axial distance from origin is r+L (TDC)
      const { pinPos } = computePistonPinPosition(cyl, tdcAngle);
      const axis = getCylinderAxis(cyl);
      const axialDist = pinPos.dot(axis);

      expect(Math.abs(axialDist - (ENGINE_GEOMETRY.crankRadius + ENGINE_GEOMETRY.rodLength))).toBeLessThan(1e-6);

      // Piston pin is along its axis (perpendicular distance 0)
      const lengthAxis = new Vector3(1, 0, 0);
      const v = new Vector3().crossVectors(axis, lengthAxis).normalize();
      const perpDist = Math.abs(pinPos.dot(v));
      expect(perpDist).toBeCloseTo(0, 6);
    }
  });

  it('Firing order [1,8,4,3,6,5,7,2]; firing angles 0,90,180,270,360,450,540,630', () => {
    // Verify FIRING_ORDER constant matches
    expect(FIRING_ORDER).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);

    // Verify firing angles are exactly 90 degrees apart in [1,8,4,3,6,5,7,2] order
    const expectedAngles = [0, 90, 180, 270, 360, 450, 540, 630];
    
    for (let idx = 0; idx < 8; idx++) {
      const cylId = FIRING_ORDER[idx];
      const firingAngle = CYLINDER_FIRING_CYCLE_ANGLE[cylId];
      expect(firingAngle).toBe(expectedAngles[idx]);
    }

    // Verify getCurrentFiringCylinder advances through FIRING_ORDER every 90 degrees
    for (let idx = 0; idx < 8; idx++) {
      const cycleAngle = idx * 90;
      const firingCyl = getCurrentFiringCylinder(cycleAngle);
      expect(firingCyl).toBe(FIRING_ORDER[idx]);
    }
  });

  it('Each cylinder spends exactly 180 degrees in power phase (strokePhase 2) and exactly one cyclic power window per 720 degrees', () => {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const power: boolean[] = [];
      for (let deg = 0; deg < 720; deg++) {
        const state = computeEngineState(deg);
        const cylState = state.cylinders.find((c) => c.id === cyl)!;
        power.push(cylState.strokePhase === 2);
      }

      // Each cylinder spends exactly 180 degrees in the power phase.
      expect(power.filter(Boolean).length).toBe(180);

      // Cyclic false->true transition count proves exactly one power window per 720 degrees.
      let windows = 0;
      for (let deg = 0; deg < 720; deg++) {
        const prev = power[(deg + 719) % 720];
        if (power[deg] && !prev) windows++;
      }
      expect(windows).toBe(1);
    }
  });

  it('At rel=0 (firing angle) strokePhase=2 power; rel=180..360 exhaust(3); 360..540 intake(0); 540..720 compression(1)', () => {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const firingAngle = CYLINDER_FIRING_CYCLE_ANGLE[cyl];

      // Test at rel=0 (firing angle) - should be power stroke
      const stateAtFiring = computeCylinderState(cyl, firingAngle);
      expect(stateAtFiring.strokePhase).toBe(2); // power

      // Test at rel=180 - should be exhaust
      const stateAtExhaustStart = computeCylinderState(cyl, firingAngle + 180);
      expect(stateAtExhaustStart.strokePhase).toBe(3); // exhaust

      // Test at rel=360 - should be intake
      const stateAtIntakeStart = computeCylinderState(cyl, firingAngle + 360);
      expect(stateAtIntakeStart.strokePhase).toBe(0); // intake

      // Test at rel=540 - should be compression
      const stateAtCompressionStart = computeCylinderState(cyl, firingAngle + 540);
      expect(stateAtCompressionStart.strokePhase).toBe(1); // compression
    }
  });

  it('Camshaft angle == crankAngle/2 mod 360', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const state = computeEngineState(deg);
      expect(state.camAngleDeg).toBeCloseTo((deg / 2) % 360, 3);
    }
  });

  it('Piston velocity scales with RPM and is finite; test at crankAngle=90', () => {
    // Test at crankAngle=90 (avoid zero velocity ratio at TDC)
    const vel1 = computePistonVelocity(1, 90, 1000);
    const vel2 = computePistonVelocity(1, 90, 2000);

    // Velocity should be proportional to RPM
    expect(Math.abs(vel2 / vel1)).toBeCloseTo(2, 1);

    // Test that velocity is finite
    expect(Number.isFinite(vel1)).toBe(true);
    expect(Number.isFinite(vel2)).toBe(true);

    // Test at different crank angles to ensure consistency
    const vel3 = computePistonVelocity(1, 45, 1000);
    const vel4 = computePistonVelocity(1, 45, 2000);
    expect(Math.abs(vel4 / vel3)).toBeCloseTo(2, 1);

    // Test that velocity is finite at various angles
    for (let deg = 0; deg < 720; deg += 1) {
      const vel = computePistonVelocity(1, deg, 1000);
      expect(Number.isFinite(vel)).toBe(true);
    }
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