/**
 * kinematics.test.ts
 * 자동 테스트 — spec §5 검증 조건:
 *   1. 모든 피스톤이 실린드 중심축 위에 유지.
 *   2. 모든 커넥팅 로드 양 끝이 실제 pin 중심에 정확히 연결.
 *   3. rod center-to-center 길이가 회전 내내 상수.
 *   4. 크랭크핀 ↔ 주저널 위상이 cross-plane 구조와 일치.
 *   5. 각 실린드가 720° 동안 정확히 1회 power stroke 수행.
 *   6. 피어싱 간격이 실제 크랭크机构的 TDC 와 일치.
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  ENGINE_SPEC,
  CYLINDERS,
  CylinderInfo,
  getCrankPinPosition,
  getPistonPinCenter,
  getPistonPinAxialPosition,
  getRodEndpoints,
  getRodLength,
  cylinderAxisUnit,
  cylinderAxisPerp,
  firingTDCAngle,
  FIRING_ORDER,
  FIRING_INDEX,
} from '../src/core/EngineKinematics';
import { getStrokeState } from '../src/core/FourStrokeCycle';

const TOL = 1e-9;

describe('엔진 kinematics 검증', () => {
  // ─── 조건 1: 피스톤이 실린드 중심축 위에 유지 ─────
  it('조건 1 — 모든 피스톤이 실린드 중심축 위에 유지', () => {
    for (const cyl of CYLINDERS) {
      const u = cylinderAxisUnit(cyl);
      const v = cylinderAxisPerp(cyl);

      for (let deg = 0; deg < 720; deg += 5) {
        const crankAngle = (deg * Math.PI) / 180;
        const pinCenter = getPistonPinCenter(cyl, crankAngle);

        // 축상 위치 s 및 수평(직교) 성분 확인
        const s = getPistonPinAxialPosition(cyl, crankAngle);
        const dotU = pinCenter.x * u.x + pinCenter.y * u.y;
        const dotV = pinCenter.x * v.x + pinCenter.y * v.y;

        // 피스톤 핀은 축 상 (dotV = 0, 즉 수평 편차 없음)
        expect(Math.abs(dotV)).toBeLessThan(TOL);
        // 축상 위치는 s 와 일치
        expect(dotU).toBeCloseTo(s, 9);
        // z 는 크랭크 station 에 고정 (피스톤이 축에서 벗어남 없음)
        expect(pinCenter.z).toBeCloseTo(cyl.zPosition, 9);
      }
    }
  });

  // ─── 조건 2: 로드 양 끝이 실제 pin 중심에 연결 ───
  it('조건 2 — 커넥팅 로드 양 끝이 실제 pin 중심에 정확히 연결', () => {
    for (const cyl of CYLINDERS) {
      for (let deg = 0; deg < 720; deg += 5) {
        const crankAngle = (deg * Math.PI) / 180;

        const bigEnd = getCrankPinPosition(cyl, crankAngle);
        const smallEnd = getPistonPinCenter(cyl, crankAngle);
        const endpoints = getRodEndpoints(cyl, crankAngle);

        // big end = 크랭크핀 중심 (radius r 에서)
        expect(endpoints.bigEnd.distanceTo(bigEnd)).toBeLessThan(TOL);
        expect(Math.hypot(bigEnd.x, bigEnd.y)).toBeCloseTo(ENGINE_SPEC.crankRadius, 9);

        // small end = 피스톤핀 중심
        expect(endpoints.smallEnd.distanceTo(smallEnd)).toBeLessThan(TOL);
      }
    }
  });

  // ─── 조건 3: rod 길이 상수 ──────────────────────
  it('조건 3 — rod center-to-center 길이가 회전 내내 상수', () => {
    const L = ENGINE_SPEC.rodLength;
    for (const cyl of CYLINDERS) {
      for (let deg = 0; deg < 720; deg += 1) {
        const crankAngle = (deg * Math.PI) / 180;
        const rodLen = getRodLength(cyl, crankAngle);
        expect(rodLen).toBeCloseTo(L, 9);
      }
    }
  });

  // ─── 조건 4: 크랭크핀 ↔ 주저널 위상 (cross-plane) ─
  it('조건 4 — 크랭크핀 위상이 cross-plane 구조와 일치 (90° 간격)', () => {
    // 각 pin pair 의 위상은 90° 간격 (cross-plane).
    const pinPhases = [135, 225, 45, 315].map((d) => (d * Math.PI) / 180);

    // 정렬 후 인접 차이가 90° (π/2) 인지 확인
    const sorted = [...pinPhases].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length - 1; i++) {
      const diff = sorted[i + 1] - sorted[i];
      expect(diff).toBeCloseTo(Math.PI / 2, 6);
    }
    // 마지막 ↔ 첫 (원형 위상) 차이도 90°
    const wrap = sorted[0] + 2 * Math.PI - sorted[sorted.length - 1];
    expect(wrap).toBeCloseTo(Math.PI / 2, 6);

    // 각 실린드별 crankPinPhase 는 pin pair 와 일치
    for (const cyl of CYLINDERS) {
      const pairPhase = pinPhases[cyl.pinPair];
      expect(cyl.crankPinPhase).toBeCloseTo(pairPhase, 6);
    }
  });

  // ─── 조건 5: 각 실린드 720° 동안 1회 power stroke ─
  it('조건 5 — 각 실린드가 720° 동안 정확히 1회 power stroke', () => {
    for (const cyl of CYLINDERS) {
      const tdc = firingTDCAngle(cyl.id);

      // 스윕을 cylinder 의 power TDC(点火) 로부터 시작:
      //   crankAngle = tdc + i*1° (i=0..719) → 위상 0..4π 연속.
      // 이 window 에서 각 실린드는 정확히 1회 power stroke 수행.
      let powerStartCount = 0;
      let inPowerWindow = false;

      for (let i = 0; i < 720; i += 1) {
        const crankAngle = tdc + (i * Math.PI) / 180;
        const stroke = getStrokeState(cyl.id, crankAngle);
        const isPower = stroke === 'power';

        // power window 진입 감지 (window 시작점 1회)
        if (isPower && !inPowerWindow) powerStartCount++;
        inPowerWindow = isPower;
      }

      expect(powerStartCount).toBe(1); // 정확히 1회
    }
  });

  // ─── 조건 6: 피어싱 간격이 TDC 와 일치 ───────────
  it('조건 6 — 피어싱 간격이 실제 크랭크机构的 TDC 와 일치 (90°)', () => {
    // FIRING_ORDER의 각 cylinder 의 power TDC 는 인접 cylinder 와 90° 차이.
    for (let i = 0; i < FIRING_ORDER.length - 1; i++) {
      const a = FIRING_ORDER[i];
      const b = FIRING_ORDER[i + 1];
      const tdcA = firingTDCAngle(a);
      const tdcB = firingTDCAngle(b);

      // TDC 간격 = 90° (π/2) — 단, 각 cylinder 의 TDC 는 firing order index * 90°.
      // 인접 cylinder 의 TDC 차이는 90° 인지 확인.
      let diff = tdcB - tdcA;
      if (diff < 0) diff += 2 * Math.PI;
      expect(diff).toBeCloseTo(Math.PI / 2, 6);
    }

    // cylinder 1 의 power TDC = 0 (reference) 확인
    expect(firingTDCAngle(1)).toBeCloseTo(0, 9);
  });

  // ─── 추가: 피어싱 order 자체 검증 ───────────────
  it('피어싱 order — 1→8→4→3→6→5→7→2', () => {
    expect(FIRING_ORDER).toEqual([1, 8, 4, 3, 6, 5, 7, 2]);
    // 각 cylinder 의 firing index 확인
    expect(FIRING_INDEX[1]).toBe(0);
    expect(FIRING_INDEX[8]).toBe(1);
    expect(FIRING_INDEX[4]).toBe(2);
    expect(FIRING_INDEX[3]).toBe(3);
    expect(FIRING_INDEX[6]).toBe(4);
    expect(FIRING_INDEX[5]).toBe(5);
    expect(FIRING_INDEX[7]).toBe(6);
    expect(FIRING_INDEX[2]).toBe(7);
  });

  // ─── 추가: TDC/BDC 위상 확인 ────────────────────
  it('실린드별 TDC/BDC 위상 — crankPinPhase 와 정렬', () => {
    for (const cyl of CYLINDERS) {
      // TDC: 크랭크핀가 실린드 축과 정렬 (θ+φ = axisAngle)
      const tdcAngle = cyl.axisAngle - cyl.crankPinPhase;
      // 이 각도에서 크랭크핀이 축 방향 (dot(q,v)=0, dot(q,u)>0)
      const q = getCrankPinPosition(cyl, tdcAngle);
      const u = cylinderAxisUnit(cyl);
      const v = cylinderAxisPerp(cyl);
      const dotU = q.x * u.x + q.y * u.y;
      const dotV = q.x * v.x + q.y * v.y;

      expect(dotU).toBeCloseTo(ENGINE_SPEC.crankRadius, 6); // TDC (max)
      expect(Math.abs(dotV)).toBeLessThan(1e-6);

      // BDC: 크랭크핀이 축 반대 방향
      const bdcAngle = tdcAngle + Math.PI;
      const qB = getCrankPinPosition(cyl, bdcAngle);
      const dotUB = qB.x * u.x + qB.y * u.y;
      expect(dotUB).toBeCloseTo(-ENGINE_SPEC.crankRadius, 6); // BDC (min)
    }
  });
});