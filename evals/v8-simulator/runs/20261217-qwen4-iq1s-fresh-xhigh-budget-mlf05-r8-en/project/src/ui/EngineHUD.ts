import { EngineSimulation } from '../core/EngineSimulation';
import { SceneManager } from '../scene/SceneManager';
import { STROKE_COLORS, STROKE_KOREAN } from '../core/FourStrokeCycle';

/**
 * EngineHUD — 실시간 정보 HUD.
 *
 * Spec §9 — "Real-Time Information HUD":
 *   - 현재 RPM
 *   - 크랭크 각도
 *   - 캠 shaft 각도
 *   - 현재 firing cylinder
 *   - 피어싱 순서
 *   - 각 실린더의 스트로크 상태
 *   - 피스턴 position
 *   - 피스턴 왕복 velocity
 *   - 실시간 FPS
 *
 * "simple diagram representing the engine's 8 cylinders" — 각 cylinder의
 * 현재 상태를 color로 표현, 크랭크 회전 시 실시간 update.
 *
 * Note: torque/pressure/power 값은 "실제 물리 계산에 backed"되지 않는 한
 * "측정값처럼" 제시하지 않음 (Spec §9).
 */
export class EngineHUD {
  private simulation: EngineSimulation;
  private sceneManager: SceneManager;

  /** HUD element references */
  private elements: Record<string, HTMLElement> = {};

  constructor(simulation: EngineSimulation, sceneManager: SceneManager) {
    this.simulation = simulation;
    this.sceneManager = sceneManager;
  }

  /**
   * HUD element 바인딩.
   */
  bindElements(elements: Record<string, HTMLElement>): void {
    this.elements = elements;
  }

  /**
   * updateHUD — HUD sync (매 frame 호출).
   */
  update(): void {
    const rpmValue = this.elements['hudRpmValue'];
    if (rpmValue) rpmValue.textContent = `${Math.round(this.simulation.rpm)} RPM`;

    const crankAngleValue = this.elements['hudCrankAngleValue'];
    if (crankAngleValue) {
      crankAngleValue.textContent = `${Math.round(this.simulation.crankAngleDeg)}°`;
    }

    const camshaftValue = this.elements['hudCamshaftValue'];
    if (camshaftValue) {
      camshaftValue.textContent = `${Math.round(this.simulation.camshaftAngleDeg)}°`;
    }

    const firingCylinderValue = this.elements['hudFiringCylinderValue'];
    if (firingCylinderValue) {
      firingCylinderValue.textContent = `#${this.simulation.firingCylinder}`;
    }

    const firingOrderValue = this.elements['hudFiringOrderValue'];
    if (firingOrderValue) {
      firingOrderValue.textContent = '1→8→4→3→6→5→7→2';
    }

    const strokeDiagram = this.elements['hudStrokeDiagram'];
    if (strokeDiagram) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const cell = strokeDiagram.querySelector(`[data-cyl="${cyl}"]`) as HTMLElement | null;
        if (cell) {
          const strokeState = this.simulation.strokeStates[cyl];
          cell.textContent = STROKE_KOREAN[strokeState] || strokeState;
          cell.style.background = STROKE_COLORS[strokeState] || '#808080';
        }
      }
    }

    const pistonPositionValue = this.elements['hudPistonPositionValue'];
    const pistonVelocityValue = this.elements['hudPistonVelocityValue'];
    if (pistonPositionValue && pistonVelocityValue) {
      const cyl = this.simulation.firingCylinder;
      const position = this.simulation.pistonAxialPosition(cyl);
      const velocity = this.simulation.pistonVelocity(cyl);
      pistonPositionValue.textContent = `${(position * 1000).toFixed(1)} mm`;
      pistonVelocityValue.textContent = `${(velocity * 1000).toFixed(2)} mm/s`;
    }

    const fpsValue = this.elements['hudFpsValue'];
    if (fpsValue) {
      fpsValue.textContent = `${Math.round(this.sceneManager.fps)} FPS`;
    }

    const rotationDirectionValue = this.elements['hudRotationDirectionValue'];
    if (rotationDirectionValue) {
      rotationDirectionValue.textContent = this.simulation.running ? '정방향' : '정지';
    }
  }

  /**
   * dispose.
   */
  dispose(): void {
    // element 정리 (외부에서)
  }
}