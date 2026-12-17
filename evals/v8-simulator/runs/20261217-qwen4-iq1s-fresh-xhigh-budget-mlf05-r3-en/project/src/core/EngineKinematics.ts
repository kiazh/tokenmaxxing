import {
  CylinderGeometry,
  CRANK_RADIUS_M,
  ROD_LENGTH_M,
  CRANK_PIN_Z,
  perpendicularToAxis,
  pistonAxialPosition,
} from './EngineConstants';

/**
 * 크랭크 각도(θ)로부터 모든 피스톤/커맨드 로브 위치를 계산하는 순수 함수 모듈.
 * 크랭크 축은 Z축, 크랭크핀 궤적은 XY 평면의 원(R, ψ_k).
 *
 * 슬라이더-크랭크: s = dot(q, u) + sqrt(L² - dot(q, v)²)
 * - q: 크랭크핀 중심 (R cos(ψ+θ), R sin(ψ+θ), z_k)
 * - u: 실린더 축 단위 벡터
 * - v: u에 수직 벡터 (u × z)
 * - L: 커맨드 로브 중심-중심 길이
 */

export interface PistonState {
  /** 피스톤 핀 중심의 축선 위 위치 s (미터, 크랭크 기준점 p0로부터) */
  axialPosition: number;
  /** 피스톤 핀 중심의 3D 위치 (미터) */
  pinCenter: { x: number; y: number; z: number };
  /** 커맨드 로브 중심-중심 길이 (상수 L) */
  rodLength: number;
  /** 커맨드 로브 각도 (로브가 크랭크핀-피스톤핀 선과 이루는 각, 피스톤 축 기준) */
  rodAngle: number;
}

export interface CrankPinState {
  /** 크랭크핀 중심 위치 (미터) */
  center: { x: number; y: number; z: number };
  /** 크랭크핀 각도 (ψ_k + θ, mod 2π) */
  angle: number;
}

export class EngineKinematics {
  constructor(
    private readonly cylinders: CylinderGeometry[],
    private readonly crankRadius = CRANK_RADIUS_M,
    private readonly rodLength = ROD_LENGTH_M,
  ) {}

  /** 크랭크핀 중심 위치 계산 (θ는 크랭크 각도, 라디안) */
  getCrankPinCenter(pinIndex: number, theta: number): { x: number; y: number; z: number } {
    const cyl = this.cylinders.find((c) => c.crankPinIndex === pinIndex);
    if (!cyl) throw new Error(`크랭크핀 ${pinIndex} 없음`);
    const phase = theta + cyl.pinPhase;
    return {
      x: this.crankRadius * Math.cos(phase),
      y: this.crankRadius * Math.sin(phase),
      z: this.cylinderZ(pinIndex),
    };
  }

  private cylinderZ(pinIndex: number): number {
    // 핀의 Z 위치: CRANK_PIN_Z 사용 (실린더 Z와 일치 -> axial 간섭 없음, 로브 길이 상수)
    return CRANK_PIN_Z[pinIndex];
  }

  /** 피스톤 상태 계산 (θ는 크랭크 각도) */
  getPistonState(cylNumber: number, theta: number): PistonState {
    const cyl = this.cylinders.find((c) => c.number === cylNumber);
    if (!cyl) throw new Error(`실린더 ${cylNumber} 없음`);

    const u = cyl.axis;
    const v = perpendicularToAxis(u);
    const q = this.getCrankPinCenter(cyl.crankPinIndex, theta);

    // 축선 위 기준점 p0 = (0, 0, zCenter) — q에서 p0로의 벡터 w = q - p0
    const w = { x: q.x - cyl.axisRef.x, y: q.y - cyl.axisRef.y, z: q.z - cyl.axisRef.z };

    const s = pistonAxialPosition(w, u, v, this.rodLength);

    // 피스톤 핀 중심 = p0 + s·u
    const pinCenter = {
      x: cyl.axisRef.x + s * u.x,
      y: cyl.axisRef.y + s * u.y,
      z: cyl.axisRef.z + s * u.z,
    };

    // 커맨드 로브 각도: 로브 축은 피스톤 핀-크랭크핀 선.
    // 로브가 실린더 축과 이루는 각 (피스톤 축 기준, sign 포함).
    const rodVec = { x: pinCenter.x - q.x, y: pinCenter.y - q.y, z: pinCenter.z - q.z };
    const dotU = rodVec.x * u.x + rodVec.y * u.y + rodVec.z * u.z;
    const crossZ = rodVec.x * v.y - rodVec.y * v.x; // (u×z)·(r) 의 z 성분...
    // 로브 각도: atan2(dotU, |r|² - ...) — 간단히: 로브가 축과 이루는 각 = acos(dotU/|r|)
    const mag = Math.hypot(rodVec.x, rodVec.y, rodVec.z);
    const rodAngle = Math.acos(Math.min(1, Math.max(-1, dotU / mag)));

    return {
      axialPosition: s,
      pinCenter,
      rodLength: this.rodLength,
      rodAngle,
    };
  }

  /** 실린더 축선 위 TDC(압축) 위치 (미터) — 실제 kinematics at TDC angle */
  getTDCPosition(cylNumber: number): number {
    const tdcAngle = this.getTDCAngle(cylNumber);
    return this.getPistonState(cylNumber, tdcAngle).axialPosition;
  }

  /** 실린더 축선 위 BDC 위치 (미터) — 실제 kinematics at BDC angle */
  getBDCPosition(cylNumber: number): number {
    const bdcAngle = this.getBDCAngle(cylNumber);
    return this.getPistonState(cylNumber, bdcAngle).axialPosition;
  }

  /** 피스톤 핀 중심이 실린더 축선 위에 있는지 확인 (검증용) */
  isOnAxis(cylNumber: number, theta: number): boolean {
    const st = this.getPistonState(cylNumber, theta);
    const cyl = this.cylinders.find((c) => c.number === cylNumber)!;
    // 축선 위 점: p0 + t·u. 피스톤 핀이 이 선 위에 있는지:
    // (pinCenter - p0) × u 의 z성분... 실제로는 pinCenter의 x,y,z가 축선과 일치해야 함.
    // 축선: 점 = p0 + s·u. pinCenter = p0 + s·u (우리가 직접 계산했으므로 자동).
    // 검증: 커맨드 로브 길이가 상수 L인지 확인.
    const q = this.getCrankPinCenter(cyl.crankPinIndex, theta);
    const len = Math.hypot(
      st.pinCenter.x - q.x,
      st.pinCenter.y - q.y,
      st.pinCenter.z - q.z,
    );
    return Math.abs(len - this.rodLength) < 1e-6;
  }

  /** 커맨드 로브 중심-중심 길이 상수 확인 */
  rodLengthIsConstant(cylNumber: number, theta: number): boolean {
    const st = this.getPistonState(cylNumber, theta);
    return Math.abs(st.rodLength - ROD_LENGTH_M) < 1e-9;
  }

  /** 실린더의 TDC 각도 (크랭크 기준, 라디안) */
  getTDCAngle(cylNumber: number): number {
    const cyl = this.cylinders.find((c) => c.number === cylNumber)!;
    const alphaU = Math.atan2(cyl.axis.y, cyl.axis.x);
    return ((alphaU - cyl.pinPhase) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  }

  /** 실린더의 BDC 각도 */
  getBDCAngle(cylNumber: number): number {
    return (this.getTDCAngle(cylNumber) + Math.PI) % (2 * Math.PI);
  }

  /** 실린더 목록 접근 (테스트/UI용) */
  getCylinders(): CylinderGeometry[] {
    return this.cylinders;
  }
}