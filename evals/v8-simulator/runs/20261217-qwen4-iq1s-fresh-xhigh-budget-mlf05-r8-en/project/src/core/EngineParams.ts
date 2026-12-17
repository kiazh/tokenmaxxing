import * as THREE from 'three';

/**
 * 엔진 물리 파라미터 (SI 단위: 미터 / 라디안).
 * 실제 GM 90° V8 (4.4L)에 준하는 치수이며, 시각적 안정성을 위해
 * 일부는 표준값에서 변형 가능하도록 설계됨.
 */
export interface EngineGeometry {
  /** 뱅크 기울기 (각도, 라디안) — 90° V = 45° */
  bankAngle: number;
  /** 실린더 수 */
  numCylinders: number;
  /** 보어 지름 (미터) */
  boreDiameter: number;
  /** 스토크 (미터) — 크랭크 램의 지름 = 2 * 크랭크 반경 */
  stroke: number;
  /** 커맨드 로브 길이 (중심-중심, 미터) */
  rodLength: number;
  /** 뱅크 내 실린더 간격 (Z축, 미터) */
  cylinderSpacing: number;
  /** 피스턴 피핀 지름 (미터) */
  pinDiameter: number;
  /** 피스턴 전체 높이 (미터) */
  pistonHeight: number;
  /** 피스턴 피핀을 피스턴 하단에서까지의 거리 (미터) */
  pinToPistonBottom: number;
  /** 크랭크 주널 지름 (미터) */
  mainJournalDiameter: number;
  /** 크랭크 핀 지름 (미터) */
  crankPinDiameter: number;
  /** 크랭크 웹 두께 (미터) */
  webThickness: number;
  /** 플라이휠 지름 (미터) */
  flywheelDiameter: number;
  /** 밸브 스템 지름 (미터) */
  valveStemDiameter: number;
  /** 밸브 헤드 지름 (미터) */
  valveHeadDiameter: number;
  /** 밸브 리프트 최대값 (미터) */
  maxValveLift: number;
}

/** 기본 V8 파라미터 — GM 4.4L 90° V8에 준함 */
export const DEFAULT_ENGINE_GEOMETRY: EngineGeometry = {
  bankAngle: Math.PI / 4, // 45°
  numCylinders: 8,
  boreDiameter: 0.086, // 86mm
  stroke: 0.075, // 75mm
  rodLength: 0.12, // 120mm 중심-중심
  cylinderSpacing: 0.095, // 95mm 뱅크 내 실린더 간격
  pinDiameter: 0.022, // 22mm 피스턴 피핀
  pistonHeight: 0.07, // 70mm 피스턴 높이
  pinToPistonBottom: 0.025, // 피스턴 피핀을 하단에서까지
  mainJournalDiameter: 0.05, // 50mm 주널
  crankPinDiameter: 0.04, // 40mm 크랭크 핀
  webThickness: 0.018, // 18mm 웹
  flywheelDiameter: 0.3, // 300mm 플라이휠
  valveStemDiameter: 0.008, // 8mm 밸브 스템
  valveHeadDiameter: 0.03, // 30mm 밸브 헤드
  maxValveLift: 0.009, // 9mm 최대 리프트
};

/** 크랭크 반경 = 스토크 / 2 */
export function crankRadius(g: EngineGeometry): number {
  return g.stroke / 2;
}

/**
 * 실린더 축 방향 단위 벡터 (u_i).
 * cylinderIndex는 0-7 (1-based에서 변환).
 * 뱅크 A(1·3·5·7)는 +X, 뱅크 B(2·4·6·8)는 -X로 기울어짐.
 */
export function cylinderAxisUnit(g: EngineGeometry, cylinderIndex: number): THREE.Vector3 {
  const bank = cylinderIndex % 2 === 0 ? 0 : 1; // 0=뱅크A(+X), 1=뱅크B(-X)
  const s = Math.sin(g.bankAngle);
  const c = Math.cos(g.bankAngle);
  if (bank === 0) {
    return new THREE.Vector3(s, c, 0); // +X, +Y
  }
  return new THREE.Vector3(-s, c, 0); // -X, +Y
}

/** 실린더 축에 수직(수평) 벡터 v_i — XY 평면 내 u에 수직 */
export function cylinderAxisPerpendicular(g: EngineGeometry, cylinderIndex: number): THREE.Vector3 {
  const u = cylinderAxisUnit(g, cylinderIndex);
  // u에 수직인 방향: (-u.y, u.x, 0) — XY 평면 내
  return new THREE.Vector3(-u.y, u.x, 0).normalize();
}

/** 실린더 Z 위치 (뱅크 내 실린더 간격 * 그룹 오프셋) */
export function cylinderZPosition(g: EngineGeometry, cylinderIndex: number): number {
  const group = Math.floor(cylinderIndex / 2); // 0..3
  const offsets = [-1.5, -0.5, 0.5, 1.5];
  return offsets[group] * g.cylinderSpacing;
}

/**
 * 실린더 위상 φ_i (도).
 * 피어싱 순서 1→8→4→3→6→5→7→2, 90° 간격에서 유도:
 *   실린더 1의 압축 TDC = θ=0 이라 가정하면:
 *     φ_1 = 0°, φ_8 = -90° ≡ 270°, φ_4 = -180° ≡ 180°,
 *     φ_3 = -270° ≡ 90°, φ_6 = 0°, φ_5 = -450° ≡ 270°,
 *     φ_7 = -540° ≡ 180°, φ_2 = -630° ≡ 90°.
 *   결과: φ = {1:0, 2:90, 3:90, 4:180, 5:270, 6:0, 7:180, 8:270} (도)
 */
export function cylinderPhaseDeg(cylinderNumber: number): number {
  const phases: Record<number, number> = {
    1: 0, 2: 90, 3: 90, 4: 180, 5: 270, 6: 0, 7: 180, 8: 270,
  };
  return phases[cylinderNumber] ?? 0;
}

/** 실린더 번호 (1-8) → 뱅크 (0=뱅크A(+X), 1=뱅크B(-X)) */
export function cylinderBank(cylinderNumber: number): number {
  return cylinderNumber % 2 === 1 ? 0 : 1; // 홀수=뱅크A, 짝수=뱅크B
}

/** 실린더 번호 → Z 위치 (0-7 인덱스 기준) */
export function cylinderZ(cylinderNumber: number): number {
  const idx = cylinderNumber - 1; // 0-7
  return cylinderZPosition(DEFAULT_ENGINE_GEOMETRY, idx);
}

/** 크랭크 핀 그룹 (0-3) — 실린더 번호에서 */
export function crankPinGroup(cylinderNumber: number): number {
  return Math.floor((cylinderNumber - 1) / 2); // 0..3
}

/** 피어싱 순서 (1-based 배열) — GM 90° V8 */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

/** 피어싱 간격 (도) — 90° */
export const FIRING_INTERVAL_DEG = 90;

/** 전체 사이클 (도) — 720° */
export const CYCLE_DEG = 720;

/** 크랭크 주널 위상 (도) — 크로스 플레인 V8: 주널은 핀과 90° 간격 */
export function mainJournalPhaseDeg(pinIndex: number): number {
  // 크로스 플레인: 주널은 크랭크 핀과 90° 오프셋 (핀1=0°, 주널1=90° 등)
  return ((pinIndex * 2 + 1) * 90) % 360;
}