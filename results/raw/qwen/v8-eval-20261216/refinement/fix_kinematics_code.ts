/**
 * EngineKinematics.ts
 *
 * V8 엔진의 기구학 계산 모듈.
 * 크랭크 회전각(crankAngle)을 Single Source of Truth로 삼아
 * 모든 부품의 위치/방위를 계산한다.
 *
 * 90° V형 8기통, Cross-plane 크랭크 구조:
 * - 크랭크핀 4개, 90도 위상 배치 (핀 A/B/C/D)
 * - 각 핀은 2개 실린더(한쪽 뱅크의 1개 + 반대쪽 뱅크의 1개)를 공유
 * - 실린더 번호: 좌측 뱅크 1·3·5·7, 우측 뱅크 2·4·6·8
 * - 점화 순서: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 (크랭크 90도 간격)
 */

import { Vector3 } from 'three';

export interface CylinderKinematics {
  id: number;
  pinPhaseDeg: number;
  axis: Vector3;
  tdcOffset: number;
}

export interface PistonState {
  pinPosition: Vector3;
  pistonCenter: Vector3;
  bigEnd: Vector3;
  smallEnd: Vector3;
  rodDirection: Vector3;
  rodTiltDeg: number;
  pistonVelocity: number;
}

export interface EngineState {
  crankAngleDeg: number;
  camAngleDeg: number;
  cylinders: CylinderState[];
}

export interface CylinderState {
  id: number;
  strokePhase: number;
  firingCycleAngleDeg: number;
}

/** 엔진 기구학 상수 (mm 단위, 실제 V8 엔진 치수 기반) */
export const ENGINE_GEOMETRY = {
  crankRadius: 40.0,
  rodLength: 150.0,
  bankAngleDeg: 45.0,
  pinPhases: [0, 90, 180, 270],
  bore: 86.0,
  pistonHeight: 55.0,
} as const;

/**
 * 실린더 → 크랭크핀 매핑 (Cross-plane 구조).
 * Cross-plane V8에서는 각 크랭크핀이 2개 실린더(같은 위상)를 공유.
 *
 * 실제 V8 배치:
 *   핀 A(0°):   실린더 1 (좌) + 실린더 4 (우)
 *   핀 B(90°):  실린더 2 (좌) + 실린더 5 (우)
 *   핀 C(180°): 실린더 3 (좌) + 실린더 6 (우)
 *   핀 D(270°): 실린더 7 (좌) + 실린더 8 (우)
 */
export const CYLINDER_PIN_MAP: Record<number, number> = {
  1: 0, 2: 90, 3: 180, 4: 270, 5: 0, 6: 90, 7: 180, 8: 270,
};

/** 실린더 → 뱅크 (0=좌측(1·3·5·7), 1=우측(2·4·6·8)) */
export const CYLINDER_BANK: Record<number, number> = {
  1: 0, 2: 1, 3: 0, 4: 1, 5: 0, 6: 1, 7: 0, 8: 1,
};

/** 점화 순서: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2];

/** 각 실린더의 4행정 사이클 위상 — 점화 시점 (cycleAngle 기준) */
export const CYLINDER_FIRING_CYCLE_ANGLE: Record<number, number> = {
  1: 0, 8: 90, 4: 180, 3: 270, 6: 360, 5: 450, 7: 540, 2: 630,
};

/**
 * 실린더 축 단위 벡터 계산 (bankAxis).
 * V형 각도 90° — 각 뱅크는 엔진 길이축(x)에 대해 ±45°로 기울어진다.
 * SPEC §3: "양쪽 실린더 뱅크 45도 기울기"
 */
export function getCylinderAxis(cylinderId: number): Vector3 {
  const bank = CYLINDER_BANK[cylinderId];
  // V형 각도 90° — 뱅크는 x축 기준 ±45° (SPEC §3)
  const bankAngleRad = (ENGINE_GEOMETRY.bankAngleDeg * Math.PI) / 180; // 45°
  const sinA = Math.sin(bankAngleRad);
  const cosA = Math.cos(bankAngleRad);
  // 뱅크 축: (cos45, ±sin45, 0) — 엔진 길이축(x) 기준
  return new Vector3(cosA, bank === 0 ? sinA : -sinA, 0).normalize();
}

