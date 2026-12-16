/**
 * FourStrokeCycle.ts
 *
 * 4행정 사이클 시각화 로직.
 * SPEC §6: 흡기 → 압축 → 폭발(동력) → 배기 행정을 구분하고,
 * 각 행정에 따라 실린더 내부 가스 흐름을 시각화한다.
 */

import { computeCylinderState, CylinderState } from './EngineKinematics';

/** 행정 이름 (한국어) */
export const STROKE_NAMES: Record<number, string> = {
  0: '흡기',
  1: '압축',
  2: '폭발(동력)',
  3: '배기',
};

/** 행정 색상 */
export const STROKE_COLORS: Record<number, string> = {
  0: '#3b82f6', // 흡기 — 파란색
  1: '#a78bfa', // 압축 — 보라/연보라
  2: '#ff6b2c', // 폭발 — 주황/빨강
  3: '#9ca3af', // 배기 — 회색
};

/**
 * 사이클 상태 계산 (crankAngle 기준).
 * SPEC §5: "720도 동안 각 실린더가 정확히 1회의 폭발행정을 수행"
 */
export function getCycleStates(crankAngleDeg: number): CylinderState[] {
  const states: CylinderState[] = [];
  for (let i = 1; i <= 8; i++) {
    states.push(computeCylinderState(i, crankAngleDeg));
  }
  return states;
}

/**
 * 실린더별 가스 흐름 방향 (吸入/排出).
 * 흡기: 파란색 반투명 입자 유입
 * 배기: 회색/주황색 입자 배출
 */
export function getGasFlowDirection(strokePhase: number): 'in' | 'out' | 'none' {
  switch (strokePhase) {
    case 0: return 'in';   // 흡기
    case 3: return 'out';  // 배기
    default: return 'none';
  }
}

/**
 * 연소(폭발) 효과 강도 계산.
 * 폭발 행정 중 TDC(상사점) 시점의 최대 강도,
 * 이후 감쇠. 점화 시점 = cycleAngle 기준 360도(상사점) 이후.
 */
export function getCombustionIntensity(strokePhase: number, relPhaseDeg: number): number {
  if (strokePhase !== 2) return 0;
  // relPhaseDeg: 점화 시점(360) 이후 경과 각도 (0~180)
  const progress = relPhaseDeg / 180;
  // TDC 직후 최대 → BDC까지 감쇠
  return Math.max(0, 1 - progress * 0.7);
}

/**
 * 점화 시각 효과: 각 실린더의 "다음 점화"까지 남은 시간 표시용.
 */
export function getFiringCountdown(crankAngleDeg: number, cylinderId: number): number {
  const firing = getCycleStates(crankAngleDeg).find(s => s.id === cylinderId);
  if (!firing) return -1;
  const rel = ((crankAngleDeg - firing.firingCycleAngleDeg) % 720 + 720) % 720;
  // 다음 점화까지: 360~540 (폭발 행정) 중 TDC 시점
  return rel;
}
