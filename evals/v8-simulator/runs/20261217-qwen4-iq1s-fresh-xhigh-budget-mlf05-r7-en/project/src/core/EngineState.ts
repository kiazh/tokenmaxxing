/**
 * 엔진 상태 — Single Source of Truth.
 *
 * 모든 부품은 이 상태의 크랭크 축 회전각을 기준으로 위치/회전 상태를 계산한다.
 * 렌더링 FPS와 물리(엔진) 계산 시간을 분리하여, 프레임 레이트가 바뀌어도
 * 엔진 회전 상태가 일관되게 유지되도록 한다.
 */

export const ENGINE_SPEC = {
  /** 실린버 수 (좌우 뱅크 각 4개) */
  cylinderCount: 8,
  /** 뱅크 각도 (±45°) */
  bankAngleDeg: 45,
  /** 크랭크핀 위상각 (교면 크랭크: 90° 간격) */
  crankPinPhases: [0, 90, 180, 270],
  /** 실린버 번호 → 뱅크 (A = +X, B = −X) */
  bankAssignment: {
    A: [1, 3, 5, 7],
    B: [2, 4, 6, 8],
  },
  /** 실린버 ↔ 크랭크핀 위상 매핑 (교면 구조) */
  cylinderCrankPhase: {
    1: 0,
    2: 90,
    3: 90,
    4: 180,
    5: 270,
    6: 0,
    7: 180,
    8: 270,
  },
  /** 실린버 ↔ 뱅크 매핑 */
  cylinderBank: {
    1: 'A',
    2: 'B',
    3: 'A',
    4: 'B',
    5: 'A',
    6: 'B',
    7: 'A',
    8: 'B',
  },
  /** Z 축 순서 (크랭크핀 ↔ 실린버) */
  cylinderZOrder: {
    1: 0,
    2: 1,
    3: 2,
    4: 3,
    5: 4,
    6: 5,
    7: 6,
    8: 7,
  },
  /** 발화 순서 */
  firingOrder: [1, 8, 4, 3, 6, 5, 7, 2],
  /** 발화 간격 (크랭크 각도) */
  firingIntervalDeg: 90,
  /** 전체 작업 사이클 */
  cycleDeg: 720,
  /** 크랭크 반경 (mm) — 스톤 중 4.4L V8 기준 */
  crankRadiusMm: 43.5,
  /** 커넥팅 로드 길이 (중간-중간, mm) */
  rodLengthMm: 120,
  /** 피스톤 보어 지름 (mm) */
  boreMm: 88,
} as const;

export type Bank = 'A' | 'B';

/** 실린버 정보 (뱅크/위상/Z순서/축 벡터) */
export interface CylinderInfo {
  number: number;
  bank: Bank;
  zOrder: number;
  crankPhaseDeg: number;
  axisU: [number, number, number];
  axisV: [number, number, number];
}

/** 실린버 상태 (4-stroke cycle + 피스톤 위치) */
export interface CylinderState {
  number: number;
  stroke: 'intake' | 'compression' | 'power' | 'exhaust';
  pistonOffsetMm: number;
  pistonVelocityMmS: number;
  crankPinAngleDeg: number;
  crankPinPosition: [number, number];
  rodAngleDeg: number;
}

/** 크랭크 축 회전각을 기준으로 계산하는 엔진 상태 (shared state) */
export class EngineState {
  readonly cylinders: CylinderInfo[];

  constructor() {
    this.cylinders = buildCylinderInfos();
  }

  /** 실린버 정보 조회 */
  getCylinderInfo(n: number): CylinderInfo | undefined {
    return this.cylinders.find((c) => c.number === n);
  }
}

/** 실린버 정보 생성 (뱅크/위상/Z순서/축 벡터) */
function buildCylinderInfos(): CylinderInfo[] {
  const out: CylinderInfo[] = [];
  for (let n = 1; n <= 8; n++) {
    const bank = (ENGINE_SPEC.cylinderBank as any)[n] as Bank;
    const zOrder = (ENGINE_SPEC.cylinderZOrder as any)[n];
    const crankPhaseDeg = (ENGINE_SPEC.cylinderCrankPhase as any)[n];
    const phaseRad = (crankPhaseDeg * Math.PI) / 180;

    // cylinder axis unit vector u (bank A: +45° toward +X, B: −45°)
    const sin = Math.sin(phaseRad);
    const cos = Math.cos(phaseRad);
    const sign = bank === 'A' ? 1 : -1;
    const axisU: [number, number, number] = [sign * sin, cos, 0];
    // 수직 벡터 v (XY 평면에서 u에 수직)
    const axisV: [number, number, number] = [-axisU[1], axisU[0], 0];

    out.push({ number: n, bank, zOrder, crankPhaseDeg, axisU, axisV });
  }
  return out;
}

export function mod360(v: number): number {
  return ((v % 360) + 360) % 360;
}

export function mod720(v: number): number {
  return ((v % 720) + 720) % 720;
}

export function angularDistance(a: number, b: number): number {
  const d = Math.abs(mod360(a - b));
  return Math.min(d, 360 - d);
}