import * as THREE from 'three';

/**
 * V8 크랭크각 → 모든 피스톤/연결봉/밸브 상태 계산.
 *
 * 좌표계 (Three.js 관례):
 *  - Y: 엔진 종축 = 크랭크축 방향 (크랭크축은 Y축을 따라 회전)
 *  - X: 좌우 (뱅크 방향, ±45° 경사)
 *  - Z: 전후
 *
 * 크랭크핀은 크랭크축에 수직인 X-Z 평면에서 반경 r로 회전한다.
 * 실린더 축 u는 Y축에서 ±45°로 기울어진 단위벡터이다.
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

/** 엔진 기하학 상수 (단위: 미터, 시각화 스케일) */
export interface EngineGeometry {
  /** 크랭크 반경 (스트로크/2) */
  crankRadius: number;
  /** 연결봉 중심-중심 길이 */
  rodLength: number;
  /** 보어 지름 */
  boreDiameter: number;
  /** 피스톤 높이 (헤드 + 스커트) */
  pistonHeight: number;
  /** 피스톤 핀 지름 */
  pinDiameter: number;
  /** 크랭크핀 지름 */
  crankPinDiameter: number;
  /** 크랭크 주널 지름 */
  mainJournalDiameter: number;
  /** 크랭크 웹 두께 */
  webThickness: number;
  /** 크랭크축 길이 (주널 간) */
  crankAxisLength: number;
  /** 크랭크핀 ↔ 크랭크축 오프셋 (크랭크핀이 축에서 떨어진 거리) */
  crankPinOffset: number;
}

/** 실린더 정의 */
export interface CylinderDef {
  /** 실린더 번호 1..8 */
  id: number;
  /** 뱅크: 0 = 좌뱅크(1,3,5,7), 1 = 우뱅크(2,4,6,8) */
  bank: 0 | 1;
  /** 크랭크핀 인덱스 0..3 (같은 핀을 공유하는 실린더는 180° 위상차) */
  crankPinIndex: number;
  /** 크랭크 위상 오프셋 (라디안) — 크랭크핀 기준 이 실린더의 피스톤이 TDC에 도달하는 시점 */
  phaseOffset: number;
  /** 720° 사이클 내 이 실린더의 압축 TDC 각도 (도) */
  tdcAngle: number;
}

/** 크랭크핀 위상 (도): 크랭크핀 0=0°, 1=90°, 2=180°, 3=270° (크로스플레인) */
export const CRANK_PIN_PHASES = [0, 90, 180, 270];

/** 실린더 번호 → 크랭크핀 매핑 (크로스플레인 V8) */
export const CYLINDER_TO_CRANKPIN: Record<number, number> = {
  1: 0, 2: 0,
  3: 1, 4: 1,
  5: 2, 6: 2,
  7: 3, 8: 3,
};

/** 발화 순서 (크랭크 90° 간격) */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2];

