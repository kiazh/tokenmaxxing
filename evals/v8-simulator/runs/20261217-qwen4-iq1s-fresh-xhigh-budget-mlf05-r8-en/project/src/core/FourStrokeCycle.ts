import { FIRING_ORDER, CYCLE_DEG } from './EngineParams';

/** 4-스트로크 사이클 내 실린더 상태 */
export type StrokeState = 'intake' | 'compression' | 'power' | 'exhaust';

/** 스트로크별 색상 (HUD/시각화) */
export const STROKE_COLORS: Record<StrokeState, string> = {
  intake: '#42a5f5', // 파란색
  compression: '#ab47bc', // 보라/보릿토
  power: '#ff7043', // 주황/적
  exhaust: '#9e9e9e', // 회색
};

/** 스트로크별 한국어 이름 */
export const STROKE_KOREAN: Record<StrokeState, string> = {
  intake: '흡입',
  compression: '압축',
  power: '폭발',
  exhaust: '배기',
};

/**
 * 4-스트로크 사이클 및 피어싱 로직.
 *
 * 각 실린더는 720° 사이클 내 정확히 한 번의 power stroke를 수행.
 * 피어싱 순서: 1→8→4→3→6→5→7→2 (90° 간격).
 *
 * 실린더 i의 "점화 TDC" 위상 P_i (mod 720):
 *   피어싱 내 pos번째 실린더면 P_i = pos * 90° (mod 720).
 *   (실린더 1 = pos 0 → P_1 = 0°, 등)
 *
 * stroke 구간 (크랭크 각도 기준):
 *   power:    [P_i, P_i + 180°]
 *   exhaust:  [P_i + 180°, P_i + 360°]
 *   intake:   [P_i + 360°, P_i + 540°]
 *   compression: [P_i + 540°, P_i + 720°]
 */
export class FourStrokeCycle {
  /** 실린더 번호(1-8) → 피어싱 내 위치 (0-7) */
  private firingPosition: Record<number, number> = {};

  constructor() {
    FIRING_ORDER.forEach((cyl, pos) => {
      this.firingPosition[cyl] = pos;
    });
  }

  /** 실린더 번호 → 피어싱 내 위치 (0-7) */
  firingPositionOf(cylinderNumber: number): number {
    return this.firingPosition[cylinderNumber] ?? 0;
  }

  /**
   * 실린더 i의 "점화 TDC" 위상 P_i (도, mod 720).
   */
  ignitionTdcPhase(cylinderNumber: number): number {
    const pos = this.firingPositionOf(cylinderNumber);
    return (pos * 90) % CYCLE_DEG;
  }

  /**
   * 실린더 i의 현재 스트로크 상태 계산.
   * @param cycleAngle 크랭크 각도 (0-720°, mod 720)
   * @param cylinderNumber 실린더 번호 (1-8)
   */
  strokeState(cycleAngle: number, cylinderNumber: number): StrokeState {
    const P = this.ignitionTdcPhase(cylinderNumber);
    // cycleAngle을 P_i 기준으로 오프셋
    let rel = ((cycleAngle - P) % CYCLE_DEG + CYCLE_DEG) % CYCLE_DEG;

    if (rel < 180) return 'power';
    if (rel < 360) return 'exhaust';
    if (rel < 540) return 'intake';
    return 'compression';
  }

  /**
   * 현재 "점화" 중인 실린더 번호 (크랭크 각도 기준).
   * 피어싱 순서대로 90° 간격으로 점화.
   * @param cycleAngle 크랭크 각도 (0-720°, mod 720)
   * @returns 현재 power stroke 중인 실린더 번호 (1-8)
   */
  currentFiringCylinder(cycleAngle: number): number {
    // 피어싱 내 위치 = floor(cycleAngle / 90°) % 8
    const pos = Math.floor(((cycleAngle % CYCLE_DEG) + 90) / 90) % 8;
    return FIRING_ORDER[pos];
  }

  /**
   * 피어싱 순서 (1-based 배열).
   */
  get firingOrder(): readonly number[] {
    return FIRING_ORDER;
  }

  /**
   * 실린더 i의 power stroke 시작 각도 (점화 TDC, mod 720).
   */
  powerStrokeStart(cylinderNumber: number): number {
    return this.ignitionTdcPhase(cylinderNumber);
  }

  /**
   * 실린더 i의 power stroke 끝 각도 (mod 720).
   */
  powerStrokeEnd(cylinderNumber: number): number {
    return (this.ignitionTdcPhase(cylinderNumber) + 180) % CYCLE_DEG;
  }

  /**
   * 실린더 i의 피스턴 TDC(점화) 각도 — 크랭크 메커니즘 TDC와 일치.
   */
  tdcAngle(cylinderNumber: number): number {
    return this.ignitionTdcPhase(cylinderNumber);
  }
}