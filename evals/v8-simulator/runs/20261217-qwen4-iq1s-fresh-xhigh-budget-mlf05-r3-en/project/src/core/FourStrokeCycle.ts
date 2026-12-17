import { CylinderGeometry, FIRING_ORDER } from './EngineConstants';

/**
 * 4스토크 사이클 상태 및 밸브 타이밍.
 *
 * 각 실린더는 720° 사이클 동안 4단계: 인테이크 -> 컴프레션 -> 파워 -> 익조.
 *
 * 사이클 위상 φ = (C - C_fire) mod 720 (C_fire = 발화 각도, 크랭크):
 *   φ ∈ [0, 180):   파워 stroke (TDC-파워 -> BDC-파워)
 *   φ ∈ [180, 360): 익조 stroke (BDC-파워 -> TDC-익조)
 *   φ ∈ [360, 540): 인테이크 stroke (TDC-익조 -> BDC-인테이크)
 *   φ ∈ [540, 720): 컴프레션 stroke (BDC-인테이크 -> TDC-파워)
 *
 * 밸브 이벤트 창 (cycle phase, 크랭크 각도):
 *   인테이크 밸브: 열림 IVO = 348 (익조 BDC 이전 12°), 닫힘 IVC = 648 (컴프레션 TDC 이후 108°)
 *   익조 밸브:    열림 EVO = 708 (-12°, 파워 TDC 이전), 닫힘 EVC = 288 (익조 BDC 이후 108°)
 *
 * cam 각도 = φ / 2 (크랭크/2). 밸브 리프트는 cam 로프 프로파일(코사인) 기반.
 */

export type StrokePhase = 'intake' | 'compression' | 'power' | 'exhaust';

export interface ValveState {
  /** 밸브 리프트 (미터) */
  lift: number;
  /** 밸브가 열려 있는지 */
  open: boolean;
}

export interface CylinderCycleState {
  cylinder: number;
  stroke: StrokePhase;
  cyclePhase: number;
  intakeValve: ValveState;
  exhaustValve: ValveState;
  firing: boolean;
}

export class FourStrokeCycle {
  constructor(private readonly cylinders: CylinderGeometry[]) {}

  getFireAngle(cylNumber: number): number {
    const cyl = this.cylinders.find((c) => c.number === cylNumber);
    return cyl ? cyl.fireAngle : 0;
  }

  /** 현재 발화 실린더 (크랭크 각도 C, 0..720) */
  getFiringCylinder(crankAngle: number): number {
    const C = ((crankAngle % 720) + 720) % 720;
    const idx = Math.floor(C / 90) % 8;
    return FIRING_ORDER[idx];
  }

  getCyclePhase(cylNumber: number, crankAngle: number): number {
    const C = ((crankAngle % 720) + 720) % 720;
    const fire = this.getFireAngle(cylNumber);
    return ((C - fire) % 720 + 720) % 720;
  }

  /**
   * 밸브 리프트 계산 (cycle phase φ, 크랭크 각도).
   * cam 로프 프로파일: cos(pro파일) 기반, max lift = 1.0 (스케일링은 호출 측에서).
   */
  private valveLift(phi: number, openStart: number, openEnd: number): number {
    const camAngle = ((phi / 2) % 360 + 360) % 360; // 크랭 -> cam (1/2)
    const halfWidth = 30; // cam 로프 반각 (도)
    const center = (((openStart + openEnd) / 2) % 360 + 360) % 360;
    let diff = Math.abs(camAngle - center);
    if (diff > 180) diff = 360 - diff;
    if (diff > halfWidth) return 0;
    const t = diff / halfWidth;
    return Math.cos(t * Math.PI / 2); // 0..1
  }

  getCylinderState(cylNumber: number, crankAngle: number): CylinderCycleState {
    const phi = this.getCyclePhase(cylNumber, crankAngle);

    let stroke: StrokePhase;
    if (phi < 180) stroke = 'power';
    else if (phi < 360) stroke = 'exhaust';
    else if (phi < 540) stroke = 'intake';
    else stroke = 'compression';

    const intakeLift = this.valveLift(phi, 348, 648);
    const exhaustLift = this.valveLift(phi, 708, 288);

    const maxLift = 0.011;
    return {
      cylinder: cylNumber,
      stroke,
      cyclePhase: phi,
      intakeValve: { lift: intakeLift * maxLift, open: intakeLift > 0.01 },
      exhaustValve: { lift: exhaustLift * maxLift, open: exhaustLift > 0.01 },
      firing: phi < 180,
    };
  }

  getAllCylinderStates(crankAngle: number): CylinderCycleState[] {
    return this.cylinders.map((c) => this.getCylinderState(c.number, crankAngle));
  }

  getFiringOrder(): number[] {
    return [...FIRING_ORDER];
  }
}