/** 실린더 정의 생성: 크로스플레인 V8, 발화순서 1-8-4-3-6-5-7-2 */
export function createCylinderDefs(): CylinderDef[] {
  const defs: CylinderDef[] = [];
  // 발화 순서대로 각 실린더의 TDC 각도 결정 (실린더 1 = 0° 기준)
  const tdcByCylinder = new Map<number, number>();
  FIRING_ORDER.forEach((cyl, i) => {
    tdcByCylinder.set(cyl, i * 90);
  });

  for (let cyl = 1; cyl <= 8; cyl++) {
    const bank: 0 | 1 = cyl % 2 === 1 ? 0 : 1; // 홀수 = 좌뱅크(1,3,5,7), 짝수 = 우뱅크(2,4,6,8)
    const crankPinIndex = CYLINDER_TO_CRANKPIN[cyl];
    const tdcAngle = tdcByCylinder.get(cyl)!;

    // 크랭크핀 위상 오프셋 φ 결정.
    //
    // 기하학: 크랭크핀 q(θ) = r·(cos(θ+φ), 0, sin(θ+φ)) (X-Z 평면 회전).
    // 실린더 축 u = (±s45, c45, 0) (X-Y 평면, ±45° 경사).
    // du = u·q = u_x·r·cos(θ+φ)  (u_y·q_y=0, u_z·q_z=0 이므로 X 성분만 남음).
    // TDC(피스톤 상사점) 조건: du 최대 → cos(θ+φ) = ±1.
    //
    // 좌뱅크(u_x = -s45): du = -s45·r·cos(θ+φ), 최대는 cos(θ+φ) = -1 → θ+φ = 180°.
    // 우뱅크(u_x = +s45): du = +s45·r·cos(θ+φ), 최대는 cos(θ+φ) = +1 → θ+φ = 0°.
    //
    // 실린더 N의 TDC 각도 tdcN 이 되려면 θ = tdcN:
    //   좌뱅크: tdcN + φ = 180° → φ = 180° - tdcN (mod 360)
    //   우뱅크: tdcN + φ = 0°   → φ = -tdcN (mod 360)
    //
    // 크로스플레인 검증 (같은 핀 공유 실린더의 간섭 회피):
    //   핀0: 실린더1(좌,tdc=0) φ=180°, 실린더2(우,tdc=630) φ=-630≡90° → 위상차 90°.
    //   핀1: 실린더3(좌,tdc=270) φ=-90≡270°, 실린더4(우,tdc=180) φ=-180≡180° → 차 90°.
    //   핀2: 실린더5(좌,tdc=450) φ=-270≡90°, 실린더6(우,tdc=360) φ=0° → 차 90°.
    //   핀3: 실린더7(좌,tdc=540) φ=-360≡0°, 실린더8(우,tdc=90) φ=-90≡270° → 차 90°.
    //   → 같은 크랭크핀에 붙은 두连杆는 축방향으로 90° 어긋나 있어 간섭이 없다.
    //     (크로스플레인 크랭크축의 핵심 구조 — 크랭크핀이 Y축과 평행하므로连杆가
    //      X-Z 평면에서 회전하며, 두 실린더가 90° 위상차를 가져야 축 간섭 회피.) ✓

    let phaseOffset: number;
    if (bank === 0) {
      phaseOffset = ((180 - tdcAngle) % 360 + 360) % 360;
    } else {
      phaseOffset = ((-tdcAngle) % 360 + 360) % 360;
    }

    defs.push({ id: cyl, bank, crankPinIndex, phaseOffset, tdcAngle });
  }
  return defs;
}

/** 크랭크핀 위치 계산 (X-Z 평면, 크랭크축 Y 기준) */
export function crankPinPosition(
  crankAngle: number,
  crankPinIndex: number,
  geometry: EngineGeometry,
  out: THREE.Vector3,
): THREE.Vector3 {
  const phase = CRANK_PIN_PHASES[crankPinIndex] * DEG;
  const angle = crankAngle + phase;
  // 크랭크핀은 X-Z 평면에서 회전 (크랭크축 Y에 수직)
  out.set(
    geometry.crankRadius * Math.cos(angle),
    0,
    geometry.crankRadius * Math.sin(angle),
  );
  return out;
}

/** 실린더 축 단위벡터 (bank: 0=좌(-45°), 1=우(+45°)) */
export function cylinderAxis(bank: 0 | 1, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(45 * DEG);
  const c = Math.cos(45 * DEG);
  if (bank === 0) out.set(-s, c, 0);
  else out.set(s, c, 0);
  return out;
}

/**
 * 실린더 축 u에 수직인 벡터 (3D).
 * 크랭크핀 q는 X-Z 평면에서 회전하므로, 수직 벡터는 Z 성분을 포함해야 한다.
 * u = (±s45, c45, 0) 에 수직인 벡터: v = (∓c45, -s45, 0) 또는 Z 성분 추가.
 * 실제로는 연결봉 길이 제약에 |q × u| (3D 수직 거리)를 사용하므로,
 * 이 함수는 u에 수직인 평면 내 벡터를 반환한다 (테스트/참고용).
 */
export function cylinderPerp(bank: 0 | 1, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(45 * DEG);
  const c = Math.cos(45 * DEG);
  if (bank === 0) out.set(-c, -s, 0); // u=(-s,c,0)에 수직: (-c,-s,0)·(-s,c,0)= cs-cs=0 ✓
  else out.set(c, -s, 0);
  return out;
}

