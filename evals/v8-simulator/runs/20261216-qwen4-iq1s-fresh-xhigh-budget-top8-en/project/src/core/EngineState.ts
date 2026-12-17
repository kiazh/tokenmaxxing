import * as THREE from 'three';
import {
  DEG,
  RAD,
  EngineGeometry,
  CylinderDef,
  createCylinderDefs,
  crankPinPosition,
  cylinderAxis,
  pistonPinPosition,
  pistonPinVelocity,
  getCylinderCycleState,
  StrokeState,
  CylinderCycleState,
} from './EngineKinematics.js';

/** 엔진 기하학 (시각화 스케일, 단위: 미터) */
export const ENGINE_GEOMETRY: EngineGeometry = {
  crankRadius: 0.045,        // 크랭크 반경 (스트로크 90mm)
  rodLength: 0.16,           // 연결봉 중심-중심 길이
  boreDiameter: 0.086,       // 보어 지름
  pistonHeight: 0.055,       // 피스톤 높이
  pinDiameter: 0.02,         // 피스톤 핀 지름
  crankPinDiameter: 0.03,    // 크랭크핀 지름
  mainJournalDiameter: 0.04, // 주널 지름
  webThickness: 0.018,       // 웹 두께
  crankAxisLength: 0.36,     // 크랭크축 길이
  crankPinOffset: 0.0,       // 크랭크핀은 축과 동심 (크로스플레인)
};

/** 엔진 상태 (단일 진실의 원천) */
export class EngineState {
  /** 크랭크각 (도, 0..720) — 단일 진실의 원천 */
  private _crankAngle = 0;
  /** 크랭크각도 (도/초) */
  private _rpm = 800;
  /** 배속 (0.1x, 0.25x, 0.5x, 1x) */
  private _slowMotion = 1;
  /** 엔진 켜짐/꺼짐 */
  private _running = false;
  /** 시뮬레이션 시간 누적 (초) — 물리 계산과 렌더링 FPS 분리용 */
  private _simTime = 0;

  readonly cylinders: CylinderDef[];
  readonly geometry: EngineGeometry;

  constructor() {
    this.cylinders = createCylinderDefs();
    this.geometry = ENGINE_GEOMETRY;
  }

  get crankAngle(): number { return this._crankAngle; }
  get rpm(): number { return this._rpm; }
  get slowMotion(): number { return this._slowMotion; }
  get running(): boolean { return this._running; }
  get simTime(): number { return this._simTime; }

  /** 크랭크각도 (도/초) — 배속 반영 */
  get crankDegreesPerSecond(): number {
    return (this._rpm / 60) * 360 * this.slowMotion;
  }

  setRunning(v: boolean): void { this._running = v; }
  setRpm(v: number): void { this._rpm = Math.max(0, Math.min(8000, v)); }
  setSlowMotion(v: number): void { this._slowMotion = v; }

  /** 크랭크각 직접 설정 (0..720) */
  setCrankAngle(angle: number): void {
    this._crankAngle = ((angle % 720) + 720) % 720;
  }

  /** 크랭크각 증가 (도) */
  advanceCrankAngle(deltaDegrees: number): void {
    this._crankAngle = ((this._crankAngle + deltaDegrees) % 720 + 720) % 720;
  }

  /**
   * 시뮬레이션 스텝: 물리 시간(dt, 초) 기준으로 크랭크각 갱신.
   * 렌더링 FPS와 무관하게 엔진 회전 상태가 일관되도록 물리 시간만 사용한다.
   */
  step(dtSeconds: number): void {
    this._simTime += dtSeconds;
    if (!this._running) return;
    this.advanceCrankAngle(this.crankDegreesPerSecond * dtSeconds);
  }

  /** 현재 발화 중인 실린더 (720° 사이클 내 압축 TDC에 가장 가까운 실린더) */
  getFiringCylinder(): number {
    let best = -1;
    let bestDist = Infinity;
    for (const c of this.cylinders) {
      const d = Math.abs(((this._crankAngle - c.tdcAngle + 360) % 720) - 360);
      if (d < bestDist) { bestDist = d; best = c.id; }
    }
    return best;
  }

  /** 실린더 상태 배열 (0..7) */
  getCylinderStates(): CylinderCycleState[] {
    return this.cylinders.map((c) => getCylinderCycleState(this._crankAngle, c));
  }

  /** 크랭크핀 위치 계산 헬퍼 */
  getCrankPinPosition(crankPinIndex: number, out: THREE.Vector3): THREE.Vector3 {
    return crankPinPosition(this._crankAngle, crankPinIndex, this.geometry, out);
  }

  /** 실린더 축 방향 */
  getCylinderAxis(bank: 0 | 1, out: THREE.Vector3): THREE.Vector3 {
    return cylinderAxis(bank, out);
  }

  /** 실린더 N의 피스톤 핀 위치 */
  getPistonPinPosition(cylinderId: number, out: THREE.Vector3): THREE.Vector3 {
    const cyl = this.cylinders.find((c) => c.id === cylinderId)!;
    return pistonPinPosition(this._crankAngle, cyl, this.geometry, out);
  }

  /** 실린더 N의 피스톤 핀 속도 (m/s) */
  getPistonPinVelocity(cylinderId: number): number {
    const cyl = this.cylinders.find((c) => c.id === cylinderId)!;
    return pistonPinVelocity(this._crankAngle, cyl, this.geometry, this.crankDegreesPerSecond * DEG);
  }

  /** camshaft 각도 (도) */
  getCamshaftAngle(): number {
    return this._crankAngle / 2;
  }

  /** 실린더 번호 → 정의 */
  getCylinder(id: number): CylinderDef {
    return this.cylinders.find((c) => c.id === id)!;
  }

  /** 발화 순서 (도) */
  getFiringOrder(): number[] {
    return [1, 8, 4, 3, 6, 5, 7, 2];
  }

  /** 실린더 N의 TDC 각도 (도) */
  getTdcAngle(id: number): number {
    return this.getCylinder(id).tdcAngle;
  }

  /** 스트로크 이름 (한국어) */
  static strokeName(stroke: StrokeState): string {
    switch (stroke) {
      case StrokeState.Intake: return '흡기';
      case StrokeState.Compression: return '압축';
      case StrokeState.Power: return '동력';
      case StrokeState.Exhaust: return '배기';
    }
  }

  /** 스트로크 색상 */
  static strokeColor(stroke: StrokeState): string {
    switch (stroke) {
      case StrokeState.Intake: return '#3b82f6';   // 파랑
      case StrokeState.Compression: return '#a78bfa'; // 보라
      case StrokeState.Power: return '#ef4444';     // 빨강
      case StrokeState.Exhaust: return '#9ca3af';   // 회색
    }
  }

  /** RPM → 시각화 회전 배속 (크랭크 1회전당 실제 시간) */
  getRotationPeriodSeconds(): number {
    if (this.crankDegreesPerSecond <= 0) return Infinity;
    return 360 / this.crankDegreesPerSecond;
  }
}

export { DEG, RAD };