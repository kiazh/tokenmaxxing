/**
 * 엔진 시뮬레이션 — Single Source of Truth.
 *
 * 크랭크 축 회전각을 기준으로 모든 부품 상태를 계산한다.
 * 렌더링 FPS와 물리(엔진) 계산 시간을 분리하여, 프레임 레이트가
 * 바뀌어도 엔진 회전 상태가 일관되게 유지되도록 한다.
 */

import { computeSliderCrankKinematics } from './EngineKinematics';
import {
  getStrokeState,
  computeValveLift,
  getFiringCylinder,
  type Stroke,
} from './FourStrokeCycle';
import { mod360, mod720 } from './EngineState';

/** 엔진 상태 (크랭크 각도 기준) */
export interface EngineRuntimeState {
  /** 크랭크 축 회전각 (도, 0~360) */
  crankAngleDeg: number;
  /** 사이클 각도 (도, 0~720) */
  cycleAngleDeg: number;
  /** camshaft angle (도, 크랭크의 1/2) */
  camAngleDeg: number;
  /** 현재 RPM */
  rpm: number;
  /** 엔진 작동 여부 */
  running: boolean;
  /** 배속 factor */
  timeScale: number;
  /** 회전 방향 (+1 / −1) */
  direction: number;
  /** 현재 발화 실린버 */
  firingCylinder: number | null;
  /** 실린버별 상태 */
  cylinders: CylinderRuntimeState[];
}

export interface CylinderRuntimeState {
  number: number;
  stroke: Stroke;
  /** 피스톤 위치 (mm, 크랭크 중심 기준) */
  pistonOffsetMm: number;
  /** 피스톤 속도 (mm/s) */
  pistonVelocityMmS: number;
  /** 밸브 리프트 */
  valveLift: { intake: number; exhaust: number };
  /** 크랭크핀 위치 (XY, mm) */
  crankPinPosition: [number, number];
  /** 커넥팅 로드 각도 (도) */
  rodAngleDeg: number;
}

/** 엔진 시뮬레이션 클래스 */
export class EngineSimulation {
  /** 누적 회전각 (도) — 크랭크 축 */
  private totalRotationDeg = 0;
  /** 마지막 프레임 timestamp (ms) */
  private lastFrameTime = 0;

  /** 현재 상태 */
  readonly state: EngineRuntimeState;

  /** 엔진 RPM slider target (RPM) */
  private targetRpm = 0;
  /** 실제 RPM (부하/가속 반영 — 단순화: targetRpm에 수렴) */
  private currentRpm = 0;

  constructor() {
    this.state = {
      crankAngleDeg: 0,
      cycleAngleDeg: 0,
      camAngleDeg: 0,
      rpm: 0,
      running: false,
      timeScale: 1,
      direction: 1,
      firingCylinder: null,
      cylinders: [],
    };
    for (let n = 1; n <= 8; n++) {
      this.state.cylinders.push({
        number: n,
        stroke: 'intake',
        pistonOffsetMm: 0,
        pistonVelocityMmS: 0,
        valveLift: { intake: 0, exhaust: 0 },
        crankPinPosition: [0, 0],
        rodAngleDeg: 0,
      });
    }
  }

  /** 엔진 시작/정지 */
  setRunning(running: boolean) {
    this.state.running = running;
    if (!running) this.targetRpm = 0;
  }

  /** RPM 설정 (0~8000) */
  setTargetRpm(rpm: number) {
    this.targetRpm = Math.max(0, Math.min(8000, rpm));
  }

  /** 배속 설정 */
  setTimeScale(scale: number) {
    this.state.timeScale = scale;
  }

  /** 회전 방향 설정 (역방향: −1) */
  setDirection(direction: number) {
    this.state.direction = direction >= 0 ? 1 : -1;
  }

  /** 크랭크 각도 직접 설정 (0~720, step/scrub 용) */
  setCrankAngle(angleDeg: number) {
    const a = mod720(angleDeg);
    this.totalRotationDeg = a;
    this.updateState(0);
  }

