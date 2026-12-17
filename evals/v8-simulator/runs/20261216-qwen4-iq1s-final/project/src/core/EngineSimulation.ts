/**
 * EngineSimulation.ts
 *
 * 엔진 시뮬레이션 핵심 모듈.
 * 크랭크 회전각(crankAngle)을 Single Source of Truth로 사용하며,
 * 렌더링 FPS와 물리 계산의 시간 처리를 분리한다.
 *
 * - RPM 슬라이더 (0~8000)
 * - 슬로모션 배율 (0.1x / 0.25x / 0.5x / 1x)
 * - 크랭크 각도 직접 조절 (0~720°)
 * - 프레임/1도 단위 Step
 */

import { computeEngineState, EngineState } from './EngineKinematics';

export interface SimulationOptions {
  rpm: number;
  slowMotionFactor: number; // 0.1 / 0.25 / 0.5 / 1
  running: boolean;
  /** 수동 크랭크 각도 (running=false일 때 직접 조절) */
  manualCrankAngleDeg: number;
}

export class EngineSimulation {
  /** 현재 크랭크 회전각 (도, 0~720 기준) — Single Source of Truth */
  private crankAngle = 0;

  private options: SimulationOptions = {
    rpm: 1200,
    slowMotionFactor: 0.1,
    running: true,
    manualCrankAngleDeg: 0,
  };

  /** lastPhysicsTime (ms) — 물리 계산 시간 처리 */
  private lastPhysicsTime = performance.now();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.crankAngle = 0;
    this.lastPhysicsTime = performance.now();
  }

  setOptions(opts: Partial<SimulationOptions>): void {
    Object.assign(this.options, opts);
    if (opts.running !== undefined) {
      this.lastPhysicsTime = performance.now();
    }
  }

  get simulationOptions(): Readonly<SimulationOptions> {
    return this.options;
  }

  /** 크랭크 각도 getter/setter (직접 조절 가능) */
  get crankAngleDeg(): number {
    return this.crankAngle;
  }

  set crankAngleDeg(v: number) {
    const normalized = ((v % 720) + 720) % 720;
    this.crankAngle = normalized;
    this.options.manualCrankAngleDeg = normalized;
  }

  /**
   * 물리 계산 (fps와 분리).
   * @param nowMs 현재 시간 (ms)
   * @returns 엔진 상태 (크랭크 각도, 캠 각도, 실린더별 행정)
   */
  update(nowMs: number): EngineState {
    if (!this.options.running) {
      // 정지 상태: 수동 각도 사용
      this.crankAngle = ((this.options.manualCrankAngleDeg % 720) + 720) % 720;
      return computeEngineState(this.crankAngle);
    }

    const dt = (nowMs - this.lastPhysicsTime) / 1000; // 초 단위
    this.lastPhysicsTime = nowMs;

    // dt clamp: max 0.1 s to avoid huge jumps after tab switch
    const clampedDt = Math.min(dt, 0.1);

    // RPM → 도/ms: rpm * 360 / 60000
    const degPerSec = (this.options.rpm * 360) / 60;
    const effectiveDegPerSec = degPerSec * this.options.slowMotionFactor;

    this.crankAngle = ((this.crankAngle + effectiveDegPerSec * clampedDt) % 720 + 720) % 720;

    return computeEngineState(this.crankAngle);
  }

  /** Step: 프레임 단위 (1회전당 360도 — 1프레임 = 4도 step) */
  stepFrame(): void {
    this.stepDegrees(4);
  }

  /** Step: 1도 단위 */
  stepDegrees(deg = 1): void {
    this.crankAngle = ((this.crankAngle + deg) % 720 + 720) % 720;
    this.options.manualCrankAngleDeg = this.crankAngle;
  }

  /** 엔진 시작/정지 */
  start(): void {
    if (this.options.rpm <= 0) {
      this.options.rpm = 1200;
    }
    this.options.running = true;
    this.lastPhysicsTime = performance.now();
  }

  stop(): void {
    this.options.running = false;
    this.options.manualCrankAngleDeg = this.crankAngle;
  }

  /** 회전 방향 (true = 정방향 CW, false = 역방향 CCW) */
  get rotationDirection(): boolean {
    return true; // 기본 정방향
  }

  setRotationDirection(dir: boolean): void {
    // 역방향 시 rpm 음수 처리 — 현재 구현에서는 부호 변경으로만 가능
    this.options.rpm = dir ? Math.abs(this.options.rpm) : -Math.abs(this.options.rpm);
  }
}