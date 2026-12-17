/**
 * 4-스트로크 사이클 + 발화 순서.
 *
 * 각 실린버의 stroke 상태와 발화 타이밍을 결정한다.
 * 발화 순서: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 (90° 간격, 전체 720°).
 */

import { ENGINE_SPEC } from './EngineState';

export type Stroke = 'intake' | 'compression' | 'power' | 'exhaust';

export const STROKE_LABELS_KO: Record<Stroke, string> = {
  intake: '흡입',
  compression: '압축',
  power: '연소',
  exhaust: '배기',
};

/** 발화 순서 (크랭크 각도 0 = cylinder 1 의 압축 TDC 기준) */
export const FIRING_ORDER: readonly number[] = ENGINE_SPEC.firingOrder;

/** 실린버 번호 → 발화 순서 내 위치 (0~7) */
function firingPosition(cylinderNumber: number): number {
  const idx = FIRING_ORDER.indexOf(cylinderNumber);
  return idx >= 0 ? idx : 0;
}

/** 실린버의 압축 TDC(발화) 크랭크 각도 (mod 720) */
export function compressionTdcAngle(cylinderNumber: number): number {
  const pos = firingPosition(cylinderNumber);
  return (pos * ENGINE_SPEC.firingIntervalDeg) % ENGINE_SPEC.cycleDeg;
}

/** 실린버별 4-스트로크 상태 계산 (cycleAngle = 크랭크 각도 mod 720) */
export function getStrokeState(
  cylinderNumber: number,
  cycleAngleDeg: number,
): Stroke {
  const tdc = compressionTdcAngle(cylinderNumber);
  // 압축 TDC = 0 기준. 이후: power → exhaust → intake → compression
  const rel = ((cycleAngleDeg - tdc) % 720 + 720) % 720;
  if (rel < 180) return 'power';
  if (rel < 360) return 'exhaust';
  if (rel < 540) return 'intake';
  return 'compression';
}

/** 실린버별 stroke별 밸브 이벤트 (개폐 타이밍) */
export interface ValveEvent {
  /** intake valve lift (0~1, 0 = 닫힘) */
  intakeLift: number;
  /** exhaust valve lift (0~1, 0 = 닫힘) */
  exhaustLift: number;
}

/** 밸브 리프트 계산 (실린버별, cycleAngle 기준) */
export function computeValveLift(
  cylinderNumber: number,
  cycleAngleDeg: number,
): ValveEvent {
  const tdc = compressionTdcAngle(cylinderNumber);
  const rel = ((cycleAngleDeg - tdc) % 720 + 720) % 720;

  // 밸브 이벤트는 실제 4-스트로크 사이클에 기반:
  // - intake valve: 열려야 하는 시점 (흡입 stroke 중), 닫혀야 하는 시점 (압축 TDC 직전)
  // - exhaust valve: 열려야 하는 시점 (배기 stroke 중), 닫혀야 하는 시점 (인수 TDC 직전)
  //
  // 단순화된 Cam 프로파일: 각 밸브는 180° window 안에서 열려/닫힌다.
  // intake: rel ∈ [360, 540] (intake stroke) — 열림, 그 외 닫힘.
  // exhaust: rel ∈ [180, 360] (exhaust stroke) — 열림, 그 외 닫힘.
  // 단, valve overlap (TDC 부근)을 고려하여 약간의 리프트를 부여.

  let intakeLift = 0;
  let exhaustLift = 0;

  // intake valve: opens during intake stroke (rel 360~540), closes near compression TDC
  if (rel >= 360 && rel < 540) {
    const phase = (rel - 360) / 180; // 0~1 within intake stroke
    intakeLift = Math.sin(phase * Math.PI); // smooth profile
  }
  // valve overlap near TDC (rel ~ 0 or ~ 720): slight lift on both
  if (rel < 30 || rel > 690) {
    const overlapPhase = rel < 30 ? rel / 30 : (rel - 690) / 30;
    intakeLift = Math.max(intakeLift, Math.sin(overlapPhase * Math.PI) * 0.15);
    exhaustLift = Math.max(exhaustLift, Math.sin(overlapPhase * Math.PI) * 0.15);
  }

  // exhaust valve: opens during exhaust stroke (rel 180~360), closes near intake TDC
  if (rel >= 180 && rel < 360) {
    const phase = (rel - 180) / 180;
    exhaustLift = Math.sin(phase * Math.PI);
  }

  return { intakeLift, exhaustLift };
}

/** 발화 실린버 결정 (현재 크랭크 각도 기준, 가장 최근/다음 발화 대상) */
export function getFiringCylinder(crankAngleDeg: number): number | null {
  // 크랭크 각도 0 = cylinder 1 의 압축 TDC. 발화 간격 90°.
  // 현재 각도에 가장 가까운 발화 실린버를 찾는다 (발화 순서 따라).
  const interval = ENGINE_SPEC.firingIntervalDeg;
  let best: number | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < FIRING_ORDER.length; i++) {
    const cyl = FIRING_ORDER[i];
    const fireAngle = (i * interval) % 720;
    const dist = angularDistance(crankAngleDeg, fireAngle);
    if (dist < bestDist) {
      bestDist = dist;
      best = cyl;
    }
  }
  return best;
}

function angularDistance(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(d, 360 - d);
}