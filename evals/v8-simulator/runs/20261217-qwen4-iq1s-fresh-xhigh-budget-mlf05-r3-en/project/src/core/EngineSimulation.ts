import {
  buildCylinderGeometry,
  CylinderGeometry,
  CRANK_RADIUS_M,
  ROD_LENGTH_M,
} from './EngineConstants';
import { EngineKinematics, PistonState } from './EngineKinematics';
import { FourStrokeCycle, CylinderCycleState } from './FourStrokeCycle';

/**
 * 엔진 시뮬레이션 상태 머신.
 * 크랭크 각도(라디안)가 Single Source of Truth.
 *
 * 물리 계산(크랭크 각도 갱신)과 렌더링 FPS handling을 분리:
 * - 물리: 고정 timestep 어큐멘터 (240Hz) -> FPS와 무관하게 일관된 회전 상태 유지.
 * - 렌더링: requestAnimationFrame, HUD에 FPS 별도 표시.
 *
 * 부품 위치는 각도로부터 슬라이더-크랭크/밸브 타이밍 kinematics로 직접 계산
 * (아bitrary interpolation 없음).
 */

export interface EngineStateSnapshot {
  /** 크랭크 각도 (도, 0..720 또는 그 이상) */
  crankAngleDeg: number;
  /** 크랭크 각도 (라디안) */
  crankAngleRad: number;
  /** 사이클 각도 (도, 0..720) */
  cycleAngleDeg: number;
  /** camshaft 각도 (도) */
  camAngleDeg: number;
  /** 현재 RPM (목표) */
  rpm: number;
  /** 실제 회전 속도 (RPM, running 시) */
  effectiveRpm: number;
  /** 실행 상태 */
  running: boolean;
  /** 방향 (1 = 정방향, -1 = 역방향) */
  direction: number;
  /** 배속 (0.1/0.25/0.5/1) */
  timeScale: number;
  /** 현재 발화 실린더 */
  firingCylinder: number;
  /** 피스톤 상태 (8개, 실린더 번호 순) */
  pistonStates: PistonState[];
  /** 사이클 상태 (8개) */
  cycleStates: CylinderCycleState[];
}

export class EngineSimulation {
  readonly kinematics: EngineKinematics;
  readonly cycle: FourStrokeCycle;
  readonly cylinders: CylinderGeometry[];

  private _crankAngleRad = 0;
  private _accumulator = 0;
  private _running = false;
  private _rpm = 0;
  private _timeScale = 1;
  private _direction = 1;

  private static readonly PHYSICS_STEP = 1 / 240; // 고정 timestep (240Hz)
  private static readonly MAX_FRAME_DT = 0.05; // 프레임당 최대 dt (클램프)

  constructor() {
    this.cylinders = buildCylinderGeometry();
    this.kinematics = new EngineKinematics(this.cylinders, CRANK_RADIUS_M, ROD_LENGTH_M);
    this.cycle = new FourStrokeCycle(this.cylinders);
  }

  /** 물리 업데이트 (dt 초). 고정 timestep 어큐멘터 사용. */
  update(dt: number): void {
    if (!this._running) return;
    const clamped = Math.min(dt, EngineSimulation.MAX_FRAME_DT);
    this._accumulator += clamped;
    while (this._accumulator >= EngineSimulation.PHYSICS_STEP) {
      this.advanceCrank(EngineSimulation.PHYSICS_STEP);
      this._accumulator -= EngineSimulation.PHYSICS_STEP;
    }
  }

  /** 크랭크 각도 advance (dt 초, 배속 및 방향 적용) */
  private advanceCrank(dt: number): void {
    const omega = (this._rpm / 60) * 2 * Math.PI * this._timeScale;
    this._crankAngleRad += omega * dt * this._direction;
  }

  /** RPM 설정 (0..8000) */
  setRpm(rpm: number): void {
    this._rpm = Math.max(0, Math.min(8000, rpm));
  }

  getRpm(): number {
    return this._rpm;
  }

  /** 배속 설정 (0.1/0.25/0.5/1) */
  setTimeScale(ts: number): void {
    this._timeScale = ts;
  }

  getTimeScale(): number {
    return this._timeScale;
  }

  /** 실행/정지 */
  setRunning(running: boolean): void {
    this._running = running;
    if (running) this._accumulator = 0;
  }

  isRunning(): boolean {
    return this._running;
  }

  /** 방향 설정 (1/-1) */
  setDirection(dir: number): void {
    this._direction = dir >= 0 ? 1 : -1;
  }

  getDirection(): number {
    return this._direction;
  }

  /** 직접 크랭크 각도 제어 (도, 0..720) */
  setCrankAngle(deg: number): void {
    this._crankAngleRad = (deg * Math.PI) / 180;
    this._accumulator = 0;
  }

  getCrankAngleRad(): number {
    return this._crankAngleRad;
  }

  /** 크랭크 각도 (도) */
  getCrankAngleDeg(): number {
    return (this._crankAngleRad * 180) / Math.PI;
  }

  /** 사이클 각도 (도, 0..720) */
  getCycleAngleDeg(): number {
    const d = this.getCrankAngleDeg();
    return ((d % 720) + 720) % 720;
  }

  /** camshaft 각도 (도) — 크랭크/2 */
  getCamAngleDeg(): number {
    return this.getCycleAngleDeg() / 2;
  }

  /** 1도 step (정지 상태에서만) */
  step(): void {
    if (this._running) return;
    this._crankAngleRad += (Math.PI / 180) * this._direction;
  }

  /** 1프레임 step (배속 적용, 정지 상태) */
  stepFrame(): void {
    if (this._running) return;
    const omega = (this._rpm / 60) * 2 * Math.PI * this._timeScale;
    this._crankAngleRad += omega * (1 / 60) * this._direction;
  }

  /** 현재 상태 스냅샷 (모든 부품이 읽는 Single Source of Truth) */
  getSnapshot(): EngineStateSnapshot {
    const angleRad = this._crankAngleRad;
    const pistonStates = this.cylinders.map((c) => this.kinematics.getPistonState(c.number, angleRad));
    const cycleStates = this.cycle.getAllCylinderStates(angleRad);
    return {
      crankAngleDeg: this.getCrankAngleDeg(),
      crankAngleRad: angleRad,
      cycleAngleDeg: this.getCycleAngleDeg(),
      camAngleDeg: this.getCamAngleDeg(),
      rpm: this._rpm,
      effectiveRpm: this._running ? this._rpm : 0,
      running: this._running,
      direction: this._direction,
      timeScale: this._timeScale,
      firingCylinder: this.cycle.getFiringCylinder(angleRad),
      pistonStates,
      cycleStates,
    };
  }

  /** 실린더 기하학 접근 */
  getCylinders(): CylinderGeometry[] {
    return this.cylinders;
  }

  /** 크랭크핀 Z 위치 (핀 인덱스) */
  getCrankPinZ(pinIndex: number): number {
    return [-0.36, -0.12, 0.12, 0.36][pinIndex];
  }
}