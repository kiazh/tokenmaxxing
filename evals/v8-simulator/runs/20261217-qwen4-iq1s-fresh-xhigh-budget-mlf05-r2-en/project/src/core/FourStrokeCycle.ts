/**
 * FourStrokeCycle.ts
 * 4-stroke 사이클 상태 및 실린드별 스트로프 판정.
 *
 * 사이클 기준: 크랭크 각도 θ=0 에서 cylinder 1 이 compression TDC (power 시작).
 * 각 실린드 i 의 power TDC 는 F_i = (firing order index) * 90°.
 *
 * 스트로프 정의 (크랭크 각도 기준, 실린드 i, power TDC F_i 로부터):
 *   intake     : [F_i - 90°,  F_i + 90°)   — 흡기 (TDC 전후)
 *   compression: [F_i + 90°,  F_i + 270°)  — BDC→TDC, 압축
 *   power      : [F_i + 270°, F_i + 450°)  — TDC→BDC, 연소/확장
 *   exhaust    : [F_i + 450°, F_i + 630°)  — BDC→TDC, 배기
 */

import { CYLINDERS, FIRING_ORDER, firingTDCAngle } from './EngineKinematics';

export type StrokeState = 'intake' | 'compression' | 'power' | 'exhaust';

export const STROKE_LABELS_KO: Record<StrokeState, string> = {
  intake: '흡기',
  compression: '압축',
  power: '연소',
  exhaust: '배기',
};

export const STROKE_COLORS: Record<StrokeState, number> = {
  intake: 0x3b82f6,     // 파란색 (흡기)
  compression: 0x22c55e,// 초록 (압축)
  power: 0xef4444,      // 빨강 (연소)
  exhaust: 0x94a3b8,    // 회색 (배기)
};

/**
 * 실린드 i 의 현재 스트로프 판정 (크랭크 각도 기준).
 *
 * 4-stroke 사이클은 power TDC(点火) F_i 로부터 시작:
 *   power     : [F_i,        F_i + 180°)  — TDC→BDC, 연소/확장
 *   exhaust   : [F_i + 180°, F_i + 360°)  — BDC→TDC, 배기
 *   intake    : [F_i + 360°, F_i + 540°)  — TDC→BDC, 흡기
 *   compression: [F_i + 540°, F_i + 720°) — BDC→TDC, 압축
 *
 * 각 위상은 720°(4π) 기준으로 정규화 (0..4π).
 */
export function getStrokeState(cylId: number, crankAngle: number): StrokeState {
  const cyl = CYLINDERS.find((c) => c.id === cylId);
  if (!cyl) throw new Error(`unknown cylinder ${cylId}`);
  const tdc = firingTDCAngle(cylId);

  // 위상을 tdc 기준 [0, 4π) 로 정규화 (크랭크 회전 방향, 가증분).
  // ((x % 4π) + 4π) % 4π 는 음수 입력도 안전하게 [0,4π) 로 변환.
  let phase = ((crankAngle - tdc) % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI);

  const deg180 = Math.PI; // 180°
  // power: [F_i, F_i+180°)
  if (phase < deg180) return 'power';
  // exhaust: [F_i+180°, F_i+360°)
  if (phase < 2 * deg180) return 'exhaust';
  // intake: [F_i+360°, F_i+540°)
  if (phase < 3 * deg180) return 'intake';
  // compression: [F_i+540°, F_i+720°)
  return 'compression';
}

/** 실린드 i 의 power stroke TDC (点火) 크랭크 각도 — 라디안. */
export function ignitionTDC(cylId: number): number {
  return firingTDCAngle(cylId);
}

/**
 * 현재 피어싱 cylinder: 가장 최근 power TDC 를 지난 cylinder.
 * 크랭크 각도를 720°(4π) 기준으로 정규화하여 판정.
 */
export function currentFiringCylinder(crankAngle: number): number {
  let a = crankAngle % (4 * Math.PI); // 0..720°
  if (a < 0) a += 4 * Math.PI;
  const k = Math.floor(a / (Math.PI / 2)); // 0..7
  return FIRING_ORDER[((k % 8) + 8) % 8];
}

/** 크랭크 각도 → camshaft angle (크랭크의 1/2). */
export function camAngle(crankAngle: number): number {
  return crankAngle / 2;
}