/**
 * 슬라이더-크랭크 운동학: 피스톤 핀의 축방향 위치 s 계산.
 *
 *   s = dot(q, u) + sqrt(L² - |q × u|²)
 *
 * q: 크랭크핀 위치 (크랭크축 원점 기준, X-Z 평면에서 회전)
 * u: 실린더 축 단위벡터 (X-Y 평면 내, ±45° 경사)
 * L: 연결봉 중심-중심 길이
 *
 * 주의: 크랭크핀 q는 X-Z 평면에서 회전하지만 실린더 축 u는 X-Y 평면에 있으므로,
 * q의 Z 성분이 연결봉 길이에 기여한다. 따라서 3D 수직 거리 |q × u| = sqrt(|q|² - dot(q,u)²)
 * 를 사용해야 한다 (단순 X-Y 평면 내 수직 벡터로는 부족).
 *
 * 검증: |p - q|² = s² - 2s·dot(q,u) + |q|² = L²  (항상 성립)
 */
export function pistonPinPosition(
  crankAngle: number,
  cylinder: CylinderDef,
  geometry: EngineGeometry,
  out: THREE.Vector3,
): THREE.Vector3 {
  const q = new THREE.Vector3();
  crankPinPosition(crankAngle, cylinder.crankPinIndex, geometry, q);

  const u = cylinderAxis(cylinder.bank, new THREE.Vector3());

  const du = q.dot(u);
  // 3D 수직 거리의 제곱: |q × u|² = |q|² - dot(q,u)²
  const perpDistSq = q.lengthSq() - du * du;
  const disc = geometry.rodLength * geometry.rodLength - perpDistSq;
  // 기하학적 한계 (연결봉이 실린더 축에서 너무 멀리 벗어난 경우) — 안전 클램프
  const s = du + Math.sqrt(Math.max(0, disc));

  out.copy(u).multiplyScalar(s);
  return out;
}

/**
 * 피스톤 핀 속도 (axis 방향, m/s).
 * s = dot(q,u) + sqrt(L² - |q×u|²) 의 θ 미분.
 *
 *   du/dθ = -ux·r·sin(θ+φ)
 *   d(perp)/dθ = r²ux²cos(θ+φ)sin(θ+φ) / perp
 *   ds/dθ = du/dθ + d(perp)/dθ
 *   velocity = ds/dθ · ω
 */
export function pistonPinVelocity(
  crankAngle: number,
  cylinder: CylinderDef,
  geometry: EngineGeometry,
  omega: number,
): number {
  const phase = CRANK_PIN_PHASES[cylinder.crankPinIndex] * DEG;
  const a = crankAngle + phase;
  const r = geometry.crankRadius;
  const s45 = Math.sin(45 * DEG);
  const sign = cylinder.bank === 0 ? -1 : 1; // u_x = sign·s45
  const ux = sign * s45;

  const cosA = Math.cos(a);
  const sinA = Math.sin(a);

  // du/dθ
  const du = -ux * r * sinA;

  // 수직 거리 perp = sqrt(|q|² - du²) = r·sqrt(1 - ux²cos²a)
  const perpDistSq = r * r * (1 - ux * ux * cosA * cosA);
  const perp = Math.sqrt(Math.max(0, perpDistSq));

  // d(perp)/dθ = (perpDistSq')/(2·perp), perpDistSq' = 2r²ux²cos(a)sin(a)
  const dPerp = (r * r * ux * ux * cosA * sinA) / perp;

  const ds = du + dPerp;
  return ds * omega;
}

/** 실린더 상태 (4스트로크) */
export enum StrokeState {
  Intake = 0,
  Compression = 1,
  Power = 2,
  Exhaust = 3,
}

/**
 * 720° 사이클 내 실린더 상태 및 밸브 리프트 계산.
 * cycleAngle: 크랭크각 (0..720°)
 * tdcAngle: 이 실린더의 압축 TDC 각도
 */
export interface CylinderCycleState {
  stroke: StrokeState;
  /** 사이클 내 진행률 (0..1, 현재 스트로크 내) */
  strokeProgress: number;
  /** 흡기밸브 리프트 (0..1, 정규화) */
  intakeLift: number;
  /** 배기밸브 리프트 (0..1, 정규화) */
  exhaustLift: number;
  /** 실린더 내 피스톤 위치 (0=TDC, 1=BDC) */
  pistonPosition: number;
}

