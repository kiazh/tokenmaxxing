import { EngineSimulation } from "../core/EngineSimulation";
import { FourStrokeCycle, StrokeName } from "../core/FourStrokeCycle";

/**
 * EngineHUD — displays real-time engine information on screen.
 *
 * Shows: current RPM, crank angle, camshaft angle, firing cylinder, firing
 * order, stroke state of each cylinder, piston position, piston reciprocating
 * velocity, and real-time FPS. Also renders a simple 8-cylinder diagram whose
 * colors update in real time as the crank rotates.
 *
 * Note: only kinematically derived quantities (angles, positions, velocities)
 * are shown — no torque/pressure/power "measured" values, per spec §9.
 */

export class EngineHUD {
  private sim: EngineSimulation;

  private hudLiveEl: HTMLElement;
  private cylDiagramEl: HTMLElement;
  private cylLegendEl: HTMLElement;
  private firingOrderEl: HTMLElement;
  private fpsBadgeEl: HTMLElement;

  private rows: Map<string, HTMLElement> = new Map();
  private cylCells: Map<number, HTMLElement> = new Map();

  constructor(
    sim: EngineSimulation,
    refs: {
      hudLive: HTMLElement;
      cylDiagram: HTMLElement;
      cylLegend: HTMLElement;
      firingOrder: HTMLElement;
      fpsBadge: HTMLElement;
    },
  ) {
    this.sim = sim;
    this.hudLiveEl = refs.hudLive;
    this.cylDiagramEl = refs.cylDiagram;
    this.cylLegendEl = refs.cylLegend;
    this.firingOrderEl = refs.firingOrder;
    this.fpsBadgeEl = refs.fpsBadge;

    this.buildRows();
    this.buildCylDiagram();
    this.buildFiringOrder();
    this.buildLegend();
  }

  private buildRows(): void {
    const labels: [string, string][] = [
      ["rpm", "현재 RPM"],
      ["crank", "크랭크 각도"],
      ["cam", "캠축 각도"],
      ["firing", "현재 firing 실린더"],
      ["pistonPos", "피스톤 위치 (#1)],"],
      ["pistonVel", "피스톤 왕복 속도 (#1)"],
    ];
    for (const [key, label] of labels) {
      const row = document.createElement("div");
      row.className = "hud-row";
      row.innerHTML = `<span class="k">${label}</span><span class="v" data-key="${key}">--</span>`;
      this.hudLiveEl.appendChild(row);
      this.rows.set(key, row.querySelector(".v") as HTMLElement);
    }
  }

  private buildCylDiagram(): void {
    const layout = [1, 3, 5, 7, 2, 4, 6, 8];
    for (const id of layout) {
      const cell = document.createElement("div");
      cell.className = "cyl-cell";
      cell.innerHTML = `<span class="cyl-name">#${id}</span><span class="cyl-stroke">--</span>`;
      this.cylDiagramEl.appendChild(cell);
      this.cylCells.set(id, cell);
    }
  }

  private buildFiringOrder(): void {
    const order = [1, 8, 4, 3, 6, 5, 7, 2];
    for (const id of order) {
      const item = document.createElement("span");
      item.className = "fo-item";
      item.textContent = String(id);
      this.firingOrderEl.appendChild(item);
    }
  }

  private buildLegend(): void {
    const strokes: [StrokeName, string, string][] = [
      ["intake", "흡기", "#3b82f6"],
      ["compression", "압축", "#a855f7"],
      ["power", "연소", "#ff6b1a"],
      ["exhaust", "배기", "#9ca3af"],
    ];
    for (const [stroke, label, color] of strokes) {
      const chip = document.createElement("span");
      chip.className = "legend-chip";
      chip.innerHTML = `<span class="legend-dot" style="background:${color}"></span>${label}`;
      this.cylLegendEl.appendChild(chip);
    }
  }

  /** Update all HUD values from the current engine state. */
  update(): void {
    this.rows.get("rpm")!.textContent = `${Math.round(this.sim.rpm)} RPM`;

    const crankDeg = ((this.sim.crankAngleRad * 180 / Math.PI) % 360 + 360) % 360;
    this.rows.get("crank")!.textContent = `${Math.round(crankDeg)}°`;

    const camDeg = ((this.sim.crankAngleRad / 2) * 180 / Math.PI % 360 + 360) % 360;
    this.rows.get("cam")!.textContent = `${Math.round(camDeg)}°`;

    const firing = this.sim.firingCylinder;
    this.rows.get("firing")!.textContent = firing > 0 ? `#${firing}` : "—";

    const st1 = this.sim.getPistonState(1);
    this.rows.get("pistonPos")!.textContent = `${(st1.s * 1000).toFixed(1)} mm`;
    this.rows.get("pistonVel")!.textContent = `${(st1.velocity * 1000).toFixed(1)} mm/s`;

    // Cylinder diagram.
    const states = this.sim.getCylinderStates();
    for (const st of states) {
      const cell = this.cylCells.get(st.id);
      if (!cell) continue;
      const strokeEl = cell.querySelector(".cyl-stroke") as HTMLElement;
      const color = FourStrokeCycle.strokeColors()[st.stroke];
      cell.style.background = `rgba(${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)},0.18)`;
      strokeEl.textContent = FourStrokeCycle.strokeLabelsKo()[st.stroke];
      cell.classList.toggle("firing", st.firing);
    }

    // Highlight the firing cylinder in the firing-order list.
    const foItems = this.firingOrderEl.querySelectorAll(".fo-item");
    foItems.forEach((item) => {
      item.classList.toggle("active", parseInt(item.textContent!, 10) === firing);
    });
  }

  /** Set the FPS value (called separately by SceneManager/main). */
  setFps(fps: number): void {
    this.fpsBadgeEl.textContent = `FPS: ${fps}`;
  }
}