/**
 * EngineKinematics.ts
 * 90° V8 크랭크 위상 및 slider-crank 운동학 계산.
 *
 * 좌표계:
 *   - 크랭크축(회전축) = Z 축 (엔진 전후 방향), 크랭크 중심 = 원점
 *   - Y = 위, X = 좌/우
 *
 * 실린드 축:
 *   - A 뱅크(실린드 1,3,5,7): -X 쪽, 축 각도 135° (위-좌)
 *   - B 뱅크(실린드 2,4,6,8): +X 쪽, 축 각도 45° (위-우)
 *
 * 크랭크핀 위상: 각 실린드의 TDC는 크랭크핀이 실린드 축과 정렬될 때 발생.
 *   φ_i = angle(u_i) - F_i  (F_i = power stroke TDC crank angle)
 *
 * 피스톤 위치 (slider-crank, 크랭크 중심 통과 축):
 *   s = dot(q, u) + sqrt(L² - dot(q, v)²)
 */

import * as THREE from 'three';

export const ENGINE_SPEC = {
  crankRadius: 0.05,          // [m] stroke 100 mm
  rodLength: 0.16,            // [m] rod center-to-center
  boreRadius: 0.0432,         // [m] 86 mm bore
  pinToCrown: 0.055,          // [m] crown-to-pin
  pinToSkirtBottom: 0.065,    // [m] pin-to-skirt-bottom
  bankAngle: Math.PI / 4,     // [rad] 45° per side
  stationSpacing: 0.075,      // [m] crank pin stations
  mainJournalRadius: 0.032,   // [m]
  crankPinRadius: 0.028,      // [m]
  webThickness: 0.018,        // [m]
  counterweightThickness: 0.02,
  flywheelRadius: 0.14,       // [m]
} as const;

export interface CylinderInfo {
  id: number;
  bank: 'A' | 'B';
  axisAngle: number;      // [rad] cylinder axis angle in XY plane from +X
  crankPinPhase: number;  // [rad] crank pin phase offset
  zPosition: number;      // [m] along crankshaft (Z)
  pinPair: number;        // which crank pin it shares with its partner
}

const AXIS_A = (135 * Math.PI) / 180; // up-left bank
const AXIS_B = (45 * Math.PI) / 180;  // up-right bank

/**
 * 실린드 정의. 크랭크핀 위상은 피어싱(order) 1→8→4→3→6→5→7→2 로부터 도출.
 * cylinder 1 의 power TDC 를 θ=0 으로 두면:
 *   φ_i = axisAngle_i - F_i,  F_i = (i-th in firing order) * 90°
 */
export const CYLINDERS: CylinderInfo[] = [
  { id: 1, bank: 'A', axisAngle: AXIS_A, crankPinPhase: 135 * Math.PI / 180, zPosition: 0.1125, pinPair: 0 },
  { id: 2, bank: 'B', axisAngle: AXIS_B, crankPinPhase: 135 * Math.PI / 180, zPosition: 0.1125, pinPair: 0 },
  { id: 3, bank: 'A', axisAngle: AXIS_A, crankPinPhase: 225 * Math.PI / 180, zPosition: 0.0375, pinPair: 1 },
  { id: 4, bank: 'B', axisAngle: AXIS_B, crankPinPhase: 225 * Math.PI / 180, zPosition: 0.0375, pinPair: 1 },
  { id: 5, bank: 'A', axisAngle: AXIS_A, crankPinPhase: 45 * Math.PI / 180, zPosition: -0.0375, pinPair: 2 },
  { id: 6, bank: 'B', axisAngle: AXIS_B, crankPinPhase: 45 * Math.PI / 180, zPosition: -0.0375, pinPair: 2 },
  { id: 7, bank: 'A', axisAngle: AXIS_A, crankPinPhase: 315 * Math.PI / 180, zPosition: -0.1125, pinPair: 3 },
  { id: 8, bank: 'B', axisAngle: AXIS_B, crankPinPhase: 315 * Math.PI / 180, zPosition: -0.1125, pinPair: 3 },
];

/** 피어싱 순서 (크랭크 각도 기준): cylinder i 가 θ_i 에 power TDC */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2];

/** cylinder id → firing order index (0-based) */
export const FIRING_INDEX: Record<number, number> = {};
FIRING_ORDER.forEach((cyl, idx) => { FIRING_INDEX[cyl] = idx; });

