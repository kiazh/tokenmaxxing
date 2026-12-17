/**
 * 엔진 구조 및 기하학 상수.
 * 좌표계: X = 좌/우( lateral ), Y = 위( 수직 ), Z = 엔진 전장( 크랭크축 방향 ).
 * 모든 길이는 미터(m), 각도는 라디안 단위로 변환되어 사용.
 */

export const BANK_ANGLE_DEG = 45; // 뱅크가 수직에서 치우친 각도 (90° V)
export const CRANK_RADIUS_M = 0.045; // 크랭크 람( stroke/2 ), 실린더 피스톤 행거
export const ROD_LENGTH_M = 0.165; // 커맨드 로브 중심-중심 길이 (L)
export const MAX_VALVE_LIFT_M = 0.011; // 밸브 최대 리프트

export const CYLINDER_BORE_M = 0.086; // 보어 지름 (시각적)
export const PISTON_HEIGHT_M = 0.052; // 피스톤 헤드 높이
export const PISTON_SKIRT_LENGTH_M = 0.045;

// 크랭크핀 Z 위치: 4개 핀, 각 핀은 두 실린더(한 뱅크의 좌/우)가 공유.
// Note: 핀 Z는 실린더 Z와 일치 (axial 간섭 없음, 로브 길이 상수).
export const CRANK_PIN_Z = [-0.18, -0.06, 0.06, 0.18];

// 크랭크 주저널 Z 위치 (주저널은 핀과 같은 축 상수)
export const MAIN_JOURNAL_Z = [-0.48, -0.24, 0, 0.24, 0.48];

// 실린더 중심 Z 간격
export const CYLINDER_SPACING_M = 0.12;

// 밸브 개폐 타이밍 (크랭크 각도 기준, 720° 사이클)
export const VALVE_TIMING_DEG: Record<'intake' | 'exhaust', {
  openBeforeTDC: number; // 압축 TDC 이전 오픈
  closeAfterTDC: number; // TDC 이후 클로즈
  openBeforeBDC: number; // 인테이크/익조 BDC 이전 오픈
  closeAfterBDC: number;
}> = {
  intake: { openBeforeTDC: 12, closeAfterTDC: 108, openBeforeBDC: 12, closeAfterBDC: 108 },
  exhaust: { openBeforeTDC: 12, closeAfterTDC: 108, openBeforeBDC: 12, closeAfterBDC: 108 },
};

// 배기/인테이크 밸브 시야각 (캠 로프 각도)
export const CAM_LOBE_HALF_WIDTH_DEG = 30;

// 배기 매니 fold...
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2]; // 크랭크 90° 간격으로 발화

// 실린더 번호 -> 뱅크 (좌: 1,3,5,7 / 우: 2,4,6,8)
export const BANK_OF_CYLINDER: Record<number, BankSide> = {
  1: 'L', 2: 'R', 3: 'L', 4: 'R', 5: 'L', 6: 'R', 7: 'L', 8: 'R',
};

export type BankSide = 'L' | 'R';

export interface CylinderGeometry {
  /** 실린더 번호 */
  number: number;
  /** 뱅크 (L 또는 R) */
  bank: BankSide;
  /** 실린더 중심 Z 위치 */
  zCenter: number;
  /** 실린더 축 방향 벡터 (정규화, u) */
  axis: { x: number; y: number; z: number };
  /** 실린더 축 상 기준점 (p0, 축선 위 점) */
  axisRef: { x: number; y: number; z: number };
  /** 이 실린더를 구동하는 크랭크핀 인덱스 (0..3) */
  crankPinIndex: number;
  /** 크랭크핀 위상 (라디안, 크랭크 기준 각도) */
  pinPhase: number;
  /** 발화(파워) 타이밍: 크랭크 각도 (0..720) */
  fireAngle: number;
}

/**
 * 실린더 기하학 계산.
 * - 축선은 원점(크랭크 중심)을 통과하는 직선: 점 = p0 + s·u, p0 = (0,0,z_i)
 * - 크랭크핀 q = (R cos(ψ+θ), R sin(ψ+θ), z_k)
 * - 피스톤 핀 중심 s = dot(q,u) + sqrt(L² - e²) (슬라이더-크랭크)
 */
