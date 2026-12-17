import { EngineSimulation } from '../core/EngineSimulation';

/**
 * 엔진 컨트롤: start/stop, RPM slider (0..8000), 배속 (0.1/0.25/0.5/1),
 * 직접 크랭크 각도 제어 (0..720°), step, 방향 indicator.
 *
 * UI는 EngineHUD에서 생성/관리 (이 컨트롤은 상태 변경 로직).
 */
export class EngineControls {
  constructor(private readonly simulation: EngineSimulation) {}

  /** 엔진 start/stop 토글 */
  toggleRunning(): void {
    this.simulation.setRunning(!this.simulation.isRunning());
  }

  /** RPM 설정 (0..8000) */
  setRpm(rpm: number): void {
    this.simulation.setRpm(rpm);
  }

  /** 배속 설정 (0.1/0.25/0.5/1) */
  setTimeScale(ts: number): void {
    this.simulation.setTimeScale(ts);
  }

  /** 직접 크랭크 각도 제어 (도, 0..720) — running 중에는 일시 정지 후 설정 */
  setCrankAngle(deg: number): void {
    this.simulation.setCrankAngle(deg);
  }

  /** 1도 step (정지 상태) */
  step(): void {
    this.simulation.step();
  }

  /** 프레임 step (배속 적용, 정지 상태) */
  stepFrame(): void {
    this.simulation.stepFrame();
  }

  /** 방향 설정 (1/-1) */
  setDirection(dir: number): void {
    this.simulation.setDirection(dir);
  }

  /** 현재 RPM (UI 표시) */
  getRpm(): number {
    return this.simulation.getRpm();
  }

  /** 현재 배속 */
  getTimeScale(): number {
    return this.simulation.getTimeScale();
  }

  /** 현재 방향 */
  getDirection(): number {
    return this.simulation.getDirection();
  }

  /** 실행 상태 */
  isRunning(): boolean {
    return this.simulation.isRunning();
  }
}