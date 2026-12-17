/**
 * ui/EngineHUD.ts
 *
 * SPEC §9: 실시간 정보 HUD — 현재 RPM, 크랭크 각도, 캠샤프트 각도,
 * 현재 점화 실린더, 점화 순서, 각 실린더 행정 상태, 피스톤 위치,
 * 피스톤 왕복 속도, 실시간 FPS.
 *
 * SPEC §9: "엔진의 8개 실린더를 나타내는 간단한 도식도를 표시"
 * — 각 실린더 현재 상태 색상, 크랭크 회전 시 실시간 업데이트.
 *
 * SPEC §9: "실제 물리 계산을 하지 않는 토크·압력·출력 값은 임의의 실측값처럼 표시하지 않는다."
 */

import { EngineSimulation } from '../core/EngineSimulation';
import {
  computeEngineState,
  computePistonPinPosition,
  computePistonVelocity,
  getCurrentFiringCylinder,
  getCylinderAxis,
  FIRING_ORDER,
} from '../core/EngineKinematics';
import { STROKE_NAMES, STROKE_COLORS } from '../core/FourStrokeCycle';

/** HUD element ID mapping */
export interface HUDElements {
  engineSpecs: HTMLElement;
  firingOrder: HTMLElement;
  cylinderDiagram: HTMLElement;
  liveInfo: HTMLElement;
  fpsDisplay: HTMLElement;
}

/**
 * EngineHUD — real-time information display.
 * SPEC §9: "화면은 고급 자동차 엔진 시뮬레이터처럼 디자인"
 */
export class EngineHUD {
  private simulation: EngineSimulation;
  private elements: HUDElements;

  /** FPS calculation (SPEC §9: "실시간 FPS") */
  private fpsFrames = 0;
  private fpsLastTime = 0;
  private fpsValue = 0;

  /** Diagram items (SPEC §9: "간단한 도식도") */
  private diagramItems: Map<number, HTMLElement> = new Map();

  constructor(simulation: EngineSimulation, elements: HUDElements) {
    this.simulation = simulation;
    this.elements = elements;

    this.setupHUD();
  }

  /** HUD initialization (SPEC §9) */
  private setupHUD(): void {
    const el = this.elements;

    // Engine specifications (SPEC §3: 90° V8, four-stroke gasoline)
    const specs: Array<[string, string]> = [
      ['엔진 형식', '90° V형 8기통'],
      ['실린더 수', '8개 (좌우 뱅크 각 4개)'],
      ['크랭크샤프트', 'Cross-plane 방식'],
      ['크랭크핀', '4개, 90도 위상 배치'],
      ['캠샤프트', '각 뱅크 1개 (총 2개)'],
      ['밸브', '실린더당 흡기 1 + 배기 1 (총 16개)'],
      ['점화 간격', '크랭크 회전각 90도'],
      ['작동 사이클', '720도 (2회전)'],
    ];

    for (const [label, value] of specs) {
      const li = document.createElement('li');
      const span1 = document.createElement('span');
      span1.textContent = label;
      const span2 = document.createElement('span');
      span2.textContent = value;
      li.appendChild(span1);
      li.appendChild(span2);
      el.engineSpecs.appendChild(li);
    }

    // Firing order (SPEC §3: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2)
    for (const cyl of FIRING_ORDER) {
      const item = document.createElement('div');
      item.className = 'fire-item';
      item.textContent = cyl.toString();
      el.firingOrder.appendChild(item);
    }

    // Cylinder diagram (SPEC §9: "8개 실린더를 나타내는 간단한 도식도")
    for (let cyl = 1; cyl <= 8; cyl++) {
      const item = document.createElement('div');
      item.className = 'cyl-item';
      item.innerHTML = `<span class="cyl-num">${cyl}</span><span class="cyl-state">대기</span>`;
      item.addEventListener('click', () => {
        // Cylinder Focus linkage (SPEC §8)
        const focusSelect = document.getElementById('cyl-focus-select') as HTMLSelectElement;
        if (focusSelect) {
          focusSelect.value = cyl.toString();
          focusSelect.dispatchEvent(new Event('change'));
        }
      });
      el.cylinderDiagram.appendChild(item);
      this.diagramItems.set(cyl, item);
    }

    // Live info items (SPEC §9)
    const liveInfoItems: Array<[string, string]> = [
      ['현재 RPM', '0'],
      ['크랭크 각도', '0°'],
      ['캠샤프트 각도', '0°'],
      ['현재 점화 실린더', '-'],
      ['피스톤 위치', '0 mm'],
      ['피스톤 왕복 속도', '0 mm/s'],
    ];

    for (const [label, value] of liveInfoItems) {
      const li = document.createElement('li');
      const span1 = document.createElement('span');
      span1.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = value;
      strong.id = `live-${label.replace(/\s/g, '')}`;
      li.appendChild(span1);
      li.appendChild(strong);
      el.liveInfo.appendChild(li);
    }
  }

