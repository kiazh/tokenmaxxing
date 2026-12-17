/**
 * 엔진 운동학 (Kinematics) — 슬라이더 크랭크 + 커넥팅 로드.
 *
 * 모든 부품 위치는 크랭크 축 회전각에서 직접 계산된다.
 * 임의 보간/애니메이션이 아니라 실제 기하학 기반 결과를 적용한다.
 */

import { ENGINE_SPEC, mod360 } from './EngineState';

export interface KinematicsResult {
  /** 피스톤 핀 축선상 위치 s (mm, 크랭크 중심 기준) */
  pistonOffsetMm: number;
  /** 피스톤 왕복 속도 (mm/s) */
  pistonVelocityMmS: number;
  /** 피스톤 왕복 가속도 (mm/s²) */
  pistonAccelerationMmS2: number;
  /** 크랭크핀 위치 (XY 평면, mm) */
  crankPinPosition: [number, number];
  /** 커넥팅 로드 각도 (도) */
  rodAngleDeg: number;
  /** 커넥팅 로드 길이 (중간-중간, mm) — 상수 확인용 */
  rodLengthMm: number;
}

/** 크랭크 축 회전각 기준 슬라이더 크랭크 운동학 계산 */
export function computeSliderCrankKinematics(
  crankAngleDeg: number,
  cylinderPhaseDeg: number,
  bankSign: 1 | -1,
  rpm: number,
): KinematicsResult {
  const spec = ENGINE_SPEC;
  const crankRadiusMm = spec.crankRadiusMm;
  const rodLengthMm = spec.rodLengthMm;

  // 크랭크핀 각도 = 크랭크 각도 + 실린버 위상 (교면 구조)
  const crankPinAngleDeg = mod360(crankAngleDeg + cylinderPhaseDeg);
  const crankPinRad = (crankPinAngleDeg * Math.PI) / 180;

  // 크랭크핀 위치 (XY 평면, 크랭크 중심 기준)
  const crankPinPosition: [number, number] = [
    crankRadiusMm * Math.cos(crankPinRad),
    crankRadiusMm * Math.sin(crankPinRad),
  ];

  // cylinder axis unit vector u (bank A: +45°, B: −45°)
  const sin = Math.sin((spec.bankAngleDeg * Math.PI) / 180);
  const cos = Math.cos((spec.bankAngleDeg * Math.PI) / 180);
  const axisU: [number, number, number] = [bankSign * sin, cos, 0];
  // 수직 벡터 v (XY 평면에서 u에 수직)
  const axisV: [number, number, number] = [-axisU[1], axisU[0], 0];

  // slider-crank: s = dot(q,u) + sqrt(L² − dot(q,v)²)
  const qDotU = crankPinPosition[0] * axisU[0] + crankPinPosition[1] * axisU[1];
  const qDotV = crankPinPosition[0] * axisV[0] + crankPinPosition[1] * axisV[1];
  const L2MinusQDotV2 = rodLengthMm * rodLengthMm - qDotV * qDotV;
  const sqrtTerm = Math.sqrt(Math.max(0, L2MinusQDotV2));
  const pistonOffsetMm = qDotU + sqrtTerm;

  // 피스톤 속도/가속도 (크랭크 각도 기준 미분 → RPM 변환)
  const omega = (rpm / 60) * 360; // deg/s
  const sinTerm = Math.sin(crankPinRad);
  const cosTerm = Math.cos(crankPinRad);
  const denom = sqrtTerm === 0 ? 1e-6 : sqrtTerm;

  // ds/dθ (mm/deg)
  const dsdTheta =
    -crankRadiusMm * sinTerm -
    (crankRadiusMm * crankRadiusMm * sinTerm * cosTerm) / denom;
  const pistonVelocityMmS = dsdTheta * omega;

  // d²s/dθ² (mm/deg²) — 가속도 계산
  const d2sdTheta2 =
    -crankRadiusMm * cosTerm +
    (crankRadiusMm * crankRadiusMm * (cosTerm * cosTerm - sinTerm * sinTerm)) /
      (denom * denom);
  const pistonAccelerationMmS2 = d2sdTheta2 * omega * omega;

  // 커넥팅 로드 각도 (크랭크핀 ↔ 피스톤 핀 연결)
  const pinX = pistonOffsetMm * axisU[0];
  const pinY = pistonOffsetMm * axisU[1];
  const dx = pinX - crankPinPosition[0];
  const dy = pinY - crankPinPosition[1];
  const rodAngleDeg = mod360((Math.atan2(dy, dx) * 180) / Math.PI);

  return {
    pistonOffsetMm,
    pistonVelocityMmS,
    pistonAccelerationMmS2,
    crankPinPosition,
    rodAngleDeg,
    rodLengthMm,
  };
}

/** 커넥팅 로드 길이 상수 확인 (중간-중간 거리) */
export function verifyRodLength(
  crankPin: [number, number],
  pistonPin: [number, number],
): number {
  const dx = pistonPin[0] - crankPin[0];
  const dy = pistonPin[1] - crankPin[1];
  return Math.sqrt(dx * dx + dy * dy);
}