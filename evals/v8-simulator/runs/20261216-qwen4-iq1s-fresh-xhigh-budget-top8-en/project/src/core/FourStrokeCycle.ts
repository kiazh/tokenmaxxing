import { DEG, StrokeState } from './EngineKinematics.js';

/**
 * 4스트로크 사이클 관리 모듈.
 * - 발화 순서(1-8-4-3-6-5-7-2) 및 90° 발화 간격 정의
 * - 점화 이벤트 감지 (압축 TDC 통과 시)
 * - 실린더별 스트로크 상태 및 시각화 색상 제공
 *
 * 크랭크각은 EngineState.crankAngle을 단일 진실의 원천으로 사용한다.
 */

/** 발화 순서 (크랭크 90° 간격, 전체 사이클 720°) */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

/** 실린더 번호 → 발화 순서 내 인덱스 */
export const FIRING_INDEX: Record<number, number> = {};
FIRING_ORDER.forEach((cyl, i) => { FIRING_INDEX[cyl] = i; });

/** 실린더 번호 → TDC 각도 (도, 720° 사이클 내 압축 TDC) */
export function tdcAngle(cylinderId: number): number {
  return (FIRING_INDEX[cylinderId] ?? 0) * 90;
}

/**
 * 점화 이벤트 감지: 크랭크각이 실린더 N의 압축 TDC를 통과했는지 확인.
 * @param prevCrankAngle 이전 크랭크각 (도)
 * @param newCrankAngle 현재 크랭크각 (도)
 * @returns 발화한 실린더 번호, 없으면 null
 */
export function detectIgnition(prevCrankAngle: number, newCrankAngle: number): number | null {
  // 각 실린더의 TDC 각도 중 [prev, new] 구간(720°.wrap 포함)에 있는 것
  for (const cyl of FIRING_ORDER) {
    const tdc = tdcAngle(cyl);
    // 크랭크각이 tdc를 통과했는지: prev < tdc <= new (mod 720, 방향 고려)
    let dPrev = ((tdc - prevCrankAngle) % 720 + 720) % 720;
    let dNew = ((tdc - newCrankAngle) % 720 + 720) % 720;
    // 전진 방향(크랭크 증가)으로 tdc를 통과했으면 감지
    if (dPrev > dNew && dPrev < 360) {
      return cyl;
    }
  }
  return null;
}

/** 스트로크 색상 (시각화) */
export const STROKE_COLORS: Record<StrokeState, string> = {
  [StrokeState.Intake]: '#3b82f6',
  [StrokeState.Compression]: '#a78bfa',
  [StrokeState.Power]: '#ef4444',
  [StrokeState.Exhaust]: '#9ca3af',
};

/** 스트로크 한국어 이름 */
export const STROKE_NAMES: Record<StrokeState, string> = {
  [StrokeState.Intake]: '흡기',
  [StrokeState.Compression]: '압축',
  [StrokeState.Power]: '동력',
  [StrokeState.Exhaust]: '배기',
};

/**
 * 발화 순서 타임라인: 크랭크각 → 발화 중인 실린더.
 * 각 실린더는 90° 간격으로 발화하므로, 크랭크각 mod 720을 90°로 나누면
 * 해당 구간 실린더를 알 수 있다.
 */
export function getFiringCylinderAtAngle(crankAngle: number): number {
  const a = ((crankAngle % 720) + 720) % 720;
  const idx = Math.floor(a / 90) % 8;
  return FIRING_ORDER[idx];
}

/**
 * 실린더 N의 다음 발화까지 남은 각도 (도).
 */
export function degreesUntilFiring(cylinderId: number, crankAngle: number): number {
  const tdc = tdcAngle(cylinderId);
  const a = ((crankAngle % 720) + 720) % 720;
  return ((tdc - a) % 720 + 720) % 720;
}

/** 사이클 내 실린더별 스트로크 경계 각도 (도) */
export const STROKE_BOUNDARIES = [0, 180, 360, 540, 720];

/**
 * 밸브 타이밍 요약 (크랭크각 기준, TDC=0°):
 * - 흡기밸브: TDC-10° 열림 → BDC+30° 닫힘 (280° 크랭크각)
 * - 배기밸브: BDC-30° 열림 → TDC+10° 닫힘 (280° 크랭크각)
 * - 밸브 겹침(overlap): 배기 TDC附近 ~5°
 */
export const VALVE_TIMING_SUMMARY = {
  intakeOpenBeforeTDC: 10,
  intakeCloseAfterBDC: 30,
  exhaustOpenBeforeBDC: 30,
  exhaustCloseAfterTDC: 10,
  overlapDegrees: 5,
};

export { DEG };