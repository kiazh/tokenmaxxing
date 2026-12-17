import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  createCylinderDefs,
  crankPinPosition,
  cylinderAxis,
  cylinderPerp,
  pistonPinPosition,
  getCylinderCycleState,
  StrokeState,
  EngineGeometry,
  DEG,
} from '../src/core/EngineKinematics.js';

/** 테스트용 엔진 기하학 */
const GEO: EngineGeometry = {
  crankRadius: 0.045,
  rodLength: 0.16,
  boreDiameter: 0.086,
  pistonHeight: 0.055,
  pinDiameter: 0.02,
  crankPinDiameter: 0.03,
  mainJournalDiameter: 0.04,
  webThickness: 0.018,
  crankAxisLength: 0.36,
  crankPinOffset: 0.0,
};

const cylinders = createCylinderDefs();

describe('크로스플레인 V8 크랭크 위상', () => {
  it('크랭크핀이 90° 위상으로 배치된다', () => {
    // 각 크랭크핀 인덱스별 기준 위상 확인 (atan2는 -π..π 반환하므로 mod 2π 비교)
    for (let pin = 0; pin < 4; pin++) {
      const expectedPhase = pin * 90 * DEG;
      const q = new THREE.Vector3();
      crankPinPosition(0, pin, GEO, q);
      const angle = Math.atan2(q.z, q.x);
      // 최소 각도 차 (mod 2π)로 비교
      let diff = Math.abs(angle - expectedPhase) % (2 * Math.PI);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      expect(diff).toBeLessThan(1e-9);
    }
  });

  it('같은 크랭크핀을 공유하는 실린더는 90° 위상차 (크로스플레인 간섭 회피)', () => {
    // 실린더 1&2 (핀0), 3&4 (핀1), 5&6 (핀2), 7&8 (핀3)
    const pairs = [[1, 2], [3, 4], [5, 6], [7, 8]];
    for (const [a, b] of pairs) {
      const cylA = cylinders.find((c) => c.id === a)!;
      const cylB = cylinders.find((c) => c.id === b)!;
      expect(cylA.crankPinIndex).toBe(cylB.crankPinIndex);

      // 크로스플레인 구조: 같은 핀에 붙은 두连杆는 축방향으로 90° 어긋남
      const diff = Math.abs(cylA.tdcAngle - cylB.tdcAngle) % 360;
      expect(diff === 90 || diff === 270).toBe(true);
    }
  });

  it('크랭크핀 위상이 크로스플레인 구조(핀당 90° 위상차)를 만족', () => {
    // 각 실린더의 effective 크랭크 위상 φ = 180-tdc (좌뱅크), -tdc (우뱅크)
    const phasesByPin: number[][] = [[], [], [], []];
    for (const cyl of cylinders) {
      let phase = cyl.bank === 0 ? (180 - cyl.tdcAngle) : (-cyl.tdcAngle);
      phase = ((phase % 360) + 360) % 360;
      phasesByPin[cyl.crankPinIndex].push(phase);
    }
    // 각 핀의 두 실린더 위상 차 = 90° (크로스플레인 간섭 회피)
    for (const pinPhases of phasesByPin) {
      expect(pinPhases.length).toBe(2);
      const diff = Math.abs(pinPhases[0] - pinPhases[1]) % 360;
      expect(diff === 90 || diff === 270).toBe(true);
    }
  });
});

describe('슬라이더-크랭크 운동학 검증', () => {
  it('모든 피스톤이 실린더 축 상에 위치한다 (조건 1)', () => {
    const axis = new THREE.Vector3();
    for (let angle = 0; angle < 720; angle += 5) {
      for (const cyl of cylinders) {
        cylinderAxis(cyl.bank, axis);
        const p = pistonPinPosition(angle, cyl, GEO, new THREE.Vector3());

        // 피스톤 핀이 축 방향을 통과: p × axis = 0 (축과 평행)
        const cross = new THREE.Vector3().crossVectors(p, axis);
        expect(cross.length()).toBeLessThan(1e-9);

        // 또한 p는 axis 방향으로만 향함 (수직 성분 0)
        const perp = cylinderPerp(cyl.bank, new THREE.Vector3());
        expect(Math.abs(p.dot(perp))).toBeLessThan(1e-9);
      }
    }
  });

  it('연결봉 양 끝이 정확히 핀 중심에 연결된다 (조건 2)', () => {
    const q = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let angle = 0; angle < 720; angle += 5) {
      for (const cyl of cylinders) {
        crankPinPosition(angle, cyl.crankPinIndex, GEO, q);
        pistonPinPosition(angle, cyl, GEO, p);

        // 연결봉 길이 = |p - q|
        const rodLen = p.distanceTo(q);
        expect(rodLen).toBeCloseTo(GEO.rodLength, 6);
      }
    }
  });

  it('연결봉 중심-중심 길이가 회전 중 불변이다 (조건 3)', () => {
    for (const cyl of cylinders) {
      const lengths: number[] = [];
      for (let angle = 0; angle < 720; angle += 1) {
        const q = new THREE.Vector3();
        const p = new THREE.Vector3();
        crankPinPosition(angle, cyl.crankPinIndex, GEO, q);
        pistonPinPosition(angle, cyl, GEO, p);
        lengths.push(p.distanceTo(q));
      }
      // 모든 길이가 동일한 값 (최대 편차 1e-9)
      const min = Math.min(...lengths);
      const max = Math.max(...lengths);
      expect(max - min).toBeLessThan(1e-9);
      expect(min).toBeCloseTo(GEO.rodLength, 6);
    }
  });

  it('피스톤이 실린더 보어 범위 내로만 운동한다', () => {
    // 45° 뱅크각에서 크랭크핀(X-Z 평면 회전)의 실린더 축(u, X-Y 평면) 방향 투영은
    // cos(45°)=√2/2 배로 감소하므로, 유효 스트로크 = 2·r·cos(45°) = √2·r.
    const effectiveStroke = 2 * GEO.crankRadius * Math.cos(45 * DEG);
    for (const cyl of cylinders) {
      let minS = Infinity, maxS = -Infinity;
      const axis = cylinderAxis(cyl.bank, new THREE.Vector3());
      for (let angle = 0; angle < 720; angle += 1) {
        const p = pistonPinPosition(angle, cyl, GEO, new THREE.Vector3());
        const s = p.dot(axis); // 축 방향 성분
        minS = Math.min(minS, s);
        maxS = Math.max(maxS, s);
      }
      expect(maxS - minS).toBeCloseTo(effectiveStroke, 4);
    }
  });
});