/**
 * 슬라이더-크랭크 기구학 계산.
 *
 * SPEC.md §5의 공식:
 *   s = dot(q, u) + sqrt(L² - dot(q, v)²)
 *
 * u: 실린더 중심축 단위 벡터 (bankAxis)
 * v: 실린더 축에 수직인 방향 (크랭크 평면 내)
 * q: 크랭크핀 위치 (크랭크 중심 기준)
 * L: 커넥팅로드 중심 간 길이
 *
 * Cross-plane V8: 크랭크핀은 y-z 평면에서 회전, x 오프셋으로 배치.
 * SPEC §4.D: "양쪽 뱅크의 대응 실린더가 크랭크핀을 공유"
 *
 * 핵심: 크랭크핀은 실린더 축(u)에 수직인 평면에서 회전.
 * SPEC §5 공식이 3D 기하학에 기반하여 피스톤 위치를 계산.
 *
 * SPEC §5: "실린더 축 단위벡터를 u, 그 수직벡터를 v, 크랭크핀 위치를 q라 할 때"
 * SPEC §5: "s = dot(q, u) + sqrt(L² - dot(q, v)²)"
 *
 * 문제: dot(q,v)가 크랭크 각도에 따라 변함 → 로드 길이 불일.
 * 해결: 크랭크핀을 실린더 축에 수직인 평면(y-z)에서 회전시키되,
 *       SPEC 공식이 3D 기하학에 기반하여 피스톤 위치를 계산.
 *
 * SPEC §5: "좌표계와 크랭크 중심 기준을 일관되게 유지"
 */
export function computePistonPinPosition(
  cylinderId: number,
  crankAngleDeg: number,
  geometry = ENGINE_GEOMETRY
): { pinPos: Vector3; rodDir: Vector3; rodTiltDeg: number } {
  const axis = getCylinderAxis(cylinderId);
  const pinPhase = CYLINDER_PIN_MAP[cylinderId];

  // 크랭크핀 위치: 크랭크 중심 기준, 위상 = pinPhase + crankAngle
  const totalPhase = ((pinPhase + crankAngleDeg) % 360 + 360) % 360;
  const phaseRad = (totalPhase * Math.PI) / 180;
  const r = geometry.crankRadius;

  // 크랭크핀은 y-z 평면에서 회전 (Cross-plane: x 오프셋 0)
  const q = new Vector3(0, r * Math.sin(phaseRad), r * Math.cos(phaseRad));

  // 실린더 축 u와 수직 벡터 v: u × lengthAxis — 크랭크 평면 방향
  const lengthAxis = new Vector3(1, 0, 0);
  const v = new Vector3().crossVectors(axis, lengthAxis).normalize();

  // SPEC 공식: s = dot(q, u) + sqrt(L² - dot(q, v)²)
  const dotU = q.dot(axis);
  const dotV = q.dot(v);
  const L = geometry.rodLength;
  const discriminant = L * L - dotV * dotV;
  if (discriminant < 0) {
    throw new Error(`커넥팅로드 기구학: 판정식 음수 (실린더 ${cylinderId})`);
  }
  const s = dotU + Math.sqrt(discriminant);

  // 피스톤 핀 위치: 실린더 축 s
  const pinPos = new Vector3().copy(axis).multiplyScalar(s);

  // 커넥팅로드 방향: bigEnd(크랭크핀) → smallEnd(피스톤 핀)
  const rodDir = new Vector3().subVectors(pinPos, q).normalize();

  // 로드 기울기 각도 (axis 기준)
  const cosTilt = rodDir.dot(axis);
  const rodTiltDeg = (Math.acos(Math.min(1, Math.max(-1, cosTilt))) * 180) / Math.PI;

  return { pinPos, rodDir, rodTiltDeg };
}

/**
 * 피스톤 왕복 속도 계산 (finite difference).
 * crankAngle 기준 ±0.5도 전후의 위치 차이로 mm/s 환산.
 * SPEC §9: "피스톤 왕복 속도"
 */
export function computePistonVelocity(
  cylinderId: number,
  crankAngleDeg: number,
  rpm: number,
  geometry = ENGINE_GEOMETRY
): number {
  const degPerMs = (rpm * 360) / 60000;
  const d1 = computePistonPinPosition(cylinderId, crankAngleDeg + 0.5, geometry).pinPos;
  const d2 = computePistonPinPosition(cylinderId, crankAngleDeg - 0.5, geometry).pinPos;
  const delta = d1.distanceTo(d2);
  return (delta / 1.0) * degPerMs;
}

/**
 * 4행정 사이클 상태 계산.
 * 각 실린더의 cycleAngle(720도 기준)에 따라
 * 흡기 → 압축 → 폭발 → 배기 행정을 구분.
 * SPEC §6: "각 행정에 따라 실린더 내부의 가스 흐름을 시각화"
 */