export function buildCylinderGeometry(): CylinderGeometry[] {
  const half = Math.PI / 4; // 45°
  const sin = Math.sin(half);
  const cos = Math.cos(half);

  const cylinders: CylinderGeometry[] = [];

  // 발화 순서: 각 실린더는 90° 간격으로 발화 (720° 사이클)
  const fireAngles = new Map<number, number>();
  FIRING_ORDER.forEach((cyl, idx) => {
    fireAngles.set(cyl, idx * 90);
  });

  for (let n = 1; n <= 8; n++) {
    const bank: BankSide = BANK_OF_CYLINDER[n];
    // 뱅크 내 실린더 순서: 좌(1,3,5,7) / 우(2,4,6,8) -> Z 위치
    const bankCyls = bank === 'L' ? [1, 3, 5, 7] : [2, 4, 6, 8];
    const posInBank = bankCyls.indexOf(n); // 0..3
    const zCenter = (posInBank - 1.5) * CYLINDER_SPACING_M;

    // 실린더 축 방향: 좌뱅크는 (-sin45, cos45, 0), 우뱅크는 (+sin45, cos45, 0)
    const axis = bank === 'L'
      ? { x: -sin, y: cos, z: 0 }
      : { x: sin, y: cos, z: 0 };

    // 축선 위 기준점: (0, 0, zCenter) — 크랭크 중심축(Z) 위에 놓인 점
    const axisRef = { x: 0, y: 0, z: zCenter };

    // 크랭크핀 매핑: 실린더 n은 핀 (n-1)/2 ...
    // 핀 0: 실린더 1&2, 핀 1: 3&4, 핀 2: 5&6, 핀 3: 7&8
    const crankPinIndex = Math.floor((n - 1) / 2);

    // 크랭크핀 위상: 동적 계산 — 발화 각도(C_fire)에 맞춰 컴프레션 TDC 정렬.
    // ψ = α_u - C_fire (mod 2π), θ_ref = 0. -> 실린더의 컴프레션 TDC가 발화 각도와 일치.
    const alphaU = Math.atan2(axis.y, axis.x);
    const fireRad = ((fireAngles.get(n) ?? 0) * Math.PI) / 180;
    const pinPhase = ((alphaU - fireRad) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);

    cylinders.push({
      number: n,
      bank,
      zCenter,
      axis,
      axisRef,
      crankPinIndex,
      pinPhase,
      fireAngle: fireAngles.get(n) ?? 0,
    });
  }

  return cylinders;
}

/**
 * 실린더 축 방향에 수직인 벡터 v (u에 수직, z축과 u의 외적 -> v).
 * u = (ux, uy, 0) 이면 v = (-uy, ux, 0) (또는 외적 u×z = (uy, -ux, 0)).
 */
export function perpendicularToAxis(axis: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  // u × z = (uy*1 - 0, 0 - ux*1, ux*0 - uy*0) = (uy, -ux, 0)
  return { x: axis.y, y: -axis.x, z: 0 };
}

/**
 * 슬라이더-크랭크 운동학: 피스톤 핀 중심의 축선 위 위치 s.
 * s = dot(q, u) + sqrt(L² - dot(q, v)²)
 * q는 크랭크핀 중심 (크랭크 기준 좌표), u/v는 실린더 축/수직 벡터.
 */
export function pistonAxialPosition(
  q: { x: number; y: number; z: number },
  u: { x: number; y: number; z: number },
  v: { x: number; y: number; z: number },
  rodLength: number,
): number {
  const d = q.x * u.x + q.y * u.y + q.z * u.z;
  const e = q.x * v.x + q.y * v.y + q.z * v.z;
  const disc = rodLength * rodLength - e * e;
  if (disc < 0) {
    // 실린더 축이 크랭크핀 궤적에 닿는 경우 (지연/간섭) — 클램프
    return d + Math.sqrt(Math.max(disc, 1e-6));
  }
  return d + Math.sqrt(disc);
}

/**
 * 실린더의 TDC(압축) 각도: 피스톤이 최대 s에 도달하는 크랭크 각도.
 * d(θ) = R cos(ψ + θ - α_u) 이 최대 -> ψ + θ = α_u -> θ = α_u - ψ (mod 2π)
 */
export function cylinderTDCAngle(cyl: CylinderGeometry): number {
  const alphaU = Math.atan2(cyl.axis.y, cyl.axis.x); // u의 XY 평면 각도
  return ((alphaU - cyl.pinPhase) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
}

/**
 * 실린더의 BDC(배기) 각도: TDC + π.
 */
export function cylinderBDCAngle(cyl: CylinderGeometry): number {
  return (cylinderTDCAngle(cyl) + Math.PI) % (2 * Math.PI);
}