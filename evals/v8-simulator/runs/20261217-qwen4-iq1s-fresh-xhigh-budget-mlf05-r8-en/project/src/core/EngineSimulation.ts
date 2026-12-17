import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY } from './EngineParams';
import { EngineKinematics } from './EngineKinematics';
import { FourStrokeCycle, StrokeState } from './FourStrokeCycle';

/** 물리 고정 타임스텝 (초) — 240Hz */
const FIXED_DT = 1 / 240;

/** 배속 옵션 */
export type TimeScaleOption = 0.1 | 0.25 | 0.5 | 1;

/**
 * 엔진 시뮬레이션 상태 및 물리 통합.
 *
 * - 크랭크 각도(crankAngle)는 Single Source of Truth.
 * - 물리 시간(고정 타임스텝 어큐뮬레이터)과 렌더링 FPS를 분리.
 * - RPM/배속 변경 시 모든 연결 부품의 운동 속도가 함께 변함.
 * - 부품 위치는 운동학 계산 결과를 직접 적용 (임의 보간 없음).
 */
export class EngineSimulation {
  readonly geometry: EngineGeometry;
  readonly kinematics: EngineKinematics;
  readonly cycle: FourStrokeCycle;

  /** 크랭크 각도 (라디안) — Single Source of Truth, [0, 4π) 정규화 */
  private _crankAngle = 0;
  /** RPM (0-8000) */
  private _rpm = 0;
  /** 엔진 켜짐/꺼짐 */
  private _running = false;
  /** 배속 (0.1x/0.25x/0.5x/1x) */
  private _timeScale: TimeScaleOption = 1;

