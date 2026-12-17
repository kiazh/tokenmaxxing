/**
 * EngineSimulation.ts
 * 엔진 상태 머신 및 크랭크 각도 누적 (Single Source of Truth).
 *
 * - 렌더링 FPS 와 분리: 물리/운동학 시간(t)만 누적.
 * - 크랭크 각도 = 크랭크 RPM 에 기반 누적.
 * - exploded / cylinderFocus / xray / section 상태 관리.
 */

import { CYLINDERS, CylinderInfo } from './EngineKinematics';

export interface EngineSimConfig {
  /** 기본 target RPM (0..8000) */
  defaultRpm: number;
  /** slow motion 배율 (0.1/0.25/0.5/1) */
  slowMotionFactor: number;
}

export class EngineSimulation {
  /** 기본 상태: 엔진은 아이들 RPM 에서 이미 회전 중 (사용자 UX — 즉시 "살어남").
   *  정지/재시작은 control panel 의 시작/정지 버튼으로 토글. */
  running = true;
  targetRpm = 800;          // 기본 아이들 RPM
  currentRpm = 800;         // 초기값 = 아이들 (즉시 회전 시작)
  /** 크랭크 각도 (라디안, 누적 — Single Source of Truth) */
  crankAngle = 0;
  /** 720°(4π) 사이클 내 각도 — HUD/스트로프에 사용 */
  cycleAngle = 0;
  simTime = 0;

  // ─── 표시 모드 상태 ─────────────────────────────
  exploded = false;
  explodeProgress = 0;      // 0..1 (부드러운 애니메이션)
  cylinderFocus: number | null = null;
  xray = false;
  section = false;

  // ─── 단계(step) 모드 ────────────────────────────
  stepMode = false;
  stepAngle = Math.PI / 180; // 1°

  private config: EngineSimConfig;

  constructor(config: EngineSimConfig) {
    this.config = config;
    this.targetRpm = config.defaultRpm;
  }

  /** 크랭크 RPM → angular velocity (rad/s) */
  get omega(): number {
    return (this.currentRpm / 60) * 2 * Math.PI;
  }

  /** 엔진 시작/정지 */
  setRunning(running: boolean): void {
    this.running = running;
    if (!running) this.stepMode = false;
  }

  toggleRunning(): boolean {
    this.running = !this.running;
    return this.running;
  }

  /** RPM 설정 (0..8000) */
  setTargetRpm(rpm: number): void {
    this.targetRpm = Math.max(0, Math.min(8000, rpm));
  }

  /** slow motion 배율 적용 */
  setSlowMotionFactor(factor: number): void {
    this.config.slowMotionFactor = factor;
  }

  /** 크랭크 각도 직접 설정 (스크럽/단계) */
  setCrankAngle(angle: number): void {
    this.crankAngle = angle;
    this.updateCycleAngle();
  }

  /** 단계: 고정 각도만큼 진행 */
  step(): void {
    this.crankAngle += this.stepAngle;
    this.updateCycleAngle();
  }

  /** 단계: 뒤로 */
  stepBack(): void {
    this.crankAngle -= this.stepAngle;
    this.updateCycleAngle();
  }

  setStepMode(on: boolean): void {
    this.stepMode = on;
    if (on) this.running = false;
  }

  /** exploded 토글 */
  toggleExploded(): boolean {
    this.exploded = !this.exploded;
    return this.exploded;
  }

  setExploded(on: boolean): void {
    this.exploded = on;
  }

  /** cylinder focus 설정 (null = 해제) */
  setCylinderFocus(cylId: number | null): void {
    this.cylinderFocus = cylId;
  }

  toggleXray(): boolean {
    this.xray = !this.xray;
    return this.xray;
  }

  setXray(on: boolean): void {
    this.xray = on;
  }

  toggleSection(): boolean {
    this.section = !this.section;
    return this.section;
  }

  setSection(on: boolean): void {
    this.section = on;
  }

  /** 크랭크 각도 → cycleAngle (0..720° 라디안 = 0..4π) */
  private updateCycleAngle(): void {
    let a = this.crankAngle % (4 * Math.PI);
    if (a < 0) a += 4 * Math.PI;
    this.cycleAngle = a;
  }

  /**
   * 물리 업데이트 (단일 크랭크 각도에서 모든 부품 위치 계산).
   * dt = 초 단위. slow motion 배율 반영.
   */
  update(dt: number): void {
    const scaledDt = dt * this.config.slowMotionFactor;

    if (this.running) {
      // targetRpm 로의 램프 (부드러운 전환)
      const rate = 6000; // RPM/초 (허용 변화율)
      const diff = this.targetRpm - this.currentRpm;
      const step = Math.min(Math.abs(diff), rate * scaledDt);
      this.currentRpm += Math.sign(diff) * step;
    } else {
      // 정지: currentRpm 을 0 으로 감쇠 (엔진 회전 중단)
      this.currentRpm = Math.max(0, this.currentRpm - 12000 * scaledDt);
    }

    if (!this.stepMode) {
      // 크랭크 각도 누적 (단일 소스)
      this.crankAngle += this.omega * scaledDt;
    }

    this.updateCycleAngle();
    this.simTime += scaledDt;

    // exploded 진행률 (부드러운 애니메이션)
    const target = this.exploded ? 1 : 0;
    const speed = 2.5; // 초당 0..1 전환
    if (this.explodeProgress !== target) {
      const dir = Math.sign(target - this.explodeProgress);
      this.explodeProgress += dir * speed * scaledDt;
      this.explodeProgress = Math.max(0, Math.min(1, this.explodeProgress));
    }
  }

  /** 현재 피어싱 cylinder (firing order 기준) */
  getFiringCylinder(): number {
    return this.currentFiringCylinder();
  }

  private currentFiringCylinder(): number {
    let a = this.crankAngle % (4 * Math.PI);
    if (a < 0) a += 4 * Math.PI;
    const k = Math.floor(a / (Math.PI / 2));
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    return order[((k % 8) + 8) % 8];
  }

  /** 실린드 정보 조회 */
  getCylinder(id: number): CylinderInfo | undefined {
    return CYLINDERS.find((c) => c.id === id);
  }

  /** 크랭크 각도 → camshaft angle (1/2) */
  getCamAngle(): number {
    return this.crankAngle / 2;
  }

  /** 크랭크 각도 → camshaft RPM (1/2 크랭크 RPM) */
  getCamRpm(): number {
    return this.currentRpm / 2;
  }
}