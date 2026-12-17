import { EngineSimulation } from '../core/EngineSimulation.js';
import { STROKE_COLORS, STROKE_NAMES, FIRING_ORDER } from '../core/FourStrokeCycle.js';

/**
 * 실시간 정보 HUD (좌측).
 * - RPM, 크랭크각, 캠축각, 발화 실린더, 발화 순서
 * - 실린더별 스트로크 상태, 피스톤 위치, 왕복 속도
 * - 실시간 FPS
 * - 8개 실린더 다이어그램 (V 형상, 스트로크별 색상 실시간 갱신)
 */
export class EngineHUD {
  private readonly sim: EngineSimulation;
  private readonly hud: HTMLElement;

  // 값 표시 요소
  private rpmEl!: HTMLElement;
  private crankEl!: HTMLElement;
  private camEl!: HTMLElement;
  private firingEl!: HTMLElement;
  private fpsEl!: HTMLElement;
  private cylinderCells: HTMLElement[] = [];
  private pistonPosEls: HTMLElement[] = [];
  private pistonVelEls: HTMLElement[] = [];

  constructor(sim: EngineSimulation, container: HTMLElement) {
    this.sim = sim;
    this.hud = document.createElement('div');
    this.hud.className = 'engine-hud';
    this.buildUI();
    container.appendChild(this.hud);
  }

  private buildUI(): void {
    const h = this.hud;

    // 타이틀
    const title = document.createElement('div');
    title.className = 'hud-title';
    title.textContent = 'V8 엔진 실시간 정보';
    h.appendChild(title);

    // 기본 정보 그리드
    const infoGrid = document.createElement('div');
    infoGrid.className = 'hud-info-grid';

    this.rpmEl = this.infoRow(infoGrid, 'RPM', '0');
    this.crankEl = this.infoRow(infoGrid, '크랭크각', '0°');
    this.camEl = this.infoRow(infoGrid, '캠축각', '0°');
    this.firingEl = this.infoRow(infoGrid, '발화 실린더', '-');
    this.fpsEl = this.infoRow(infoGrid, 'FPS', '0');

    h.appendChild(infoGrid);

    // 발화 순서
    const orderRow = document.createElement('div');
    orderRow.className = 'hud-order-row';
    orderRow.appendChild(this.hudLabel('발화 순서'));
    const orderList = document.createElement('div');
    orderList.className = 'hud-order-list';
    for (const cyl of FIRING_ORDER) {
      const item = document.createElement('span');
      item.className = 'hud-order-item';
      item.textContent = String(cyl);
      orderList.appendChild(item);
      item.dataset.cyl = String(cyl);
    }
    orderRow.appendChild(orderList);
    h.appendChild(orderRow);

    // 실린더 다이어그램 (V 형상 8개)
    const diagramWrap = document.createElement('div');
    diagramWrap.className = 'hud-diagram';
    diagramWrap.appendChild(this.hudLabel('실린더 상태 다이어그램'));

    this.diagramSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.diagramSvg.setAttribute('viewBox', '0 0 200 160');
    this.diagramSvg.setAttribute('width', '200');
    this.diagramSvg.setAttribute('height', '160');
    diagramWrap.appendChild(this.diagramSvg);

    // 실린더 셀 생성 (좌뱅크 1,3,5,7 / 우뱅크 2,4,6,8)
    for (let i = 0; i < 8; i++) {
      const cyl = this.sim.state.cylinders[i];
      const cell = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      cell.dataset.cyl = String(cyl.id);

      // V 형상 배치: 좌뱅크는 왼쪽, 우뱅크는 오른쪽
      const isLeft = cyl.bank === 0;
      const x = isLeft ? 40 + (i % 2) * 30 : 130 + (i % 2) * 30;
      const y = 30 + Math.floor(i / 2) * 30;

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(x - 12));
      rect.setAttribute('y', String(y - 12));
      rect.setAttribute('width', '24');
      rect.setAttribute('height', '24');
      rect.setAttribute('rx', '4');
      rect.setAttribute('fill', '#333');
      cell.appendChild(rect);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', String(x));
      label.setAttribute('y', String(y + 4));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('font-size', '11');
      label.setAttribute('fill', '#fff');
      label.textContent = String(cyl.id);
      cell.appendChild(label);

      this.diagramSvg.appendChild(cell);
      this.cylinderCells.push(rect as unknown as HTMLElement);
    }

