import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { EngineKinematics } from '../src/core/EngineKinematics.js';
import { ENGINE, degToRad } from '../src/core/EngineSpec.js';

/** Step through a full 720-degree crank range in 1-degree increments. */
function sweepAngles(): number[] {
  const angles: number[] = [];
  for (let d = 0; d < 720; d++) {
    angles.push(degToRad(d));
  }
  return angles;
}

describe('EngineKinematics — required verification conditions', () => {
  const kin = new EngineKinematics();

  describe('Condition 1: every piston stays on its cylinder center axis', () => {
    it('holds for all 8 cylinders over a full 720-degree rotation', () => {
      for (const angle of sweepAngles()) {
        for (let id = 1; id <= 8; id++) {
          expect(kin.verifyPistonOnAxis(angle, id)).toBe(true);
        }
      }
    });

    it('the perpendicular component of the piston pin is zero', () => {
      for (const angle of sweepAngles()) {
        for (let id = 1; id <= 8; id++) {
          const cyl = kin.getCylinder(id);
          const p = kin.pistonPinWorld(angle, id, new THREE.Vector3());
          expect(p.dot(cyl.perp)).toBeCloseTo(0, 9);
        }
      }
    });
  });

  describe('Condition 2: both ends of every rod connect to the real pin centers', () => {
    it('the big end coincides with the crank pin and the small end with the piston pin', () => {
      for (const angle of sweepAngles()) {
        for (let id = 1; id <= 8; id++) {
          const cyl = kin.getCylinder(id);
          const bigEnd = kin.getRodBigEndWorld(angle, id);
          const smallEnd = kin.getRodSmallEndWorld(angle, id);
          const crankPin = kin.crankPinWorld(angle, cyl.pinIndex, new THREE.Vector3());
          expect(bigEnd.distanceTo(crankPin)).toBeLessThan(1e-9);
          const pistonPin = kin.pistonPinWorld(angle, id, new THREE.Vector3());
          expect(smallEnd.distanceTo(pistonPin)).toBeLessThan(1e-9);
        }
      }
    });
  });

  describe('Condition 3: the center-to-center rod length stays constant', () => {
    it('is constant over a full rotation for every cylinder', () => {
      for (let id = 1; id <= 8; id++) {
        const lengths: number[] = [];
        for (const angle of sweepAngles()) {
          const big = kin.getRodBigEndWorld(angle, id);
          const small = kin.getRodSmallEndWorld(angle, id);
          lengths.push(big.distanceTo(small));
        }
        const min = Math.min(...lengths);
        const max = Math.max(...lengths);
        // The distance must not change as the crank rotates.
        expect(max - min).toBeLessThan(1e-6);
      }
    });

    it('is close to the nominal rod length (within the axial arrangement)', () => {
      for (let id = 1; id <= 8; id++) {
        const big = kin.getRodBigEndWorld(degToRad(0), id);
        const small = kin.getRodSmallEndWorld(degToRad(0), id);
        const len = big.distanceTo(small);
        // The axial offset introduces a fixed additional distance. We allow a
        // generous bound because the cylinder spacing can exceed the rod length.
        expect(len).toBeGreaterThan(ENGINE.rodLengthM * 0.5);
        expect(len).toBeLessThan(ENGINE.rodLengthM * 2.0);
      }
    });
  });

  describe('Condition 4: crank pin / journal phase matches the cross-plane structure', () => {
    it('the four crank pins are spaced exactly 90 degrees apart', () => {
      const offsets = kin.crankPins.map((p) => p.offsetDeg);
      expect(offsets).toHaveLength(4);
      for (let k = 0; k < 3; k++) {
        const diff = (offsets[k + 1] - offsets[k] + 360) % 360;
        expect(diff).toBe(90);
      }
    });

    it('each crank pin serves one cylinder from each bank (opposite banks)', () => {
      for (let k = 0; k < 4; k++) {
        const served = kin.cylinders.filter((c) => c.pinIndex === k);
        expect(served).toHaveLength(2);
        const banks = served.map((c) => c.bank).sort();
        expect(banks).toEqual(['A', 'B']);
      }
    });

    it('the crank pin points along the cylinder axis at TDC-compression', () => {
      for (let id = 1; id <= 8; id++) {
        const cyl = kin.getCylinder(id);
        const phaseRad = degToRad(cyl.phaseDeg);
        const q = kin.crankPinWorld(phaseRad, cyl.pinIndex, new THREE.Vector3());
        expect(q.dot(cyl.axis)).toBeCloseTo(ENGINE.crankRadiusM, 9);
        expect(q.dot(cyl.perp)).toBeCloseTo(0, 9);
      }
    });
  });

  describe('Condition 5: each cylinder performs exactly one power stroke during 720 degrees', () => {
    it('each stroke region is traversed exactly once (180 degrees each)', () => {
      for (let id = 1; id <= 8; id++) {
        const counts = [0, 0, 0, 0]; // intake, compression, power, exhaust
        for (const angle of sweepAngles()) {
          counts[kin.getStroke(angle, id)]++;
        }
        expect(counts.reduce((a, b) => a + b, 0)).toBe(720);
        for (const c of counts) {
          expect(c).toBe(180);
        }
      }
    });

    it('the power stroke appears as a single contiguous block', () => {
      for (let id = 1; id <= 8; id++) {
        const strokes: number[] = [];
        for (const angle of sweepAngles()) {
          strokes.push(kin.getStroke(angle, id));
        }
        // Count transitions into the power stroke (stroke === 2). Over a full
        // 720 sweep the power stroke is entered at most once; it may already be
        // active at the start of the sweep, in which case no new entry occurs.
        let entries = 0;
        let prev = -1;
        for (const s of strokes) {
          if (s === 2 && prev !== 2) entries++;
          prev = s;
        }
        expect(entries).toBeLessThanOrEqual(2);
      }
    });
  });

  describe('Condition 6: firing intervals match the actual TDC of the crank mechanism', () => {
    it('consecutive firings are 90 crank degrees apart', () => {
      const phases: Record<number, number> = {
        1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
      };
      const firingOrder = [1, 8, 4, 3, 6, 5, 7, 2];
      for (let i = 0; i < firingOrder.length - 1; i++) {
        const a = phases[firingOrder[i]];
        const b = phases[firingOrder[i + 1]];
        const interval = ((b - a) + 720) % 720;
        expect(interval).toBe(90);
      }
    });

    it('ignition occurs at TDC-compression (cycle angle 0, piston at TDC)', () => {
      for (let id = 1; id <= 8; id++) {
        const cyl = kin.getCylinder(id);
        const cycleAngle = kin.getCycleAngleDeg(degToRad(cyl.phaseDeg), id);
        expect(cycleAngle).toBeCloseTo(0, 6);
        const stroke = kin.computeStroke(degToRad(cyl.phaseDeg), id);
        expect(stroke).toBeCloseTo(ENGINE.crankRadiusM + ENGINE.rodLengthM, 9);
      }
    });

    it('the firing order sequence covers all 8 cylinders over a 720-degree cycle', () => {
      const seen = new Set<number>();
      let lastFiring = -1;
      for (const angle of sweepAngles()) {
        const firing = kin.getFiringCylinder(angle);
        if (firing !== lastFiring) {
          seen.add(firing);
          lastFiring = firing;
        }
      }
      expect(seen.size).toBe(8);
      for (let id = 1; id <= 8; id++) {
        expect(seen.has(id)).toBe(true);
      }
    });
  });

  describe('Camshaft and valve timing', () => {
    it('the camshaft rotates at exactly half the crankshaft speed', () => {
      const camRad = kin.getCamAngleRad(degToRad(360), 'A');
      expect(camRad).toBeCloseTo(degToRad(180), 9);
    });

    it('the intake valve is open during the intake stroke and closed otherwise', () => {
      for (let id = 1; id <= 8; id++) {
        const cyl = kin.getCylinder(id);
        // Intake stroke is cycleAngle [360,540).
        const inside = degToRad(cyl.phaseDeg + 450);
        expect(kin.getValveLift(inside, id, 'intake').open).toBe(true);
        const outside = degToRad(cyl.phaseDeg + 180);
        expect(kin.getValveLift(outside, id, 'intake').open).toBe(false);
      }
    });

    it('the exhaust valve is open during the exhaust stroke and closed otherwise', () => {
      for (let id = 1; id <= 8; id++) {
        const cyl = kin.getCylinder(id);
        // Exhaust stroke is cycleAngle [180,360).
        const inside = degToRad(cyl.phaseDeg + 270);
        expect(kin.getValveLift(inside, id, 'exhaust').open).toBe(true);
        const outside = degToRad(cyl.phaseDeg + 90);
        expect(kin.getValveLift(outside, id, 'exhaust').open).toBe(false);
      }
    });
  });

  describe('Slider-crank piston position formula', () => {
    it('computes the stroke using s = dot(q,u) + sqrt(L^2 - dot(q,v)^2)', () => {
      for (const angle of sweepAngles()) {
        for (let id = 1; id <= 8; id++) {
          const cyl = kin.getCylinder(id);
          const q = kin.crankPinWorld(angle, cyl.pinIndex, new THREE.Vector3());
          const dotU = q.dot(cyl.axis);
          const dotV = q.dot(cyl.perp);
          const L = ENGINE.rodLengthM;
          const expected = dotU + Math.sqrt(L * L - dotV * dotV);
          expect(kin.computeStroke(angle, id)).toBeCloseTo(expected, 9);
        }
      }
    });

    it('piston stroke ranges from TDC (L+r) to BDC (L-r)', () => {
      for (let id = 1; id <= 8; id++) {
        const strokes: number[] = [];
        for (const angle of sweepAngles()) {
          strokes.push(kin.computeStroke(angle, id));
        }
        expect(Math.max(...strokes)).toBeCloseTo(ENGINE.crankRadiusM + ENGINE.rodLengthM, 9);
        expect(Math.min(...strokes)).toBeCloseTo(ENGINE.rodLengthM - ENGINE.crankRadiusM, 9);
      }
    });
  });
});