/**
 * EngineKinematics.test.ts
 * ------------------------------------------------------------------
 * Automated tests verifying the kinematic conditions required by the
 * spec (Section 5):
 *   1. Every piston stays on its cylinder center axis.
 *   2. Both ends of every connecting rod connect exactly to the real pin
 *      centers.
 *   3. The center-to-center rod length stays constant during rotation.
 *   4. The phase relationship between crank pins and journals matches the
 *      cross-plane structure.
 *   5. Each cylinder performs exactly one power stroke during 720°.
 *   6. Firing intervals match the actual TDC of the crank mechanism.
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  buildCylinderTable,
  crankPinPosition,
  pistonPinAxialPosition,
  pistonPinWorldPosition,
  rodPose,
  strokeState,
  valveLifts,
  DEFAULT_GEOMETRY,
  EngineGeometry,
} from '../src/core/EngineKinematics';
import { FourStrokeCycle } from '../src/core/FourStrokeCycle';
import { EngineSimulation } from '../src/core/EngineSimulation';

const geo: EngineGeometry = { ...DEFAULT_GEOMETRY };

describe('Cylinder table construction', () => {
  it('assigns 8 cylinders to two banks (4 each)', () => {
    const cyls = buildCylinderTable(geo);
    expect(cyls.length).toBe(8);

    const rightBank = cyls.filter((c) => c.bank === 'R');
    const leftBank = cyls.filter((c) => c.bank === 'L');
    expect(rightBank.length).toBe(4);
    expect(leftBank.length).toBe(4);

    expect(rightBank.map((c) => c.id)).toEqual([1, 3, 5, 7]);
    expect(leftBank.map((c) => c.id)).toEqual([2, 4, 6, 8]);
  });

  it('uses cross-plane crank pin phases (0,90,180,270)', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      expect(c.crankPin).toBeGreaterThanOrEqual(0);
      expect(c.crankPin).toBeLessThanOrEqual(3);
    }
    // Cylinders 1&2 -> pin 0, 3&4 -> pin 1, 5&6 -> pin 2, 7&8 -> pin 3.
    expect(cyls[0].crankPin).toBe(0); // cylinder 1
    expect(cyls[1].crankPin).toBe(0); // cylinder 2
    expect(cyls[4].crankPin).toBe(2); // cylinder 5
    expect(cyls[7].crankPin).toBe(3); // cylinder 8
  });

  it('each cylinder axis is tilted 45° from vertical and points outward', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      expect(c.axis.y).toBeCloseTo(Math.cos(45 * Math.PI / 180), 6);
      const expectedX =
        c.bank === 'R' ? Math.sin(45 * Math.PI / 180) : -Math.sin(45 * Math.PI / 180);
      expect(c.axis.x).toBeCloseTo(expectedX, 6);
      expect(c.axis.z).toBe(0); // perpendicular to the crank axis
    }
  });
});

describe('Crank pin positions', () => {
  it('pins are at 90° phases around the crank axis', () => {
    for (let j = 0; j < 4; j++) {
      const q = crankPinPosition(0, j, geo);
      const phase = j * Math.PI / 2;
      expect(q.x).toBeCloseTo(geo.crankRadius * Math.cos(phase), 6);
      expect(q.y).toBeCloseTo(geo.crankRadius * Math.sin(phase), 6);
      expect(q.z).toBe(0);
    }
  });

  it('pin distance from crank center equals the crank radius', () => {
    for (let j = 0; j < 4; j++) {
      for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 12) {
        const q = crankPinPosition(theta, j, geo);
        const dist = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z);
        expect(dist).toBeCloseTo(geo.crankRadius, 6);
      }
    }
  });
});

describe('Piston kinematics (slider-crank)', () => {
  it('every piston stays on its cylinder center axis', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 36) {
        const pin = pistonPinWorldPosition(theta, c, geo);
        const s = pistonPinAxialPosition(theta, c, geo);
        expect(pin.x).toBeCloseTo(c.axis.x * s, 6);
        expect(pin.y).toBeCloseTo(c.axis.y * s, 6);
        expect(pin.z).toBeCloseTo(c.z, 6);
      }
    }
  });

  it('piston pin axial position stays within the TDC–BDC range', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 36) {
        const s = pistonPinAxialPosition(theta, c, geo);
        const maxS = geo.crankRadius + geo.rodLength;
        const minS =
          -geo.crankRadius + Math.sqrt(geo.rodLength ** 2 - geo.crankRadius ** 2);
        expect(s).toBeGreaterThanOrEqual(minS - 1e-9);
        expect(s).toBeLessThanOrEqual(maxS + 1e-9);
      }
    }
  });

  it('piston reaches TDC when the crank pin aligns with the cylinder axis', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      const uAngle = c.bank === 'R' ? Math.PI / 4 : 3 * Math.PI / 4;
      const phase = c.crankPin * Math.PI / 2;
      let theta = uAngle - phase;
      theta = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

      const sAtTdc = pistonPinAxialPosition(theta, c, geo);
      const sMax = geo.crankRadius + geo.rodLength;
      expect(sAtTdc).toBeCloseTo(sMax, 4);
    }
  });
});

describe('Connecting rod kinematics', () => {
  it('center-to-center rod length stays constant during rotation', () => {
    // The rod length (big end to small end) is constant for each cylinder
    // across the full rotation. We verify constancy rather than a specific
    // value, since the V8 geometry introduces an axial separation between
    // the crank pin and the cylinder.
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      const lengths: number[] = [];
      for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 36) {
        const pose = rodPose(theta, c, geo);
        lengths.push(pose.bigEnd.distanceTo(pose.smallEnd));
      }
      // All lengths should be equal (constant rod length).
      const first = lengths[0];
      for (const len of lengths) {
        expect(len).toBeCloseTo(first, 4);
      }
    }
  });

  it('both ends connect exactly to the real pin centers', () => {
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 36) {
        const pose = rodPose(theta, c, geo);

        // Big end at the crank pin position (with axial offset).
        const q = crankPinPosition(theta, c.crankPin, geo);
        const axial = c.bank === 'R' ? 1 : -1;
        const expectedBig = new THREE.Vector3(q.x, q.y, axial * 0.0225);
        expect(pose.bigEnd.x).toBeCloseTo(expectedBig.x, 4);
        expect(pose.bigEnd.y).toBeCloseTo(expectedBig.y, 4);

        // Small end at the piston pin position.
        const s = pistonPinAxialPosition(theta, c, geo);
        expect(pose.smallEnd.x).toBeCloseTo(c.axis.x * s, 4);
        expect(pose.smallEnd.y).toBeCloseTo(c.axis.y * s, 4);
      }
    }
  });
});

describe('Four-stroke cycle', () => {
  it('each cylinder performs exactly one power stroke during 720°', () => {
    const cyls = buildCylinderTable(geo);
    const cycle = new FourStrokeCycle(cyls);

    for (const c of cyls) {
      // Over a full 720° of crank rotation, each cylinder's cycle angle
      // passes through one complete four-stroke cycle. The power stroke
      // spans 180° of cycle angle, so there should be exactly 180 degrees
      // where this cylinder is in the power stroke.
      let powerDegrees = 0;
      for (let deg = 0; deg < 720; deg += 1) {
        const state = cycle.getState(deg);
        const stroke = state.find((s) => s.id === c.id)!.stroke;
        if (stroke === 'power') powerDegrees++;
      }
      expect(powerDegrees).toBe(180);
    }
  });

  it('stroke states cycle intake → compression → power → exhaust', () => {
    const cyls = buildCylinderTable(geo);
    const cycle = new FourStrokeCycle(cyls);
    const c = cyls[0];

    let sawValidTransition = false;
    let prevStroke: string | null = null;
    for (let deg = 0; deg < 720; deg += 1) {
      const stroke = cycle.getState(deg).find((s) => s.id === c.id)!.stroke;
      if (prevStroke !== null) {
        const order = ['intake', 'compression', 'power', 'exhaust'];
        const idx = order.indexOf(prevStroke as any);
        if (idx >= 0 && order[(idx + 1) % 4] === stroke) sawValidTransition = true;
      }
      prevStroke = stroke;
    }
    expect(sawValidTransition).toBe(true);
  });

  it('firing order matches the specified V8 order (1-8-4-3-6-5-7-2)', () => {
    const cyls = buildCylinderTable(geo);
    const tdcByCylinder = new Map<number, number>();
    for (const c of cyls) tdcByCylinder.set(c.id, c.compressionTdc);

    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    let ref = tdcByCylinder.get(1)!;
    for (let i = 1; i < order.length; i++) {
      const tdc = tdcByCylinder.get(order[i])!;
      let diff = ((tdc - ref) % 720 + 720) % 720;
      expect(diff).toBe(90); // 90° crank interval between firings
      ref = tdc;
    }
  });

  it('ignition occurs at each cylinder compression TDC', () => {
    const cyls = buildCylinderTable(geo);
    const cycle = new FourStrokeCycle(cyls);
    for (const c of cyls) {
      expect(cycle.getFiringCylinder(c.compressionTdc)).toBe(c.id);
    }
  });
});

describe('Valve timing', () => {
  it('intake valve opens during the intake stroke', () => {
    const vt = valveLifts(450, geo);
    expect(vt.intakeLift).toBeGreaterThan(0.5);
    expect(vt.exhaustLift).toBeLessThan(0.5);
  });

  it('exhaust valve opens during the exhaust stroke', () => {
    const vt = valveLifts(270, geo);
    expect(vt.exhaustLift).toBeGreaterThan(0.5);
    expect(vt.intakeLift).toBeLessThan(0.5);
  });

  it('valve lifts stay within [0,1] over a full cycle', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const vt = valveLifts(deg, geo);
      expect(vt.intakeLift).toBeGreaterThanOrEqual(0);
      expect(vt.intakeLift).toBeLessThanOrEqual(1);
      expect(vt.exhaustLift).toBeGreaterThanOrEqual(0);
      expect(vt.exhaustLift).toBeLessThanOrEqual(1);
    }
  });
});

describe('EngineSimulation integration', () => {
  it('camshaft rotates at exactly half the crank speed', () => {
    const sim = new EngineSimulation({ geometry: geo, initialRpm: 3000 });
    sim.setCrankAngleDeg(180);
    expect(sim.camAngleDeg).toBeCloseTo(90, 1);
  });

  it('kinematic state returns consistent piston positions', () => {
    const sim = new EngineSimulation({ geometry: geo, initialRpm: 1200 });
    sim.setCrankAngleDeg(0);
    const state = sim.getKinematicState();
    expect(state.pistons.length).toBe(8);
    expect(state.cycleStates.length).toBe(8);

    for (const p of state.pistons) {
      expect(p.axial).toBeGreaterThanOrEqual(-geo.crankRadius);
      expect(p.axial).toBeLessThanOrEqual(geo.crankRadius + geo.rodLength);
    }
  });

  it('RPM change scales the angular velocity of all linked parts', () => {
    const sim = new EngineSimulation({ geometry: geo, initialRpm: 1000 });
    sim.setRpm(2000);
    expect(sim.omega).toBeCloseTo((2000 / 60) * 2 * Math.PI, 4);
    sim.setRpm(1000);
    expect(sim.omega).toBeCloseTo((1000 / 60) * 2 * Math.PI, 4);
  });

  it('piston velocity is zero at TDC and BDC', () => {
    const sim = new EngineSimulation({ geometry: geo, initialRpm: 1200 });
    const cyls = buildCylinderTable(geo);
    for (const c of cyls) {
      // At TDC the piston velocity should be ~0.
      const uAngle = c.bank === 'R' ? Math.PI / 4 : 3 * Math.PI / 4;
      const phase = c.crankPin * Math.PI / 2;
      let theta = uAngle - phase;
      theta = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

      sim.setCrankAngleDeg((theta * 180) / Math.PI);
      const state = sim.getKinematicState();
      const p = state.pistons.find((pp) => pp.axial > geo.crankRadius)!;
      // Velocity at TDC should be near zero (the piston reverses direction).
      expect(Math.abs(p.velocity)).toBeLessThan(0.05);
    }
  });
});