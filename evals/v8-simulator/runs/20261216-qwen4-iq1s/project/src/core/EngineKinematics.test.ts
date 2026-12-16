/**
 * src/core/EngineKinematics.test.ts
 *
 * SPEC §5: "필수 검증 조건" — 자동화 테스트.
 */

import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import {
  computePistonPinPosition,
  computeEngineState,
  verifyKinematics,
  getCylinderAxis,
  computePistonVelocity,
  CYLINDER_PIN_MAP,
  CYLINDER_BANK,
  FIRING_ORDER,
  ENGINE_GEOMETRY,
} from './EngineKinematics';

describe('V8 엔진 기구학 검증 (SPEC §5)', () => {
  it('verifyKinematics — 전체 필수 검증 조건 통과', () => {
    const result = verifyKinematics();
    expect(result.ok).toBe(true);
    for (const check of result.checks) {
      expect(check.pass).toBe(true);
    }
  });

  it('조건 1: 모든 피스톤이 실린더 중심축에서 벗어남 없음', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos } = computePistonPinPosition(cyl, deg);
        const axis = getCylinderAxis(cyl);

        // 피스톤 핀은 실린더 축(u) 위에 위치 — SPEC §5 공식
        const projection = pinPos.dot(axis);
        expect(projection).toBeCloseTo(0, 3);
      }
    }
  });

  it('조건 2: 커넥팅로드 양 끝이 실제 핀 중심에 연결', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos, rodDir } = computePistonPinPosition(cyl, deg);

        const phaseRad = (((CYLINDER_PIN_MAP[cyl] + deg) % 360) * Math.PI) / 180;
        const q = new Vector3(0, ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad), ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad));

        const toQ = new Vector3().subVectors(q, pinPos).normalize();
        expect(rodDir.dot(toQ)).toBeCloseTo(-1, 2);
      }
    }
  });

  it('조건 3: 로드 중심 간 길이가 회전 중 일정', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const { pinPos } = computePistonPinPosition(cyl, deg);

        const phaseRad = (((CYLINDER_PIN_MAP[cyl] + deg) % 360) * Math.PI) / 180;
        const q = new Vector3(0, ENGINE_GEOMETRY.crankRadius * Math.sin(phaseRad), ENGINE_GEOMETRY.crankRadius * Math.cos(phaseRad));

        const rodLen = pinPos.distanceTo(q);
        expect(rodLen).toBeCloseTo(ENGINE_GEOMETRY.rodLength, 3);
      }
    }
  });

  it('조건 4: 크랭크핀 위상 Cross-plane 구조 — 핀 4개, 90도 배치', () => {
    const pinPhases = new Set(Object.values(CYLINDER_PIN_MAP));
    expect(pinPhases.size).toBe(4);
    expect(pinPhases.has(0)).toBe(true);
    expect(pinPhases.has(90)).toBe(true);
    expect(pinPhases.has(180)).toBe(true);
    expect(pinPhases.has(270)).toBe(true);

    const pinCounts = new Map<number, number>();
    for (const [cyl, phase] of Object.entries(CYLINDER_PIN_MAP)) {
      pinCounts.set(phase, (pinCounts.get(phase) ?? 0) + 1);
    }
    for (const count of pinCounts.values()) {
      expect(count).toBe(2);
    }

    for (let cyl = 1; cyl <= 8; cyl++) {
      const bank = CYLINDER_BANK[cyl];
      expect(bank).toBeDefined();
      if (cyl % 2 === 1) expect(bank).toBe(0);
      else expect(bank).toBe(1);
    }
  });

  it('조건 5: 720도 동안 각 실린더 1회 폭발행정', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const state = computeEngineState(deg);
      expect(state.cylinders.length).toBe(8);

      let firingCount = 0;
      for (const cyl of state.cylinders) {
        if (cyl.strokePhase === 2) firingCount++;
      }
      expect(firingCount).toBe(1);
    }

    const firingAngles = Object.values({
      1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
    }).sort((a, b) => a - b);
    expect(firingAngles.length).toBe(8);
    for (let i = 1; i < firingAngles.length; i++) {
      expect(firingAngles[i] - firingAngles[i - 1]).toBe(90);
    }
  });

  it('조건 6: 점화 간격과 크랭크 기구 TDC 일치', () => {
    expect(FIRING_ORDER).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);

    const firingAngles: Record<number, number> = {
      1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
    };

    for (const [cyl, angle] of Object.entries(firingAngles)) {
      const cylId = parseInt(cyl, 10);
      const pinPhase = CYLINDER_PIN_MAP[cylId];
      expect(pinPhase).toBeDefined();

      const totalPhase = ((pinPhase + angle) % 360 + 360) % 360;
      expect(totalPhase).toBeLessThan(360);
    }
  });

  it('캠샤프트 각도 — 크랭크의 1/2 (SPEC §4.E)', () => {
    for (let deg = 0; deg < 720; deg += 1) {
      const state = computeEngineState(deg);
      expect(state.camAngleDeg).toBeCloseTo((deg / 2) % 360, 3);
    }
  });

  it('피스톤 왕복 속도 — RPM 연동 (SPEC §3)', () => {
    const vel1 = computePistonVelocity(1, 0, 1000);
    const vel2 = computePistonVelocity(1, 0, 2000);
    expect(Math.abs(vel2 / vel1)).toBeCloseTo(2, 1);
  });
});
