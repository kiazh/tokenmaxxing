/**
 * EngineHUD.ts
 * 좌측 실시간 정보 HUD: RPM, 크랭크 각도, 캠 shaft 각도,
 * 피어싱 cylinder, 피어싱 order, 실린드별 스트로프 상태,
 * 피스톤 위치/속도, FPS.
 *
 * 8 실린드 다이어그램 (V 레이아웃, 스트로프별 색상).
 *
 * 참고: 토크/압축/마력 값은 실제 물리 계산 기반이 아닌 경우
 * "측정값" 으로 위제하지 않음 (spec §9).
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { CYLINDERS, FIRING_ORDER } from '../core/EngineKinematics';
import { getStrokeState, STROKE_COLORS, STROKE_LABELS_KO } from '../core/FourStrokeCycle';
import { computePistonMetrics } from '../core/Metrics';

export interface EngineHUDOptions {
  engineSim: EngineSimulation;
  container: HTMLElement;
}

export class EngineHUD {
  private engineSim: EngineSimulation;
  private container: HTMLElement;
  private hudPanel: HTMLElement;

  // display references
  private rpmDisplay: HTMLElement | null = null;
  private crankAngleDisplay: HTMLElement | null = null;
  private camAngleDisplay: HTMLElement | null = null;
  private firingCylinderDisplay: HTMLElement | null = null;
  private firingOrderDisplay: HTMLElement | null = null;
  private strokeDisplays: HTMLElement[] = [];
  private pistonPosDisplay: HTMLElement | null = null;
  private pistonVelDisplay: HTMLElement | null = null;
  private fpsDisplay: HTMLElement | null = null;

  // cylinder diagram
  private diagramCircles: SVGCircleElement[] = [];
  private diagramLabels: SVGTextElement[] = [];

  // FPS tracking
  private fpsFrames = 0;
  private fpsLastTime = 0;
  private lastStrokeUpdate = 0;

  constructor(options: EngineHUDOptions) {
    this.engineSim = options.engineSim;
    this.container = options.container;
    this.hudPanel = document.createElement('div');
    this.hudPanel.className = 'hud-panel';
    this.buildHUD();
    this.container.appendChild(this.hudPanel);
  }

  private buildHUD(): void {
    const p = this.hudPanel;

    // 타이틀
    const title = document.createElement('h2');
    title.textContent = '엔진 정보 HUD';
    title.className = 'hud-title';
    p.appendChild(title);

    // ─── 기본 정보 (RPM, 크랭크 각도, 캠 각도) ─────
    this.buildInfoSection(p);
    // ─── 피어싱 cylinder / order ──────────────────
    this.buildFiringSection(p);
    // ─── 실린드별 스트로프 상태 ────────────────────
    this.buildStrokeSection(p);
    // ─── 피스톤 위치/속도 ──────────────────────────
    this.buildPistonSection(p);
    // ─── FPS ─────────────────────────────────────
    this.buildFpsSection(p);
    // ─── 8 실린드 다이어그램 ─────────────────────
    this.buildDiagramSection(p);
  }

  private buildInfoSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section';

    // RPM
    const rpmRow = document.createElement('div');
    rpmRow.className = 'hud-row';
    const rpmLabel = document.createElement('span');
    rpmLabel.textContent = 'RPM';
    rpmLabel.className = 'hud-label';
    rpmRow.appendChild(rpmLabel);
    const rpmValue = document.createElement('span');
    rpmValue.className = 'hud-value';
    rpmValue.textContent = '0';
    rpmRow.appendChild(rpmValue);
    section.appendChild(rpmRow);
    this.rpmDisplay = rpmValue;

    // 크랭크 각도
    const crankRow = document.createElement('div');
    crankRow.className = 'hud-row';
    const crankLabel = document.createElement('span');
    crankLabel.textContent = '크랭크 각도';
    crankLabel.className = 'hud-label';
    crankRow.appendChild(crankLabel);
    const crankValue = document.createElement('span');
    crankValue.className = 'hud-value';
    crankValue.textContent = '0°';
    crankRow.appendChild(crankValue);
    section.appendChild(crankRow);
    this.crankAngleDisplay = crankValue;

    // 캠 shaft 각도
    const camRow = document.createElement('div');
    camRow.className = 'hud-row';
    const camLabel = document.createElement('span');
    camLabel.textContent = '캠 shaft 각도';
    camLabel.className = 'hud-label';
    camRow.appendChild(camLabel);
    const camValue = document.createElement('span');
    camValue.className = 'hud-value';
    camValue.textContent = '0°';
    camRow.appendChild(camValue);
    section.appendChild(camRow);
    this.camAngleDisplay = camValue;

    parent.appendChild(section);
  }

  private buildFiringSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section';

    // 피어싱 cylinder
    const firingRow = document.createElement('div');
    firingRow.className = 'hud-row';
    const firingLabel = document.createElement('span');
    firingLabel.textContent = '피어싱 실린드';
    firingLabel.className = 'hud-label';
    firingRow.appendChild(firingLabel);
    const firingValue = document.createElement('span');
    firingValue.className = 'hud-value hud-firing';
    firingValue.textContent = '—';
    firingRow.appendChild(firingValue);
    section.appendChild(firingRow);
    this.firingCylinderDisplay = firingValue;

    // 피어싱 order
    const orderRow = document.createElement('div');
    orderRow.className = 'hud-row';
    const orderLabel = document.createElement('span');
    orderLabel.textContent = '피어싱 order';
    orderLabel.className = 'hud-label';
    orderRow.appendChild(orderLabel);
    const orderValue = document.createElement('span');
    orderValue.className = 'hud-value';
    orderValue.textContent = FIRING_ORDER.join(' → ');
    orderRow.appendChild(orderValue);
    section.appendChild(orderRow);
    this.firingOrderDisplay = orderValue;

    parent.appendChild(section);
  }

  private buildStrokeSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section';

    for (const cyl of CYLINDERS) {
      const row = document.createElement('div');
      row.className = 'hud-row stroke-row';

      const cylLabel = document.createElement('span');
      cylLabel.textContent = `#${cyl.id}`;
      cylLabel.className = 'hud-label';
      row.appendChild(cylLabel);

      const strokeValue = document.createElement('span');
      strokeValue.className = 'hud-value stroke-value';
      strokeValue.textContent = '—';
      row.appendChild(strokeValue);

      section.appendChild(row);
      this.strokeDisplays.push(strokeValue);
    }

    parent.appendChild(section);
  }

  private buildPistonSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section';

    // 피스톤 위치 (focused cylinder 또는 전체)
    const posRow = document.createElement('div');
    posRow.className = 'hud-row';
    const posLabel = document.createElement('span');
    posLabel.textContent = '피스톤 위치';
    posLabel.className = 'hud-label';
    posRow.appendChild(posLabel);
    const posValue = document.createElement('span');
    posValue.className = 'hud-value';
    posValue.textContent = '—';
    posRow.appendChild(posValue);
    section.appendChild(posRow);
    this.pistonPosDisplay = posValue;

    // 피스톤 왕복 속도
    const velRow = document.createElement('div');
    velRow.className = 'hud-row';
    const velLabel = document.createElement('span');
    velLabel.textContent = '피스톤 속도';
    velLabel.className = 'hud-label';
    velRow.appendChild(velLabel);
    const velValue = document.createElement('span');
    velValue.className = 'hud-value';
    velValue.textContent = '—';
    velRow.appendChild(velValue);
    section.appendChild(velRow);
    this.pistonVelDisplay = velValue;

    parent.appendChild(section);
  }

  private buildFpsSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section';

    const fpsRow = document.createElement('div');
    fpsRow.className = 'hud-row';
    const fpsLabel = document.createElement('span');
    fpsLabel.textContent = 'FPS';
    fpsLabel.className = 'hud-label';
    fpsRow.appendChild(fpsLabel);
    const fpsValue = document.createElement('span');
    fpsValue.className = 'hud-value hud-fps';
    fpsValue.textContent = '—';
    fpsRow.appendChild(fpsValue);
    section.appendChild(fpsRow);
    this.fpsDisplay = fpsValue;

    parent.appendChild(section);
  }

  private buildDiagramSection(parent: HTMLElement): void {
    const section = document.createElement('div');
    section.className = 'hud-section diagram-section';

    // SVG 다이어그램 (V 레이아웃, 8 실린드)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '220');
    svg.setAttribute('height', '160');
    svg.setAttribute('viewBox', '0 0 220 160');
    svg.setAttribute('class', 'cylinder-diagram');

    // 크랭크 shaft 선 (하단 중앙)
    const crankLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    crankLine.setAttribute('x1', '40');
    crankLine.setAttribute('y1', '140');
    crankLine.setAttribute('x2', '180');
    crankLine.setAttribute('y2', '140');
    crankLine.setAttribute('stroke', '#6b727c');
    crankLine.setAttribute('stroke-width', '3');
    svg.appendChild(crankLine);

    // 8 실린드: V 레이아웃 (Bank A -X, Bank B +X)
    // 각 실린드 원 + 라벨
    const positions = this.getCylinderDiagramPositions();
    for (let i = 0; i < CYLINDERS.length; i++) {
      const cyl = CYLINDERS[i];
      const pos = positions[i];

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', String(pos.x));
      circle.setAttribute('cy', String(pos.y));
      circle.setAttribute('r', '12');
      circle.setAttribute('fill', '#374151');
      circle.setAttribute('stroke', '#9ca3af');
      circle.setAttribute('stroke-width', '1.5');
      svg.appendChild(circle);
      this.diagramCircles.push(circle);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', String(pos.x));
      label.setAttribute('y', String(pos.y + 4));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('fill', '#e5e7eb');
      label.setAttribute('font-size', '11');
      label.textContent = String(cyl.id);
      svg.appendChild(label);
      this.diagramLabels.push(label);
    }

    section.appendChild(svg);
    parent.appendChild(section);
  }

  /** 다이어그램 실린드 위치 (V 레이아웃) */
  private getCylinderDiagramPositions(): Array<{ x: number; y: number }> {
    // V8: 두 뱅크가 45°로 기울어짐. Bank A (-X), Bank B (+X).
    // 각 뱅크에 4 실린드 (전후 배치). 다이어그램은 단순화:
    //   Bank A 실린드 1,3,5,7 — 왼쪽 대각선 (위-아래)
    //   Bank B 실린드 2,4,6,8 — 오른쪽 대각선 (위-아래)
    const positions: Array<{ x: number; y: number }> = [];
    // Bank A (실린드 1,3,5,7): 왼쪽, 위에서 아래로
    positions.push({ x: 50, y: 30 });   // 실린드 1 (상단 좌)
    positions.push({ x: 60, y: 60 });   // 실린드 3
    positions.push({ x: 70, y: 90 });   // 실린드 5
    positions.push({ x: 80, y: 120 });  // 실린드 7 (하단 좌, 크랭크 근처)
    // Bank B (실린드 2,4,6,8): 오른쪽, 위에서 아래로
    positions.push({ x: 170, y: 30 });  // 실린드 2 (상단 우)
    positions.push({ x: 160, y: 60 });  // 실린드 4
    positions.push({ x: 150, y: 90 });  // 실린드 6
    positions.push({ x: 140, y: 120 }); // 실린드 8 (하단 우)
    return positions;
  }

  /**
   * 매 프레임: HUD 갱신.
   * (FPS 계산은 렌더링 FPS 와 분리 — 물리 시간 별도.)
   */
  update(dt: number, nowMs: number): void {
    const sim = this.engineSim;

    // RPM
    if (this.rpmDisplay) this.rpmDisplay.textContent = String(Math.round(sim.currentRpm));

    // 크랭크 각도 (cycleAngle → 720° 변환)
    if (this.crankAngleDisplay) {
      const deg = Math.round((sim.cycleAngle * 180) / Math.PI);
      this.crankAngleDisplay.textContent = `${deg}°`;
    }

    // 캠 shaft 각도 (크랭크의 1/2)
    if (this.camAngleDisplay) {
      const camDeg = Math.round((sim.crankAngle / 2 * 180) / Math.PI);
      this.camAngleDisplay.textContent = `${camDeg}°`;
    }

    // 피어싱 cylinder
    if (this.firingCylinderDisplay) {
      const firing = sim.getFiringCylinder();
      this.firingCylinderDisplay.textContent = `#${firing}`;
    }

    // 실린드별 스트로프 상태 + 다이어그램 색상
    for (let i = 0; i < CYLINDERS.length; i++) {
      const cyl = CYLINDERS[i];
      const stroke = getStrokeState(cyl.id, sim.crankAngle);
      const color = STROKE_COLORS[stroke];

      // 스트로프 display
      if (this.strokeDisplays[i]) {
        this.strokeDisplays[i].textContent = STROKE_LABELS_KO[stroke];
        this.strokeDisplays[i].style.color = '#' + color.toString(16).padStart(6, '0');
      }

      // 다이어그램 circle 색상
      if (this.diagramCircles[i]) {
        this.diagramCircles[i].setAttribute('fill', '#' + color.toString(16).padStart(6, '0'));
      }
    }

    // 피스톤 위치/속도 (focused cylinder 기준)
    const focus = sim.cylinderFocus;
    if (focus !== null && this.pistonPosDisplay && this.pistonVelDisplay) {
      const cyl = sim.getCylinder(focus);
      if (cyl) {
        const metrics = computePistonMetrics(cyl, sim.crankAngle, sim.omega);
        this.pistonPosDisplay.textContent = `${(metrics.position * 1000).toFixed(1)} mm`;
        this.pistonVelDisplay.textContent = `${(metrics.velocity * 1000).toFixed(1)} mm/s`;
      }
    } else if (this.pistonPosDisplay && this.pistonVelDisplay) {
      // 기본: cylinder 1 기준
      const cyl = CYLINDERS[0];
      const metrics = computePistonMetrics(cyl, sim.crankAngle, sim.omega);
      this.pistonPosDisplay.textContent = `${(metrics.position * 1000).toFixed(1)} mm`;
      this.pistonVelDisplay.textContent = `${(metrics.velocity * 1000).toFixed(1)} mm/s`;
    }

    // FPS 계산 (렌더링 FPS — 물리와 분리)
    this.fpsFrames++;
    if (nowMs - this.fpsLastTime >= 1000) {
      const fps = Math.round(this.fpsFrames * 1000 / (nowMs - this.fpsLastTime));
      if (this.fpsDisplay) this.fpsDisplay.textContent = String(fps);
      this.fpsFrames = 0;
      this.fpsLastTime = nowMs;
    }
  }

  /** 초기 FPS 타임스탬프 설정 */
  resetFps(nowMs: number): void {
    this.fpsLastTime = nowMs;
    this.fpsFrames = 0;
  }

  dispose(): void {
    this.hudPanel.remove();
  }
}