  /**
   * Per-frame update (SPEC §9: "크랭크가 회전하면 실시간 업데이트")
   * @param nowMs current time (ms)
   */
  update(nowMs: number): void {
    const el = this.elements;

    // FPS calculation (SPEC §9: "실시간 FPS") — SPEC §11: rendering FPS separated from physics
    this.fpsFrames++;
    if (nowMs - this.fpsLastTime >= 1000) {
      this.fpsValue = Math.round((this.fpsFrames * 1000) / (nowMs - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = nowMs;
      el.fpsDisplay.textContent = `FPS: ${this.fpsValue}`;
    }

    // Engine state (SPEC §9)
    const crankAngle = this.simulation.crankAngleDeg;
    if (crankAngle < 0) return;

    const camAngle = (crankAngle / 2) % 360; // SPEC §4.E: cam = crank / 2

    // RPM (SPEC §9: "현재 RPM")
    const rpmEl = document.getElementById('live-현재RPM') as HTMLElement;
    if (rpmEl) rpmEl.textContent = this.simulation.simulationOptions.rpm.toString();

    // Crank angle (SPEC §9: "크랭크 각도")
    const crankEl = document.getElementById('live-크랭크각도') as HTMLElement;
    if (crankEl) crankEl.textContent = `${Math.floor(crankAngle)}°`;

    // Camshaft angle (SPEC §9: "캠샤프트 각도")
    const camEl = document.getElementById('live-캠샤프트각도') as HTMLElement;
    if (camEl) camEl.textContent = `${Math.floor(camAngle)}°`;

    // Current firing cylinder (SPEC §9) — use core kinematics function
    const firingCyl = getCurrentFiringCylinder(crankAngle);
    const firingEl = document.getElementById('live-현재점화실린더') as HTMLElement;
    if (firingEl) firingEl.textContent = firingCyl >= 0 ? `#${firingCyl}` : '-';

    // Piston position (SPEC §9: "피스톤 위치") — axial distance along cylinder axis in mm
    const pistonPosEl = document.getElementById('live-피스톤위치') as HTMLElement;
    if (pistonPosEl && firingCyl >= 1) {
      const pinPos = computePistonPinPosition(firingCyl, crankAngle).pinPos;
      const axis = getCylinderAxis(firingCyl);
      const axialDistance = pinPos.dot(axis);
      pistonPosEl.textContent = `${axialDistance.toFixed(1)} mm`;
    }

    // Piston reciprocating velocity (SPEC §9: "피스톤 왕복 속도") — SPEC §5: slider-crank kinematics
    const pistonVelEl = document.getElementById('live-피스톤왕복속도') as HTMLElement;
    if (pistonVelEl && firingCyl >= 1) {
      const velocity = computePistonVelocity(firingCyl, crankAngle, this.simulation.simulationOptions.rpm);
      pistonVelEl.textContent = `${velocity.toFixed(1)} mm/s`;
    }

    // Cylinder diagram update (SPEC §9: "각 실린더의 행정 상태")
    this.updateDiagram(crankAngle);

    // Firing order highlight (SPEC §9: "점화 순서")
    this.highlightFiringOrder(firingCyl);
  }

  /** Cylinder diagram — color/state update (SPEC §9) */
  private updateDiagram(crankAngle: number): void {
    // Use core kinematics to get full engine state for all cylinders
    const engineState = computeEngineState(crankAngle);

    for (let cyl = 1; cyl <= 8; cyl++) {
      const item = this.diagramItems.get(cyl);
      if (!item) continue;

      // Find the cylinder entry from the computed engine state
      const cylEntry = engineState.cylinders.find((c) => c.id === cyl);
      if (!cylEntry) continue;

      const strokeName = STROKE_NAMES[cylEntry.strokePhase];
      const strokeColor = STROKE_COLORS[cylEntry.strokePhase];

      // Color — SPEC §9: "각 실린더의 현재 상태를 색상으로 표현"
      item.style.background = strokeColor;
      item.style.color = '#fff';

      // State text (SPEC §9: "각 실린더의 행정 상태")
      const stateEl = item.querySelector('.cyl-state') as HTMLElement;
      if (stateEl) stateEl.textContent = strokeName;
    }
  }

  /** Firing order highlight (SPEC §9: "점화 순서") */
  private highlightFiringOrder(firingCyl: number): void {
    const items = this.elements.firingOrder.querySelectorAll('.fire-item');
    for (const item of items) {
      item.classList.remove('active');
    }
    if (firingCyl >= 1) {
      // Find the position of the cylinder in the firing order
      const idx = FIRING_ORDER.indexOf(firingCyl);
      if (idx >= 0 && items[idx]) {
        items[idx].classList.add('active');
      }
    }
  }

  /** Cleanup */
  dispose(): void {
    this.diagramItems.clear();
  }
}