    h.appendChild(diagramWrap);

    // 피스톤 위치/속도 테이블
    const tableWrap = document.createElement('div');
    tableWrap.className = 'hud-table';
    tableWrap.appendChild(this.hudLabel('피스톤 상태'));

    const header = document.createElement('div');
    header.className = 'hud-table-header';
    header.appendChild(this.tableCell('실린더'));
    header.appendChild(this.tableCell('스트로크'));
    header.appendChild(this.tableCell('피스톤 위치'));
    header.appendChild(this.tableCell('피스톤 속도'));
    tableWrap.appendChild(header);

    for (const cyl of this.sim.state.cylinders) {
      const row = document.createElement('div');
      row.className = 'hud-table-row';
      row.appendChild(this.tableCell(String(cyl.id)));
      const strokeCell = this.tableCell('-');
      row.appendChild(strokeCell);
      const posCell = this.tableCell('-');
      row.appendChild(posCell);
      const velCell = this.tableCell('-');
      row.appendChild(velCell);
      tableWrap.appendChild(row);

      this.strokeCells.push(strokeCell as unknown as HTMLElement);
      this.pistonPosEls.push(posCell as unknown as HTMLElement);
      this.pistonVelEls.push(velCell as unknown as HTMLElement);
    }

    h.appendChild(tableWrap);
  }

  private diagramSvg!: SVGSVGElement;
  private strokeCells: HTMLElement[] = [];

  private hudLabel(text: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'hud-label';
    el.textContent = text;
    return el;
  }

  private infoRow(container: HTMLElement, label: string, value: string): HTMLElement {
    const row = document.createElement('div');
    row.className = 'hud-info-row';
    const l = document.createElement('span');
    l.className = 'hud-info-label';
    l.textContent = label;
    row.appendChild(l);
    const v = document.createElement('span');
    v.className = 'hud-info-value';
    v.textContent = value;
    row.appendChild(v);
    container.appendChild(row);
    return v;
  }

  private tableCell(text: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'hud-table-cell';
    el.textContent = text;
    return el;
  }

  /** 매 프레임 HUD 갱신 */
  update(): void {
    const state = this.sim.state;
    const states = state.getCylinderStates();

    // 기본 정보
    this.rpmEl.textContent = String(Math.round(state.rpm * state.slowMotion));
    this.crankEl.textContent = `${Math.round(state.crankAngle)}°`;
    this.camEl.textContent = `${Math.round(state.getCamshaftAngle())}°`;
    const firing = state.getFiringCylinder();
    this.firingEl.textContent = firing >= 0 ? `#${firing}` : '-';
    this.fpsEl.textContent = String(this.sim.getFps());

    // 발화 순서 하이라이트 (현재 발화 실린더 강조)
    this.hud.querySelectorAll('.hud-order-item').forEach((el) => {
      const item = el as HTMLElement;
      const cyl = parseInt(item.dataset.cyl!, 10);
      item.classList.toggle('firing', cyl === firing);
    });

    // 실린더 다이어그램 + 테이블 갱신
    for (let i = 0; i < states.length; i++) {
      const cs = states[i];
      const color = STROKE_COLORS[cs.stroke];

      // 다이어그램 셀 색상
      const cell = this.cylinderCells[i];
      if (cell) (cell as unknown as SVGElement).setAttribute('fill', color);

      // 테이블: 스트로크 이름 + 색상
      const strokeCell = this.strokeCells[i];
      if (strokeCell) {
        strokeCell.textContent = STROKE_NAMES[cs.stroke];
        (strokeCell as HTMLElement).style.color = color;
      }

      // 피스톤 위치 (0=TDC, 1=BDC → %)
      const posEl = this.pistonPosEls[i];
      if (posEl) posEl.textContent = `${Math.round(cs.pistonPosition * 100)}%`;

      // 피스톤 속도 (m/s)
      const velEl = this.pistonVelEls[i];
      if (velEl) {
        const vel = state.getPistonPinVelocity(this.sim.state.cylinders[i].id);
        velEl.textContent = `${(vel * 1000).toFixed(0)} mm/s`;
      }
    }
  }

  dispose(): void {
    this.hud.remove();
  }
}