/** 밸브 타이밍 (도, 크랭크각 기준 — TDC=0°) */
export const VALVE_TIMING = {
  // 흡기밸브: TDC 이전 10° 열림 → BDC 이후 30° 닫힘 (총 280° 크랭크각)
  intakeOpenBeforeTDC: 10,
  intakeCloseAfterBDC: 30,
  // 배기밸브: BDC 이전 30° 열림 → TDC 이후 10° 닫힘 (총 280° 크랭크각)
  exhaustOpenBeforeBDC: 30,
  exhaustCloseAfterTDC: 10,
};

/**
 * 실린더의 4스트로크 상태 계산.
 * cycleAngle은 0..720° (0 = 실린더 N의 압축 TDC).
 */
export function getCylinderCycleState(
  cycleAngle: number,
  cylinder: CylinderDef,
): CylinderCycleState {
  // 이 실린더 기준 사이클 각도: 0 = 압축 TDC
  let rel = ((cycleAngle - cylinder.tdcAngle) % 720 + 720) % 720;

  // 스트로크 경계: 0=압축TDC, 180=폭발TDC(동력), 360=배기TDC(BDC→흡기), 540=흡기TDC
  // 실제로: 0..180 = 압축, 180..360 = 동력, 360..540 = 배기, 540..720 = 흡기
  let stroke: StrokeState;
  let strokeProgress: number;
  if (rel < 180) {
    stroke = StrokeState.Compression;
    strokeProgress = rel / 180;
  } else if (rel < 360) {
    stroke = StrokeState.Power;
    strokeProgress = (rel - 180) / 180;
  } else if (rel < 540) {
    stroke = StrokeState.Exhaust;
    strokeProgress = (rel - 360) / 180;
  } else {
    stroke = StrokeState.Intake;
    strokeProgress = (rel - 540) / 180;
  }

  // 밸브 리프트 계산 (사인 곡선 기반, 실제 캠 로브 형상 근사)
  const t = VALVE_TIMING;
  let intakeLift = 0;
  let exhaustLift = 0;

  // 흡기밸브: 열림 구간 [540 - t.intakeOpenBeforeTDC, 720 + t.intakeCloseAfterBDC] (mod 720)
  // = [530, 750≡30] — 흡기 TDC(540°) 전후
  const intakeStart = (540 - t.intakeOpenBeforeTDC + 720) % 720; // 530
  const intakeEnd = (540 + 180 + t.intakeCloseAfterBDC) % 720; // 750 ≡ 30
  intakeLift = valveLiftProfile(rel, intakeStart, intakeEnd);

  // 배기밸브: 열림 구간 [360 - t.exhaustOpenBeforeBDC, 540 + t.exhaustCloseAfterTDC]
  // = [330, 550] — 배기 TDC(360°) 전후... 실제로 배기 밸브는 BDC(360°) 전후 열림
  const exhaustStart = (360 - t.exhaustOpenBeforeBDC + 720) % 720; // 330
  const exhaustEnd = (540 + t.exhaustCloseAfterTDC) % 720; // 550
  exhaustLift = valveLiftProfile(rel, exhaustStart, exhaustEnd);

  // 피스톤 위치: 0=TDC, 1=BDC (상대 사이클 각도 기준)
  const pistonPosition = 0.5 - 0.5 * Math.cos(rel * DEG);

  return { stroke, strokeProgress, intakeLift, exhaustLift, pistonPosition };
}

/** 밸브 리프트 프로파일: 열림/닫힘 구간 내 사인 곡선 (0..1) */
function valveLiftProfile(rel: number, start: number, end: number): number {
  // start..end (mod 720) 구간 내 사인 곡선
  let d = ((rel - start) % 720 + 720) % 720;
  const duration = ((end - start) % 720 + 720) % 720;
  if (d > duration) return 0;
  // 사인 곡선: 0에서 시작, 중간에서 최대, 끝에서 0
  return Math.sin((d / duration) * Math.PI);
}

/** 크랭크각 → camshaft 각도 (cam = crank/2, 오프셋은 밸브 타이밍에 따라) */
export function camshaftAngle(crankAngle: number): number {
  return crankAngle / 2;
}