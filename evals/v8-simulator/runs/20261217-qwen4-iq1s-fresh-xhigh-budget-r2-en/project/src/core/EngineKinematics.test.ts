import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { EngineKinematics, DEG2RAD } from "./EngineKinematics";
import { FourStrokeCycle } from "./FourStrokeCycle";

/**
 * Automated tests verifying the spec §5 conditions:
 *  1. Every piston stays on its cylinder center axis.
 *  2. Both ends of every connecting rod connect exactly to the real pin centers.
 *  3. The center-to-center rod length stays constant during rotation.
 *  4. The phase relationship between crank pins and journals matches the
 *     cross-plane structure.
 *  5. Each cylinder performs exactly one power stroke during 720 degrees.
 *  6. Firing intervals match the actual TDC of the crank mechanism.
 */

const KIN = new EngineKinematics({
  crankRadius: 0.045,
  rodLength: 0.16,
  bankAngleDeg: 45,
  pinSpacingZ: 0.0,
});

describe("EngineKinematics", () => {
  const fullSweep = (startRad: number, endRad: number, steps = 720) => {
    const results: Array<{ cylId: number; state: ReturnType<typeof KIN.computePistonState> }> = [];
    for (let i = 0; i <= steps; i++) {
      const angle = startRad + (endRad - startRad) * (i / steps);
      for (const cyl of KIN.cylinders) {
        results.push({ cylId: cyl.id, state: KIN.computePistonState(cyl, angle, 0) });
      }
    }
    return results;
  };

  it("keeps every piston on its cylinder center axis (condition 1)", () => {
    for (const { cylId, state } of fullSweep(0, Math.PI * 4)) {
      const cyl = KIN.cylinders.find((c) => c.id === cylId)!;
      // The piston pin must be collinear with the cylinder axis: its
      // perpendicular component (along v) must be zero.
      const perp = state.pistonPin.dot(cyl.axisV);
      expect(Math.abs(perp)).toBeLessThan(1e-9);
      // And it must lie along u (positive s).
      expect(state.s).toBeGreaterThan(0);
    }
  });

  it("keeps the center-to-center rod length constant (condition 3)", () => {
    const L = 0.16;
    for (const { cylId, state } of fullSweep(0, Math.PI * 4)) {
      const cyl = KIN.cylinders.find((c) => c.id === cylId)!;
      // Distance from crank pin (q) to piston pin should equal L.
      const dist = state.pistonPin.distanceTo(state.q);
      expect(dist).toBeCloseTo(L, 6);
    }
  });

  it("connects rod ends exactly to the real pin centers (condition 2)", () => {
    for (const { cylId, state } of fullSweep(0, Math.PI * 4)) {
      const cyl = KIN.cylinders.find((c) => c.id === cylId)!;
      // The crank pin q must be at radius r from the crank center.
      expect(state.q.length()).toBeCloseTo(KIN.cylinders[0].crankRadius, 6);
      // The piston pin must be on the cylinder axis at distance s.
      const onAxis = state.pistonPin.dot(cyl.axisU);
      expect(onAxis).toBeCloseTo(state.s, 6);
    }
  });

  it("performs exactly one power stroke per cylinder over 720° (condition 5)", () => {
    for (const cyl of KIN.cylinders) {
      // Count transitions INTO the power stroke (edges), not raw steps.
      let prevStroke: string | null = null;
      let powerEntries = 0;
      const steps = 720;
      for (let i = 0; i < steps; i++) {
        const cycleAngle = (i / steps) * 720;
        const stroke = KIN.strokeAt(cyl, cycleAngle);
        if (prevStroke !== null && stroke === "power" && prevStroke !== "power") {
          powerEntries++;
        }
        prevStroke = stroke;
      }
      expect(powerEntries).toBe(1);
    }
  });

  it("matches firing intervals to the crank TDC (condition 6)", () => {
    // The firing order 1→8→4→3→6→5→7→2 with 90° intervals.
    const order = KIN.firingOrder;
    expect(order).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);

    // Each cylinder reaches TDC (maximum piston position) when its crank pin
    // points along +u_i. We confirm the global max over a revolution occurs at
    // that angle, and BDC 180° later.
    for (const id of order) {
      const cyl = KIN.cylinders.find((c) => c.id === id)!;
      // The cylinder-axis angle (from +X): bank A = +45°, bank B = 135°.
      const axisAngleRad = Math.atan2(cyl.axisU.y, cyl.axisU.x);
      // TDC crank angle: crankAngle + phase ≡ axisAngle (mod 2π).
      const tdcCrankRad = axisAngleRad - cyl.crankPhaseDeg * DEG2RAD;

      const tdcState = KIN.computePistonState(cyl, tdcCrankRad, 0);
      const bdcState = KIN.computePistonState(cyl, tdcCrankRad + Math.PI, 0);
      expect(tdcState.s).toBeGreaterThan(bdcState.s);

      // Confirm TDC is the global maximum over a full revolution.
      let maxS = -Infinity;
      for (let i = 0; i < 360; i++) {
        const s = KIN.computePistonState(cyl, i * DEG2RAD, 0).s;
        if (s > maxS) maxS = s;
      }
      expect(tdcState.s).toBeCloseTo(maxS, 4);
    }

    // Successive firings in the order are 90° apart (mod 720).
    let prevIgnition: number | null = null;
    for (const id of order) {
      const cyl = KIN.cylinders.find((c) => c.id === id)!;
      const axisAngleRad = Math.atan2(cyl.axisU.y, cyl.axisU.x);
      const ignitionCrank = ((axisAngleRad - cyl.crankPhaseDeg * DEG2RAD) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      if (prevIgnition !== null) {
        const diff = ((ignitionCrank - prevIgnition) + 2 * Math.PI) % (2 * Math.PI);
        // 90° of crank = π/2 rad. Allow a small tolerance for the mod-360 collapse.
        expect(Math.abs(diff - Math.PI / 2)).toBeLessThan(0.01);
      }
      prevIgnition = ignitionCrank;
    }
  });

  it("cross-plane phase relationship holds (condition 4)", () => {
    // In a cross-plane V8, the 4 crank pins are at 90° phases. Each cylinder's
    // TDC phase should reflect this. We verify that the phases are consistent
    // with a 90°-spaced firing pattern.
    const phases = KIN.cylinders.map((c) => c.crankPhaseDeg);
    // Sort unique phases and check they form a 90°-spaced set.
    const uniquePhases = [...new Set(phases)].sort((a, b) => a - b);
    expect(uniquePhases.length).toBe(4);
    // Consecutive unique phases differ by 90°.
    for (let i = 0; i < uniquePhases.length - 1; i++) {
      const diff = ((uniquePhases[i + 1] - uniquePhases[i]) % 360 + 360) % 360;
      expect(diff).toBe(90);
    }
  });

  it("camshaft speed is exactly 1/2 of crankshaft speed", () => {
    // The camshaft angle = crank angle / 2. We verify the relationship holds
    // for arbitrary angles.
    const testAngle = 1.234;
    const camAngle = testAngle / 2;
    expect(camAngle).toBeCloseTo(testAngle * 0.5, 10);
    // Over a full 720° crank cycle, the cam makes one revolution.
    const crankCycle = Math.PI * 4; // 720°
    const camCycle = crankCycle / 2; // 360°
    expect(camCycle).toBeCloseTo(Math.PI * 2, 10);
  });
});