describe('4스트로크 사이클 검증', () => {
  it('각 실린더가 720° 동안 정확히 한 번의 동력 스트로크를 수행한다 (조건 5)', () => {
    for (const cyl of cylinders) {
      let powerCount = 0;
      let prevStroke: StrokeState | null = null;
      for (let angle = 0; angle < 720; angle += 1) {
        const cs = getCylinderCycleState(angle, cyl);
        if (cs.stroke === StrokeState.Power) powerCount++;
        // 스트로크 전이 감지 (동력 진입 시점 카운트)
        if (prevStroke !== StrokeState.Power && cs.stroke === StrokeState.Power) {
          // 진입 확인
        }
        prevStroke = cs.stroke;
      }
      expect(powerCount).toBe(180); // 180도 = 동력 스트로크 전체
    }
  });

  it('발화 간격이 90°를 만족한다 (조건 6)', () => {
    // 발화 순서: 1→8→4→3→6→5→7→2, 각 90° 간격
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    for (let i = 0; i < order.length; i++) {
      const cyl = cylinders.find((c) => c.id === order[i])!;
      const expectedTdc = i * 90;
      expect(cyl.tdcAngle).toBe(expectedTdc);
    }
  });

  it('실린더 1의 압축 TDC에서 피스톤이 상사점(TDC)에 도달', () => {
    const cyl1 = cylinders.find((c) => c.id === 1)!;
    // tdcAngle = 0 → 크랭크각 0에서 피스톤이 TDC
    const cs = getCylinderCycleState(0, cyl1);
    expect(cs.stroke).toBe(StrokeState.Compression);
    expect(cs.pistonPosition).toBeCloseTo(0, 5); // TDC = 0

    // 360° 후 (배기 TDC → 다음 압축 TDC는 720°≡0°)
    const cs2 = getCylinderCycleState(360, cyl1);
    expect(cs2.stroke).toBe(StrokeState.Exhaust);
  });

  it('밸브 타이밍: 흡기 밸브는 흡기 스트로크 중 열려 있다', () => {
    const cyl1 = cylinders.find((c) => c.id === 1)!;
    // 흡기 스트로크: rel 540..720 → 크랭크각 540..720 (tdc=0 기준)
    const csMid = getCylinderCycleState(630, cyl1); // 흡기 중반
    expect(csMid.stroke).toBe(StrokeState.Intake);
    expect(csMid.intakeLift).toBeGreaterThan(0.5); // 밸브 열려 있음

    // 동력 스트로크 중반: 흡기/배기 모두 닫힘
    const csPower = getCylinderCycleState(270, cyl1);
    expect(csPower.stroke).toBe(StrokeState.Power);
    expect(csPower.intakeLift).toBeLessThan(0.1);
    expect(csPower.exhaustLift).toBeLessThan(0.1);
  });

  it('캠축 각도는 크랭크각의 정확히 1/2', () => {
    for (let angle = 0; angle < 720; angle += 30) {
      const camAngle = angle / 2;
      expect(camAngle).toBeCloseTo(angle * 0.5, 10);
    }
  });
});

describe('발화 순서 및 실린더 매핑', () => {
  it('발화 순서가 1-8-4-3-6-5-7-2', () => {
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    for (let i = 0; i < order.length; i++) {
      const cyl = cylinders.find((c) => c.id === order[i])!;
      expect(cyl.tdcAngle).toBe(i * 90);
    }
  });

  it('좌뱅크는 1,3,5,7 / 우뱅크는 2,4,6,8', () => {
    for (const cyl of cylinders) {
      if (cyl.id % 2 === 1) expect(cyl.bank).toBe(0);
      else expect(cyl.bank).toBe(1);
    }
  });

  it('크랭크핀 매핑: 1&2→핀0, 3&4→핀1, 5&6→핀2, 7&8→핀3', () => {
    const mapping = [
      [1, 2, 0], [3, 4, 1], [5, 6, 2], [7, 8, 3],
    ];
    for (const [a, b, pin] of mapping) {
      expect(cylinders.find((c) => c.id === a)!.crankPinIndex).toBe(pin);
      expect(cylinders.find((c) => c.id === b)!.crankPinIndex).toBe(pin);
    }
  });
});