  /** 크랭크 각도 step (도 단위, 1도 또는 프레임 단위) */
  stepCrankAngle(deltaDeg: number) {
    this.totalRotationDeg += deltaDeg;
    this.updateState(0);
  }

  /** 매 프레임: 물리 계산 (FPS와 분리) */
  update(frameTimeMs: number) {
    const dt = (frameTimeMs - this.lastFrameTime) / 1000;
    this.lastFrameTime = frameTimeMs;

    // RPM 수렴 (엔진 회전수 — 단순화: targetRpm에 즉시/점차 수렴)
    if (this.state.running) {
      this.currentRpm = this.targetRpm;
    } else {
      this.currentRpm = 0;
    }
    this.state.rpm = this.currentRpm;

    // 크랭크 각도 갱신: rpm/60 * 360 * dt * timeScale * direction
    if (this.currentRpm > 0 && this.state.running) {
      const angularVelocity =
        (this.currentRpm / 60) * 360 * this.state.timeScale;
      this.totalRotationDeg += angularVelocity * dt * this.state.direction;
    }

    this.updateState(dt);
  }

  /** 상태 갱신 (모든 부품이 이 각도를 기준으로 계산) */
  private updateState(_dt: number) {
    this.state.crankAngleDeg = mod360(this.totalRotationDeg);
    this.state.cycleAngleDeg = mod720(this.totalRotationDeg);
    this.state.camAngleDeg = mod360(this.totalRotationDeg / 2);
    this.state.firingCylinder = getFiringCylinder(this.state.crankAngleDeg);

    for (let i = 0; i < 8; i++) {
      const n = i + 1;
      const bankSign: 1 | -1 = this.getCylinderBankSign(n);
      const phase = this.getCylinderPhase(n);

      // slider-crank kinematics (크랭크 각도 기준)
      const kin = computeSliderCrankKinematics(
        this.state.crankAngleDeg,
        phase,
        bankSign,
        this.currentRpm,
      );

      const stroke = getStrokeState(n, this.state.cycleAngleDeg);
      const valveLift = computeValveLift(n, this.state.cycleAngleDeg);

      const cs = this.state.cylinders[i];
      cs.number = n;
      cs.stroke = stroke;
      cs.pistonOffsetMm = kin.pistonOffsetMm;
      cs.pistonVelocityMmS = kin.pistonVelocityMmS;
      cs.valveLift.intake = valveLift.intakeLift;
      cs.valveLift.exhaust = valveLift.exhaustLift;
      cs.crankPinPosition = kin.crankPinPosition;
      cs.rodAngleDeg = kin.rodAngleDeg;
    }
  }

  /** 실린버 → 뱅크 부호 (A = +1, B = −1) */
  private getCylinderBankSign(n: number): 1 | -1 {
    // 뱅크 A (+X): 실린버 1,3,5,7; 뱅크 B (−X): 2,4,6,8
    return [1, 3, 5, 7].includes(n) ? 1 : -1;
  }

  /** 실린버 → 크랭크핀 위상각 (교면 구조: 90° 간격) */
  private getCylinderPhase(n: number): number {
    // 크랭크핀 위상: 실린버별 90° 간격 (교면 V8)
    // 발화 순서/뱅크 할당에 기반: cylinder 1 = 0°, 2 = 90°, 3 = 90°, ...
    // — 실제 교면 구조: 각 크랭크핀은 두 실린버(한 뱅크씩)를.shared.
    // 위상 매핑:
    const phases: Record<number, number> = {
      1: 0,
      2: 90,
      3: 90,
      4: 180,
      5: 270,
      6: 0,
      7: 180,
      8: 270,
    };
    return phases[n] ?? 0;
  }

  /** 크랭크 축 회전각 (getter) */
  getCrankAngleDeg(): number {
    return this.state.crankAngleDeg;
  }

  /** 총 누적 회전각 (getter) */
  getTotalRotationDeg(): number {
    return this.totalRotationDeg;
  }
}