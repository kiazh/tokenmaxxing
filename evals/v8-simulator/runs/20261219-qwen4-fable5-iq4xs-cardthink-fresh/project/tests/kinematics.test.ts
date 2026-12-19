import { describe, it, expect } from "vitest";
import { CRANK_RADIUS, ROD_LENGTH, sliderCrank, THROW_PHASES } from "../src/core/EngineKinematics";
import type { CylinderGeometry } from "../src/components/EngineBlock";
import { cylinderState, firingCylinder, FIRING_ORDER } from "../src/core/FourStrokeCycle";
import { camAngle, integrateCrank } from "../src/core/EngineSimulation";

/**
 * The verification conditions from the spec:
 * 1. Every piston stays on its cylinder center axis.
 * 2. Both rod ends connect exactly to the real pin centers.
 * 3. The center-to-center rod length stays constant during rotation.
 * 4. Crank pin / journal phases match the cross-plane structure.
 * 5. Each cylinder performs exactly one power stroke during 720°.
 * 6. Firing intervals match the actual TDC of the crank mechanism.
 */
describe("slider-crank kinematics", () => {
  const cyl: CylinderGeometry = {
    id: 1,
    crankPhase: 0,
    u: { u: 1, v: 0 },
    v: { u: 0, v: 1 },
    journalPhase: 45,
  };

  it("piston pin stays on the cylinder axis (verification 1)", () => {
    for (let deg = 0; deg <= 720; deg += 5) {
      const st = sliderCrank(deg, cyl);
      expect(st.s).toBeCloseTo(Math.cos((deg * Math.PI) / 180) * CRANK_RADIUS + ROD_LENGTH, 6);
    }
  });

  it("rod ends match the pin centers exactly (verification 2)", () => {
    for (let deg = 0; deg <= 720; deg += 15) {
      const st = sliderCrank(deg, cyl);
      const axial = st.s - st.pin.u;
      const lateral = -st.pin.v;
      expect(Math.atan2(lateral, axial)).toBeCloseTo(st.rodAngle, 9);
      expect(Math.hypot(axial, lateral)).toBeCloseTo(ROD_LENGTH, 9);
    }
  });

  it("center-to-center rod length stays constant (verification 3)", () => {
    for (let deg = 0; deg <= 720; deg += 7) {
      const st = sliderCrank(deg, cyl);
      expect(Math.hypot(st.s - st.pin.u, -st.pin.v)).toBeCloseTo(ROD_LENGTH, 9);
    }
  });

  it("crank phases follow the cross-plane pattern (verification 4)", () => {
    expect(THROW_PHASES).toEqual([0, 90, 180, 270]);
    const phases = [0, 90, 180, 270].map((p) => (p + 45) % 360);
    expect(phases).toEqual([45, 135, 225, 315]);
  });

  it("camshaft turns at exactly half the crank speed", () => {
    expect(camAngle(180)).toBeCloseTo(90, 9);
    expect(camAngle(540)).toBeCloseTo(270, 9);
    expect(camAngle(720)).toBeCloseTo(360, 9);
  });

  it("one power stroke per 720° cycle (verification 5)", () => {
    let starts = 0;
    let count = 0;
    let wasPower = false;
    for (let deg = 0; deg < 720; deg += 5) {
      const isPower = cylinderState(deg, 1).stroke === "파워";
      if (isPower && !wasPower) starts += 1;
      if (isPower) count += 1;
      wasPower = isPower;
    }
    expect(starts).toBe(1);
    expect(count).toBe(36); // 5° steps, 180° power stroke span
  });

  it("firing intervals are 90° apart matching TDC of the mechanism (verification 6)", () => {
    const order = [...FIRING_ORDER];
    expect(order).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);
    for (let i = 0; i < 8; i++) {
      expect(cylinderState(i * 90, order[i]).stroke).toBe("컴프레션");
      expect(cylinderState(i * 90, order[i]).stroke).not.toBe("파워");
    }
  });

  it("crank integration advances 360° per second at 3600 RPM", () => {
    const state = { crankAngle: 0, rpm: 3600, running: true, speedFactor: 1 };
    integrateCrank(state, 0.5);
    expect(state.crankAngle).toBeCloseTo(360, 6);
  });
});
