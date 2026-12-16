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
import { computePistonVelocity, getCylinderAxis } from '../core/EngineKinematics';
import { STROKE_NAMES, STROKE_COLORS } from '../core/FourStrokeCycle';

/** HUD 요소 ID 매핑 */
export interface HUDElements {
  engineSpecs: HTMLElement;
  firingOrder: HTMLElement;
  cylinderDiagram: HTMLElement;
  liveInfo: HTMLElement;
  fpsDisplay: HTMLElement;
}

/**
 * EngineHUD — 실시간 정보 표시.
 * SPEC §9: "화면은 고급 자동차 엔진 시뮬레이터처럼 디자인"
 */
export class EngineHUD {
  private simulation: EngineSimulation;
  private elements: HUDElements;

  /** FPS 계산 (SPEC §9: "실시간 FPS") */
  private fpsFrames = 0;
  private fpsLastTime = 0;
  private fpsValue = 0;

  /** 도식도 요소 (SPEC §9: "간단한 도식도") */
  private diagramItems: Map<number, HTMLElement> = new Map();

  constructor(simulation: EngineSimulation, elements: HUDElements) {
    this.simulation = simulation;
    this.elements = elements;

    this.setupHUD();
  }

  /** HUD 초기화 (SPEC §9) */
  private setupHUD(): void {
    const el = this.elements;

    // 엔진 사양 (SPEC §3: 기본 사양 — 90° V8, 4행정 가솔린)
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

    // 점화 순서 (SPEC §3: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2)
    const firingOrder = [1, 8, 4, 3, 6, 5, 7, 2];
    for (const cyl of firingOrder) {
      const item = document.createElement('div');
      item.className = 'fire-item';
      item.textContent = cyl.toString();
      el.firingOrder.appendChild(item);
    }

    // 실린더 도식도 (SPEC §9: "8개 실린더를 나타내는 간단한 도식도")
    for (let cyl = 1; cyl <= 8; cyl++) {
      const item = document.createElement('div');
      item.className = 'cyl-item';
      item.innerHTML = `<span class="cyl-num">${cyl}</span><span class="cyl-state">대기</span>`;
      item.addEventListener('click', () => {
        // Cylinder Focus 연동 (SPEC §8)
        const focusSelect = document.getElementById('cyl-focus-select') as HTMLSelectElement;
        if (focusSelect) {
          focusSelect.value = cyl.toString();
          focusSelect.dispatchEvent(new Event('change'));
        }
      });
      el.cylinderDiagram.appendChild(item);
      this.diagramItems.set(cyl, item);
    }

    // 실시간 정보 항목 (SPEC §9)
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
   * 매 프레임 업데이트 (SPEC §9: "크랭크가 회전하면 실시간 업데이트")
   * @param nowMs 현재 시간 (ms)
   */
  update(nowMs: number): void {
    const el = this.elements;

    // FPS 계산 (SPEC §9: "실시간 FPS") — SPEC §11: 렌더링 FPS와 물리 분리
    this.fpsFrames++;
    if (nowMs - this.fpsLastTime >= 1000) {
      this.fpsValue = Math.round((this.fpsFrames * 1000) / (nowMs - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = nowMs;
      el.fpsDisplay.textContent = `FPS: ${this.fpsValue}`;
    }

    // 엔진 상태 (SPEC §9)
    const state = this.simulation.crankAngleDeg >= 0 ? this.simulation : null;
    if (!state) return;

    const crankAngle = this.simulation.crankAngleDeg;
    const camAngle = (crankAngle / 2) % 360; // SPEC §4.E: 캠 = 크랭크 1/2

    // RPM (SPEC §9: "현재 RPM")
    const rpmEl = document.getElementById('live-현재RPM') as HTMLElement;
    if (rpmEl) rpmEl.textContent = this.simulation.simulationOptions.rpm.toString();

    // 크랭크 각도 (SPEC §9: "크랭크 각도")
    const crankEl = document.getElementById('live-크랭크각도') as HTMLElement;
    if (crankEl) crankEl.textContent = `${Math.floor(crankAngle)}°`;

    // 캠샤프트 각도 (SPEC §9: "캠샤프트 각도")
    const camEl = document.getElementById('live-캠샤프트각도') as HTMLElement;
    if (camEl) camEl.textContent = `${Math.floor(camAngle)}°`;

    // 현재 점화 실린더 (SPEC §9: "현재 점화 실린더")
    const firingCyl = this.getCurrentFiringCylinder();
    const firingEl = document.getElementById('live-현재점화실린더') as HTMLElement;
    if (firingEl) firingEl.textContent = firingCyl >= 0 ? `#${firingCyl}` : '-';

    // 피스톤 위치 (SPEC §9: "피스톤 위치") — 기구학 계산 결과
    const pistonPosEl = document.getElementById('live-피스톤위치') as HTMLElement;
    if (pistonPosEl && firingCyl >= 1) {
      const pinPos = this.getPistonPinPosition(firingCyl, crankAngle);
      pistonPosEl.textContent = `${pinPos.y.toFixed(1)} mm`;
    }

    // 피스톤 왕복 속도 (SPEC §9: "피스톤 왕복 속도") — SPEC §5: 슬라이더-크랭크 기구학
    const pistonVelEl = document.getElementById('live-피스톤왕복속도') as HTMLElement;
    if (pistonVelEl && firingCyl >= 1) {
      const velocity = computePistonVelocity(firingCyl, crankAngle, this.simulation.simulationOptions.rpm);
      pistonVelEl.textContent = `${velocity.toFixed(1)} mm/s`;
    }

    // 실린더 도식도 업데이트 (SPEC §9: "각 실린더의 행정 상태")
    this.updateDiagram(crankAngle);

    // 점화 순서 하이라이트 (SPEC §9: "점화 순서")
    this.highlightFiringOrder(firingCyl);
  }

  /** 실린더 도식도 — 색상/상태 업데이트 (SPEC §9) */
  private updateDiagram(crankAngle: number): void {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const item = this.diagramItems.get(cyl);
      if (!item) continue;

      // 행정 상태 계산 (SPEC §6: 흡기→압축→폭발→배기)
      const state = this.getCylinderState(cyl, crankAngle);
      const strokeName = STROKE_NAMES[state.strokePhase];
      const strokeColor = STROKE_COLORS[state.strokePhase];

      // 색상 — SPEC §9: "각 실린더의 현재 상태를 색상으로 표현"
      item.style.background = strokeColor;
      item.style.color = '#fff';

      // 상태 텍스트 (SPEC §9: "각 실린더의 행정 상태")
      const stateEl = item.querySelector('.cyl-state') as HTMLElement;
      if (stateEl) stateEl.textContent = strokeName;
    }
  }

  /** 점화 순서 하이라이트 (SPEC §9: "점화 순서") */
  private highlightFiringOrder(firingCyl: number): void {
    const items = this.elements.firingOrder.querySelectorAll('.fire-item');
    for (const item of items) {
      item.classList.remove('active');
    }
    if (firingCyl >= 1) {
      // 점화 순서에서 해당 실린더 위치 찾기
      const order = [1, 8, 4, 3, 6, 5, 7, 2];
      const idx = order.indexOf(firingCyl);
      if (idx >= 0 && items[idx]) {
        items[idx].classList.add('active');
      }
    }
  }

  /** 실린더 상태 계산 (SPEC §6: 4행정 사이클) */
  private getCylinderState(cylinderId: number, crankAngle: number): { id: number; strokePhase: number } {
    // FourStrokeCycle 로직 재사용 — SPEC §5: "720도 동안 각 실린더 1회 폭발"
    const firing = this.getCylinderFiringAngle(cylinderId);
    const rel = ((crankAngle - firing) % 720 + 720) % 720;

    let strokePhase: number;
    if (rel < 180) strokePhase = 0;        // 흡기
    else if (rel < 360) strokePhase = 1;   // 압축
    else if (rel < 540) strokePhase = 2;   // 폭발(동력)
    else strokePhase = 3;                  // 배기

    return { id: cylinderId, strokePhase };
  }

  /** 실린더 점화 각도 (SPEC §6: "점화는 720도 사이클의 실린더별 압축 상사점(TDC)에서 발생") */
  private getCylinderFiringAngle(cylinderId: number): number {
    // SPEC §3: 점화 순서 1→8→4→3→6→5→7→2 — 각 점화 시점 (0/90/180/.../630)
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    const idx = order.indexOf(cylinderId);
    return idx >= 0 ? idx * 90 : 0;
  }

  /** 현재 점화 실린더 (SPEC §9) */
  private getCurrentFiringCylinder(): number {
    const cycleAngle = this.simulation.crankAngleDeg;
    const rel = ((cycleAngle % 720) + 720) % 720;
    const idx = Math.floor(rel / 90) % 8;
    return [1, 8, 4, 3, 6, 5, 7, 2][idx];
  }

  /** 피스톤 핀 위치 (SPEC §9: "피스톤 위치") — EngineKinematics 재사용 */
  private getPistonPinPosition(cylinderId: number, crankAngle: number): { x: number; y: number; z: number } {
    // EngineKinematics.computePistonPinPosition — SPEC §5 공식
    const axis = getCylinderAxis(cylinderId);
    const pinPhase = this.getCylinderPinPhase(cylinderId);

    const totalPhase = ((pinPhase + crankAngle) % 360 + 360) % 360;
    const phaseRad = (totalPhase * Math.PI) / 180;
    const r = 40.0; // ENGINE_GEOMETRY.crankRadius

    const q = { x: 0, y: r * Math.sin(phaseRad), z: r * Math.cos(phaseRad) };

    // SPEC §5 공식: s = dot(q, u) + sqrt(L² - dot(q, v)²)
    const L = 150.0; // ENGINE_GEOMETRY.rodLength
    const dotU = q.x * axis.x + q.y * axis.y + q.z * axis.z;
    const lengthAxis = { x: 1, y: 0, z: 0 };
    const vX = axis.y * lengthAxis.z - axis.z * lengthAxis.y;
    const vY = axis.z * lengthAxis.x - axis.x * lengthAxis.z;
    const vZ = axis.x * lengthAxis.y - axis.y * lengthAxis.x;
    const dotV = q.x * vX + q.y * vY + q.z * vZ;

    const discriminant = L * L - dotV * dotV;
    const s = dotU + Math.sqrt(Math.max(0, discriminant));

    return { x: axis.x * s, y: axis.y * s, z: axis.z * s };
  }

  /** 실린더 크랭크핀 위상 (SPEC §3: Cross-plane 구조) */
  private getCylinderPinPhase(cylinderId: number): number {
    // SPEC §3: 크랭크핀 4개, 90도 위상 배치 — 핀 A/B/C/D 매핑
    const pinMap: Record<number, number> = {
      1: 0, 2: 90, 3: 180, 4: 270, 5: 0, 6: 90, 7: 180, 8: 270,
    };
    return pinMap[cylinderId] ?? 0;
  }

  /** 정리 */
  dispose(): void {
    this.diagramItems.clear();
  }
}