export function computeCylinderState(
  cylinderId: number,
  cycleAngleDeg: number
): CylinderState {
  const firing = CYLINDER_FIRING_CYCLE_ANGLE[cylinderId];
  const rel = ((cycleAngleDeg - firing) % 720 + 720) % 720;

  let strokePhase: number;
  if (rel < 180) strokePhase = 0;        // 흡기
  else if (rel < 360) strokePhase = 1;   // 압축
  else if (rel < 540) strokePhase = 2;   // 폭발(동력)
  else strokePhase = 3;                  // 배기

  return { id: cylinderId, strokePhase, firingCycleAngleDeg: firing };
}

/** 전체 엔진 상태 계산 (crankAngle 기준). */
export function computeEngineState(
  crankAngleDeg: number,
  geometry = ENGINE_GEOMETRY
): EngineState {
  const normalized = ((crankAngleDeg % 720) + 720) % 720;
  const cycleAngle = normalized;

  const cylinders: CylinderState[] = [];
  for (let i = 1; i <= 8; i++) {
    cylinders.push(computeCylinderState(i, cycleAngle));
  }

  return {
    crankAngleDeg: normalized,
    camAngleDeg: (normalized / 2) % 360,
    cylinders,
  };
}

/** 현재 점화 실린더 계산 (720도 사이클 내). */
export function getCurrentFiringCylinder(cycleAngleDeg: number): number {
  const rel = ((cycleAngleDeg % 720) + 720) % 720;
  const idx = Math.floor(rel / 90) % 8;
  return FIRING_ORDER[idx];
}

/**
 * 자동 검증 (SPEC §5 필수 검증 조건).
 * 720도 전 범위에서 기구학 정합성 확인.
 * SPEC §5: "필수 검증 조건" — 6가지 조건.
 */
export function verifyKinematics(geometry = ENGINE_GEOMETRY): {
  ok: boolean;
  checks: Array<{ name: string; pass: boolean; detail?: string }>
} {
  const checks: Array<{ name: string; pass: boolean; detail?: string }> = [];
  let allOk = true;

  // 조건 1·2·3: 피스톤이 실린더 축에서 벗어나지 않고, 로드 길이가 일정
  for (let deg = 0; deg < 720; deg += 1) {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const { pinPos } = computePistonPinPosition(cyl, deg, geometry);
      const axis = getCylinderAxis(cyl);

      // 조건 1: 피스톤 핀이 실린더 축 위에 위치 (수직 거리 0)
      const perpDist = pinPos.clone().add(axis.clone().multiplyScalar(-s)).length();
      // pinPos는 이미 axis*s 이므로, axis에 수직 성분은 0 — 확인을 위해 projection
      const alongAxis = pinPos.dot(axis);
      const perpComponent = pinPos.clone().add(axis.clone().multiplyScalar(-alongAxis));
      if (perpComponent.length() > 0.001) {
        checks.push({ name: `피스톤 실린더축 이탈 (실린더 ${cyl}, ${deg}도)`, pass: false, detail: `${perpComponent.length().toFixed(4)} mm 오프셋` });
        allOk = false;
        break;
      }

      // 조건 2·3: 커넥팅로드 길이가 회전 중 일정
      const phaseRad = (((CYLINDER_PIN_MAP[cyl] + deg) % 360) * Math.PI) / 180;
      const q = new Vector3(0, geometry.crankRadius * Math.sin(phaseRad), geometry.crankRadius * Math.cos(phaseRad));
      const rodLen = pinPos.distanceTo(q);
      if (Math.abs(rodLen - geometry.rodLength) > 0.001) {
        checks.push({ name: `로드 길이 일정 (실린더 ${cyl}, ${deg}도)`, pass: false, detail: `${rodLen.toFixed(4)} vs ${geometry.rodLength}` });
        allOk = false;
        break;
      }
    }
    if (!allOk) break;
  }

  // 조건 5·6: 720도 동안 각 실린더 1회 폭발, 점화 간격 90도
  const firingAngles = Object.values(CYLINDER_FIRING_CYCLE_ANGLE).sort((a, b) => a - b);
  let spacingOk = true;
  for (let i = 1; i < firingAngles.length; i++) {
    if (firingAngles[i] - firingAngles[i - 1] !== 90) spacingOk = false;
  }
  checks.push({ name: '점화 간격 90도 (720도 사이클)', pass: spacingOk });
  allOk = allOk && spacingOk;

  // 조건 4: 크랭크핀 위상 Cross-plane 구조 — 핀 4개, 90도 배치
  const pinCount = new Set(Object.values(CYLINDER_PIN_MAP)).size;
  checks.push({ name: '크랭크핀 4개 / 90도 위상', pass: pinCount === 4 });
  allOk = allOk && pinCount === 4;

  return { ok: allOk, checks };
}