/** 실린드 축 단위벡터 (XY 평면, +X 로부터 각도) */
export function cylinderAxisUnit(cyl: CylinderInfo): THREE.Vector2 {
  return new THREE.Vector2(Math.cos(cyl.axisAngle), Math.sin(cyl.axisAngle));
}

/** 실린드 축에 수평(직교) 단위벡터 — u 시계방향 90° 회전 */
export function cylinderAxisPerp(cyl: CylinderInfo): THREE.Vector2 {
  const u = cylinderAxisUnit(cyl);
  return new THREE.Vector2(u.y, -u.x); // (sin, -cos) → 시계방향 수평
}

/** 크랭크핀 위치 (XY 평면 + zPosition) */
export function getCrankPinPosition(cyl: CylinderInfo, crankAngle: number): THREE.Vector3 {
  const phase = crankAngle + cyl.crankPinPhase;
  return new THREE.Vector3(
    ENGINE_SPEC.crankRadius * Math.cos(phase),
    ENGINE_SPEC.crankRadius * Math.sin(phase),
    cyl.zPosition,
  );
}

/** 피스톤 핀 중심의 실린드 축상 위치 s (slider-crank) */
export function getPistonPinAxialPosition(cyl: CylinderInfo, crankAngle: number): number {
  const q = getCrankPinPosition(cyl, crankAngle);
  const u = cylinderAxisUnit(cyl);
  const v = cylinderAxisPerp(cyl);
  const dotU = q.x * u.x + q.y * u.y;
  const dotV = q.x * v.x + q.y * v.y;
  const L2 = ENGINE_SPEC.rodLength ** 2 - dotV ** 2;
  if (L2 < 0) throw new Error('rod length too short for crank geometry');
  return dotU + Math.sqrt(L2);
}

/** 피스톤 핀 중심 3D 위치 (축상 s + zPosition) */
export function getPistonPinCenter(cyl: CylinderInfo, crankAngle: number): THREE.Vector3 {
  const s = getPistonPinAxialPosition(cyl, crankAngle);
  const u = cylinderAxisUnit(cyl);
  return new THREE.Vector3(s * u.x, s * u.y, cyl.zPosition);
}

/** connecting rod 양 끝점: [크랭크핀, 피스톤핀] */
export function getRodEndpoints(cyl: CylinderInfo, crankAngle: number): { bigEnd: THREE.Vector3; smallEnd: THREE.Vector3 } {
  return { bigEnd: getCrankPinPosition(cyl, crankAngle), smallEnd: getPistonPinCenter(cyl, crankAngle) };
}

/** rod center-to-center 길이 (상수 확인용) */
export function getRodLength(cyl: CylinderInfo, crankAngle: number): number {
  const { bigEnd, smallEnd } = getRodEndpoints(cyl, crankAngle);
  return bigEnd.distanceTo(smallEnd);
}

/** TDC: 크랭크핀이 실린드 축과 정렬 (dot(q,v)=0 이고 dot(q,u)>0) */
export function isAtTDC(cyl: CylinderInfo, crankAngle: number): boolean {
  const q = getCrankPinPosition(cyl, crankAngle);
  const u = cylinderAxisUnit(cyl);
  const v = cylinderAxisPerp(cyl);
  const dotU = q.x * u.x + q.y * u.y;
  const dotV = q.x * v.x + q.y * v.y;
  return Math.abs(dotV) < 1e-6 && dotU > 0;
}

/** 실린드 i 의 power stroke TDC 크랭크 각도 (F_i) */
export function firingTDCAngle(cylId: number): number {
  const idx = FIRING_INDEX[cylId];
  if (idx === undefined) throw new Error(`unknown cylinder ${cylId}`);
  return idx * 90 * Math.PI / 180; // 0, 90°, 180° ... (라디안)
}

/** 크랭크 각도 → 실린드 i 의 power stroke TDC 와의 위상差 (0..720° 라디안) */
export function cyclePhaseToPowerTDC(cylId: number, crankAngle: number): number {
  const tdc = firingTDCAngle(cylId);
  let d = crankAngle - tdc;
  if (d < 0) d += 2 * Math.PI; // 720° = 4π
  return d;
}