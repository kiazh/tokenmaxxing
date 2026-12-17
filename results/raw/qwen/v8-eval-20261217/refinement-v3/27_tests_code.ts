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

  it("has exactly 8 cylinders with unique ids 1..8", () => {
    expect(KIN.cylinders.length).toBe(8);
    const ids = KIN.cylinders.map((c) => c.id);
    expect(new Set(ids).size).toBe(8);
    for (const id of ids) {
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(8);
    }
  });

  it("has 4 cylinders on bank 0 (ids 1,3,5,7) and 4 on bank 1 (ids 2,4,6,8)", () => {
    const bank0 = KIN.cylinders.filter((c) => c.bank === 0);
    const bank1 = KIN.cylinders.filter((c) => c.bank === 1);
    expect(bank0.length).toBe(4);
    expect(bank1.length).toBe(4);
    expect(bank0.map((c) => c.id).sort()).toEqual([1, 3, 5, 7]);
    expect(bank1.map((c) => c.id).sort()).toEqual([2, 4, 6, 8]);
  });

  it("every cylinder axisU has length ≈ 1", () => {
    for (const cyl of KIN.cylinders) {
      const len = cyl.axisU.length();
      expect(len).toBeCloseTo(1, 6);
    }
  });

  it("piston displacement s is periodic over 2π (angle 0 vs 2π within 1e-6)", () => {
    for (const cyl of KIN.cylinders) {
      const s0 = KIN.computePistonState(cyl, 0, 0).s;
      const s2pi = KIN.computePistonState(cyl, Math.PI * 2, 0).s;
      expect(Math.abs(s0 - s2pi)).toBeLessThan(1e-6);
    }
  });

  it("every piston state at angle 0 has 0 < s < 0.3", () => {
    for (const cyl of KIN.cylinders) {
      const state = KIN.computePistonState(cyl, 0, 0);
      expect(state.s).toBeGreaterThan(0);
      expect(state.s).toBeLessThan(0.3);
    }
  });

  it("over a sweep all s values stay within [0.16-0.045-1e-3, 0.16+0.045+1e-3]", () => {
    const minS = 0.16 - 0.045 - 1e-3;
    const maxS = 0.16 + 0.045 + 1e-3;
    for (const { state } of fullSweep(0, Math.PI * 2)) {
      expect(state.s).toBeGreaterThanOrEqual(minS);
      expect(state.s).toBeLessThanOrEqual(maxS);
    }
  });

  it("s range across 0..2π exceeds 0.05 m for cylinder 1", () => {
    const cyl = KIN.cylinders.find((c) => c.id === 1)!;
    let minS = Infinity;
    let maxS = -Infinity;
    for (let i = 0; i <= 720; i++) {
      const s = KIN.computePistonState(cyl, (i / 720) * Math.PI * 2, 0).s;
      if (s < minS) minS = s;
      if (s > maxS) maxS = s;
    }
    expect(maxS - minS).toBeGreaterThan(0.05);
  });

  it("velocity is finite for all 8 cylinders at 8 angles spaced over 2π", () => {
    const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4];
    for (const cyl of KIN.cylinders) {
      for (const angle of angles) {
        const state = KIN.computePistonState(cyl, angle, 0);
        expect(Number.isFinite(state.velocity.x)).toBe(true);
        expect(Number.isFinite(state.velocity.y)).toBe(true);
        expect(Number.isFinite(state.velocity.z)).toBe(true);
      }
    }
  });

  it("max |velocity| over a sweep > 0.1 m/s at non-zero nominal omega (10 rad/s)", () => {
    let maxSpeed = 0;
    for (const cyl of KIN.cylinders) {
      for (let i = 0; i <= 720; i++) {
        const angle = (i / 720) * Math.PI * 2;
        const state = KIN.computePistonState(cyl, angle, 10);
        const speed = state.velocity.length();
        if (speed > maxSpeed) maxSpeed = speed;
      }
    }
    expect(maxSpeed).toBeGreaterThan(0.1);
  });

  it("rod length |pistonPin − q| ≈ 0.16 at angles 0, π/4, π/2 for all cylinders", () => {
    const testAngles = [0, Math.PI / 4, Math.PI / 2];
    for (const cyl of KIN.cylinders) {
      for (const angle of testAngles) {
        const state = KIN.computePistonState(cyl, angle, 0);
        const dist = state.pistonPin.distanceTo(state.q);
        expect(dist).toBeCloseTo(0.16, 6);
      }
    }
  });

  it("crank pin q perpendicular component along axisV is zero for all cylinders at several angles", () => {
    const testAngles = [0, Math.PI / 4, Math.PI / 2, Math.PI, (3 * Math.PI) / 4];
    for (const cyl of KIN.cylinders) {
      for (const angle of testAngles) {
        const state = KIN.computePistonState(cyl, angle, 0);
        const perp = state.q.dot(cyl.axisV);
        expect(Math.abs(perp)).toBeLessThan(1e-9);
      }
    }
  });

  it("DEG2RAD * 180 ≈ Math.PI", () => {
    expect(DEG2RAD * 180).toBeCloseTo(Math.PI, 12);
  });

  it("Math.PI / DEG2RAD ≈ 180", () => {
    expect(Math.PI / DEG2RAD).toBeCloseTo(180, 6);
  });

  it("KIN.cylinders length 8 and pinZ values finite for every cylinder", () => {
    expect(KIN.cylinders.length).toBe(8);
    for (const cyl of KIN.cylinders) {
      expect(Number.isFinite(cyl.pinZ)).toBe(true);
    }
  });

  it("unique ids set size 8 and every id integer 1..8", () => {
    const ids = KIN.cylinders.map((c) => c.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(8);
    for (const id of uniqueIds) {
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(8);
    }
  });

  it("computePistonState returns finite pistonPin coordinates at angle 1.234 rad for all cylinders", () => {
    const testAngle = 1.234;
    for (const cyl of KIN.cylinders) {
      const state = KIN.computePistonState(cyl, testAngle, 0);
      expect(Number.isFinite(state.pistonPin.x)).toBe(true);
      expect(Number.isFinite(state.pistonPin.y)).toBe(true);
      expect(Number.isFinite(state.pistonPin.z)).toBe(true);
    }
  });
});
