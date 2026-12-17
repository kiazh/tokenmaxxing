import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  ENGINE_SPECS,
  computeCylinderKinematics,
  computePistonPosition,
  computeRodTransform,
  getCurrentFiringCylinder,
} from "../src/core/EngineKinematics";
import { getStrokeState } from "../src/core/FourStrokeCycle";

const cyls = computeCylinderKinematics();
const R = ENGINE_SPECS.crankRadiusMm;
const L = ENGINE_SPECS.rodLengthMm;

describe("V8 cross-plane crank structure", () => {
  it("has 8 cylinders in two banks of 4", () => {
    expect(cyls.length).toBe(8);
    const bankA = cyls.filter((c) => c.bank === "A");
    const bankB = cyls.filter((c) => c.bank === "B");
    expect(bankA.length).toBe(4);
    expect(bankB.length).toBe(4);
  });

  it("bank A contains cylinders 1,3,5,7 and bank B contains 2,4,6,8", () => {
    const a = cyls.filter((c) => c.bank === "A").map((c) => c.index).sort();
    const b = cyls.filter((c) => c.bank === "B").map((c) => c.index).sort();
    expect(a).toEqual([1, 3, 5, 7]);
    expect(b).toEqual([2, 4, 6, 8]);
  });

  it("firing order is 1 -> 8 -> 4 -> 3 -> 6 -> 5 -> 7 -> 2", () => {
    expect([...ENGINE_SPECS.firingOrder]).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);
  });

  it("each cylinder's crank pin phase aligns with its bank axis for TDC", () => {
    // Bank A axis angle in XY plane is 45 deg; bank B is 135 deg.
    // For TDC, the crank pin phase must equal the axis angle.
    for (const c of cyls) {
      const psi = c.bank === "A" ? 45 : 135;
      // The effective crank angle at which this cylinder is at TDC:
      // firingAngle + phaseOffset should align pin with axis.
      const expectedPhase = ((psi - c.firingAngleDeg) % 360 + 360) % 360;
      expect(c.crankPhaseDeg).toBeCloseTo(expectedPhase, 6);
    }
  });

  it("crank pins are at 90-degree phases (cross-plane)", () => {
    // Each crank pin index is shared by two cylinders. Verify the pin
    // phases differ by 90 degrees between distinct pins.
    const pinPhases = new Map<number, number>();
    for (const c of cyls) {
      pinPhases.set(c.crankPinIndex, c.crankPhaseDeg);
    }
    const phases = Array.from(pinPhases.values());
    // Distinct pins should be separated by 90 deg multiples
    for (let i = 0; i < phases.length; i++) {
      for (let j = i + 1; j < phases.length; j++) {
        const diff = Math.abs(phases[i] - phases[j]) % 360;
        expect(diff === 0 || diff === 90 || diff === 180 || diff === 270).toBe(true);
      }
    }
  });
});

describe("Piston kinematics (slider-crank)", () => {
  it("Condition 1: every piston stays on its cylinder center axis", () => {
    // The piston pin world position must lie on the line through the crank
    // center in direction u (the cylinder axis). We verify by checking that
    // the perpendicular component of the pin position is zero.
    for (const c of cyls) {
      for (let deg = 0; deg < 720; deg += 1) {
        const { pinWorld } = computePistonPosition(
          (deg * Math.PI) / 180,
          c,
          R,
          L
        );
        // Decompose into axial and perpendicular components
        const axial = pinWorld.dot(c.axis);
        const perp = pinWorld.dot(c.perp);
        // The pin should have only an axial component (on the cylinder axis)
        expect(Math.abs(perp)).toBeLessThan(0.001);
      }
    }
  });

  it("Condition 3: center-to-center rod length stays constant during rotation", () => {
    for (const c of cyls) {
      for (let deg = 0; deg < 720; deg += 1) {
        const phi = (deg * Math.PI) / 180 + (c.crankPhaseDeg * Math.PI) / 180;
        const crankPin = new THREE.Vector3(R * Math.cos(phi), R * Math.sin(phi), c.rodZOffset);
        const { pinWorld } = computePistonPosition((deg * Math.PI) / 180, c, R, L);

        const dist = crankPin.distanceTo(pinWorld);
        expect(dist).toBeCloseTo(L, 4);
      }
    }
  });

  it("Condition 2: both rod ends connect exactly to the real pin centers", () => {
    for (const c of cyls) {
      for (let deg = 0; deg < 720; deg += 1) {
        const phi = (deg * Math.PI) / 180 + (c.crankPhaseDeg * Math.PI) / 180;
        const crankPin = new THREE.Vector3(R * Math.cos(phi), R * Math.sin(phi), c.rodZOffset);
        const { pinWorld } = computePistonPosition((deg * Math.PI) / 180, c, R, L);

        const { position, quaternion } = computeRodTransform(crankPin, pinWorld);

        // Rod midpoint should be exactly between the two pin centers
        const midExpected = crankPin.clone().add(pinWorld).multiplyScalar(0.5);
        expect(position.distanceTo(midExpected)).toBeLessThan(0.001);

        // The rod's local +Y axis should point from big end to small end
        const dir = pinWorld.clone().sub(crankPin).normalize();
        const rodAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
        expect(rodAxis.distanceTo(dir)).toBeLessThan(0.001);
      }
    }
  });

  it("piston position is maximum (TDC) at the cylinder's firing angle", () => {
    for (const c of cyls) {
      // At the firing angle, the piston should be near TDC (axial position high)
      const atFiring = computePistonPosition(
        (c.firingAngleDeg * Math.PI) / 180,
        c,
        R,
        L
      );
      // Compare with a random angle to confirm firing angle gives higher position
      const other = computePistonPosition(
        ((c.firingAngleDeg + 45) * Math.PI) / 180,
        c,
        R,
        L
      );
      expect(atFiring.s).toBeGreaterThan(other.s);
    }
  });
});

describe("Four-stroke cycle", () => {
  it("Condition 5: each cylinder performs exactly one power stroke during 720 degrees", () => {
    for (const c of cyls) {
      let powerCount = 0;
      for (let deg = 0; deg < 720; deg += 1) {
        const stroke = getStrokeState(c, deg);
        if (stroke === "power") powerCount++;
      }
      expect(powerCount).toBe(180); // one full power stroke (180 deg) per cycle
    }
  });

  it("Condition 6: firing intervals match the actual TDC of the crank mechanism", () => {
    // Firing order positions are spaced by 90 degrees
    const order = ENGINE_SPECS.firingOrder;
    for (let i = 0; i < order.length - 1; i++) {
      const a = cyls.find((c) => c.index === order[i])!;
      const b = cyls.find((c) => c.index === order[i + 1])!;
      const interval = (b.firingAngleDeg - a.firingAngleDeg + 720) % 720;
      expect(interval).toBe(90);
    }
  });

  it("getCurrentFiringCylinder returns the cylinder firing next in order", () => {
    // At crank angle 0, cylinder 1 should be firing (its firing angle is 0)
    expect(getCurrentFiringCylinder(0, cyls)).toBe(1);
    // At 90 deg, cylinder 8 fires
    expect(getCurrentFiringCylinder(90, cyls)).toBe(8);
    // At 180 deg, cylinder 4
    expect(getCurrentFiringCylinder(180, cyls)).toBe(4);
  });

  it("camshaft rotates at exactly half crank speed", () => {
    const ratio = ENGINE_SPECS.camshaftRatio;
    expect(ratio).toBe(0.5);
  });
});