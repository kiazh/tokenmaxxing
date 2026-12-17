/**
 * Metrics.ts
 * 피스톤 왕복 운동 지표 계산 (위치, 속도, 가속도).
 * slider-crank kinematics 기반 — 실제 rod 길이를 반영.
 */

import { ENGINE_SPEC, CylinderInfo } from './EngineKinematics';

export interface PistonMetrics {
  position: number;   // [m] 피스톤 핀 중심의 실린드 축상 위치 s
  velocity: number;   // [m/s] 축상 속도
  acceleration: number; // [m/s²] 축상 가속도
}

/**
 * 피스톤 지표 계산. crankAngle (라디안), omega (크랭크 각속도 rad/s) 기준.
 *
 * 해석적 해:
 *   u·q = r cos(δ),  v·q = -r sin(δ),  δ = θ + φ - α
 *   s = r cos δ + sqrt(L² - r² sin² δ)
 *   ds/dθ = ω [ -r sin δ - r² sin δ cos δ / root ]
 *   d²s/dθ² = ω² [ -r cos δ - r²(cos²δ - sin²δ)/root + r⁴ sin²δ cos²δ/root³ ]
 */
export function computePistonMetrics(cyl: CylinderInfo, crankAngle: number, omega: number): PistonMetrics {
  const delta = crankAngle + cyl.crankPinPhase - cyl.axisAngle;
  const r = ENGINE_SPEC.crankRadius;
  const L = ENGINE_SPEC.rodLength;
  const sinD = Math.sin(delta);
  const cosD = Math.cos(delta);
  const root = Math.sqrt(Math.max(0, L ** 2 - (r * sinD) ** 2));

  const s = r * cosD + root;
  const velocity = omega * (-r * sinD - (r ** 2 * sinD * cosD) / root);
  const acceleration = omega ** 2 * (
    -r * cosD
    - (r ** 2 * (cosD ** 2 - sinD ** 2)) / root
    + (r ** 4 * sinD ** 2 * cosD ** 2) / (root ** 3)
  );

  return { position: s, velocity, acceleration };
}