  /** 어큐뮬레이터 (물리 고정 타임스텝) */
  private accumulator = 0;

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.geometry = geometry;
    this.kinematics = new EngineKinematics(geometry);
    this.cycle = new FourStrokeCycle();
  }

  // ---------- getters ----------
  get crankAngle(): number {
    return this._crankAngle;
  }

  /** 크랭크 각도 (도, [0,720)) */
  get crankAngleDeg(): number {
    return (this._crankAngle * 180) / Math.PI;
  }

  get rpm(): number {
    return this._rpm;
  }

  get running(): boolean {
    return this._running;
  }

  get timeScale(): TimeScaleOption {
    return this._timeScale;
  }

  /** 현재 점화 실린더 (1-8) */
  get firingCylinder(): number {
    return this.cycle.currentFiringCylinder(this.crankAngleDeg);
  }

  /** 각 실린더의 스트로크 상태 (1-8 → StrokeState) */
  get strokeStates(): Record<number, StrokeState> {
    const result: Record<number, StrokeState> = {};
    for (let i = 1; i <= 8; i++) {
      result[i] = this.cycle.strokeState(this.crankAngleDeg, i);
    }
    return result;
  }

  /** 캠 shaft 각도 (도) — 크랭크의 1/2 */
  get camshaftAngleDeg(): number {
    return this.crankAngleDeg / 2;
  }

  /** 캠 shaft 각도 (라디안) — 크랭크의 1/2 */
  get camshaftAngleRad(): number {
    return this._crankAngle / 2;
  }

  // ---------- setters / controls ----------

  /** 엔진 시작 (RPM 설정 + running=true) */
  start(rpm: number): void {
    this._rpm = Math.min(8000, Math.max(0, rpm));
    this._running = true;
    this.accumulator = 0;
  }

  /** 엔진 정지 */
  stop(): void {
    this._running = false;
    this.accumulator = 0;
  }

  /** RPM 설정 (running=true면 즉시 반영, 아니면 저장만) */
  setRpm(rpm: number): void {
    this._rpm = Math.min(8000, Math.max(0, rpm));
  }

  /** 배속 설정 */
  setTimeScale(ts: TimeScaleOption): void {
    this._timeScale = ts;
  }

  /** 크랭크 각도 직접 설정 (도, [0,720)) — 스크럽/스텝용 */
  setCrankAngleDeg(deg: number): void {
    this._crankAngle = (((deg % 720) + 720) % 720) * Math.PI / 180;
    this.accumulator = 0;
  }

  /** 1도 스텝 (정지 상태 + 직접 각도 제어 시) */
  stepDeg(): void {
    this.setCrankAngleDeg(this.crankAngleDeg + 1);
  }

  /** 프레임 바이 프레임 스텝 (물리 고정 스텝 1/240초) */
  stepFrame(): void {
    if (!this._running) return;
    const omega = (2 * Math.PI * this._rpm / 60) * this._timeScale;
    this._crankAngle = (((this._crankAngle + omega * FIXED_DT) % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI);
  }

  /** 물리 스텝 — 고정 타임스텝 어큐뮬레이터 (dt는 초 단위) */
  stepPhysics(dt: number): void {
    if (!this._running || this._rpm <= 0) return;

    const omega = (2 * Math.PI * this._rpm / 60) * this._timeScale; // rad/s
    this.accumulator += dt;

    // 스파이브 방지: dt 상한 (1초 초과 시 캡)
    if (this.accumulator > 1) this.accumulator = 1;

    while (this.accumulator >= FIXED_DT) {
      this._crankAngle += omega * FIXED_DT;
      this.accumulator -= FIXED_DT;
    }

    // 정규화 [0, 4π)
    this._crankAngle = ((this._crankAngle % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI);
  }

  // ---------- 운동학 접근자 ----------

  /** 실린더 i의 피스턴 피핀 위치 (World) */
  pistonPinPosition(cylinderNumber: number): THREE.Vector3 {
    const idx = cylinderNumber - 1;
    return this.kinematics.computeCylinder(this._crankAngle, idx).pistonPin;
  }

  /** 실린더 i의 피스턴 왕복 속도 (m/s) */
  pistonVelocity(cylinderNumber: number): number {
    const idx = cylinderNumber - 1;
    return this.kinematics.pistonVelocity(this._crankAngle, idx, this._rpm);
  }

  /** 실린더 i의 피스턴 축선상 위치 s (m) */
  pistonAxialPosition(cylinderNumber: number): number {
    const idx = cylinderNumber - 1;
    return this.kinematics.computeCylinder(this._crankAngle, idx).axialPosition;
  }

  /** 실린더 i의 크랭크 핀 위치 (World) */
  crankPinPosition(cylinderNumber: number): THREE.Vector3 {
    const idx = cylinderNumber - 1;
    return this.kinematics.computeCylinder(this._crankAngle, idx).crankPin;
  }

  /** 실린더 i의 로브 방향 단위벡터 (피스턴 피핀 → 크랭크 핀) */
  rodDirection(cylinderNumber: number): THREE.Vector3 {
    const idx = cylinderNumber - 1;
    return this.kinematics.computeCylinder(this._crankAngle, idx).rodDirection;
  }

  /** 실린더 i의 크랭크 핀 XY 위치 (World, Z 제외) */
  crankPinXY(cylinderNumber: number): THREE.Vector2 {
    const idx = cylinderNumber - 1;
    return this.kinematics.crankPinXY(this._crankAngle, Math.floor(idx / 2));
  }

  /** 크랭크 핀 그룹 (0-3) — 실린더 번호에서 */
  crankPinGroupOf(cylinderNumber: number): number {
    return Math.floor((cylinderNumber - 1) / 2);
  }

  // ---------- 사이클 접근자 ----------

  /** 실린더 i의 TDC(점화) 각도 (도, mod 720) */
  tdcAngle(cylinderNumber: number): number {
    return this.cycle.tdcAngle(cylinderNumber);
  }

  /** 실린더 i의 점화 TDC 위상 (도) */
  ignitionTdc(cylinderNumber: number): number {
    return this.cycle.ignitionTdcPhase(cylinderNumber);
  }

  /** 실린더 i의 power stroke 구간 (도) */
  powerStrokeRange(cylinderNumber: number): [number, number] {
    const start = this.cycle.powerStrokeStart(cylinderNumber);
    return [start, (start + 180) % 720];
  }

  /** 크랭크 각도 정규화 (도, [0,720)) */
  normalizeCrankAngleDeg(deg: number): number {
    return ((deg % 720) + 720) % 720;
  }

  /** 엔진 상태 리셋 (점화 TDC로) */
  reset(): void {
    this._crankAngle = 0;
    this.accumulator = 0;
  }

  // ---------- 밸브 / 캠 타이밍 ----------

  /**
   * 밸브 리프트 계산 (크랭크 각도 기준).
   *
   * 실제 V8 밸브 타이밍 모델:
   *   - 캠 shaft는 크랭크의 1/2 속도로 회전.
   *   - 각 실린더의 밸브는 "사이클 위상"에 기반 — 피어싱 내 위치(pos)에
   *     따라 밸브 타이밍이 결정됨 (크로스 플레인 V8).
   *   - 밸브 리프트 = 사이클 위상 c = (θ - P_i) mod 720 기반 사인 곡선.
   *
   * @param cylinderNumber 실린더 번호 (1-8)
   * @param valveType 'intake' | 'exhaust'
   * @returns 리프트 (m, 0 ~ maxValveLift)
   */
  valveLift(cylinderNumber: number, valveType: 'intake' | 'exhaust'): number {
    const g = this.geometry;
    const P = this.cycle.ignitionTdcPhase(cylinderNumber);

    // 사이클 위상 c = (θ - P_i) mod 720 (도)
    const cyclePos = (((this.crankAngleDeg - P) % 720 + 720) % 720);

    // 밸브 리프트: 사인 곡선 — 흡입/배기 스트로크 구간에만 열림
    //   인테이크: 흡입 스트로크 [360°, 540°] 구간, 피크 c=450°
    //   익조: 배기 스트로크 [180°, 360°] 구간, 피크 c=270°
    const lift = valveType === 'intake'
      ? Math.max(0, Math.sin((cyclePos - 360) * Math.PI / 180)) * g.maxValveLift
      : Math.max(0, Math.sin((cyclePos - 180) * Math.PI / 180)) * g.maxValveLift;

    return lift;
  }

  /**
   * 캠 로브 각도 (크랭크의 1/2, 라디안) — 시각적 캠 로브 회전각.
   * 캠 shaft는 크랭크의 1/2 속도로 회전.
   */
  camLobeAngle(cylinderNumber: number, _valveType: 'intake' | 'exhaust'): number {
    const pos = this.cycle.firingPositionOf(cylinderNumber);
    // 캠 shaft 각도 = 크랭크 각도 / 2 + pos 오프셋 (시각적 회전)
    return ((this._crankAngle / 2 + pos * (Math.PI / 4)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  }
}