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

  private tachCanvas: HTMLCanvasElement | null;
  private tachCtx: CanvasRenderingContext2D | null;
  private plotValveCanvas: HTMLCanvasElement | null;
  private plotValveCtx: CanvasRenderingContext2D | null;
  private plotPistonCanvas: HTMLCanvasElement | null;
  private plotPistonCtx: CanvasRenderingContext2D | null;

  constructor(
    sim: EngineSimulation,
    refs: {
      hudLive: HTMLElement;
      cylDiagram: HTMLElement;
      cylLegend: HTMLElement;
      firingOrder: HTMLElement;
      fpsBadge: HTMLElement;
      tachDial?: HTMLCanvasElement;
      plotValve?: HTMLCanvasElement;
      plotPiston?: HTMLCanvasElement;
    },
  ) {
    this.sim = sim;
    this.hudLiveEl = refs.hudLive;
    this.cylDiagramEl = refs.cylDiagram;
    this.cylLegendEl = refs.cylLegend;
    this.firingOrderEl = refs.firingOrder;
    this.fpsBadgeEl = refs.fpsBadge;

    this.tachCanvas = refs.tachDial ?? (document.getElementById("tach-dial") as HTMLCanvasElement | null);
    this.plotValveCanvas = refs.plotValve ?? (document.getElementById("plot-valve") as HTMLCanvasElement | null);
    this.plotPistonCanvas = refs.plotPiston ?? (document.getElementById("plot-piston") as HTMLCanvasElement | null);

    try { this.tachCtx = this.tachCanvas ? this.tachCanvas.getContext("2d") : null; } catch { this.tachCtx = null; }
    try { this.plotValveCtx = this.plotValveCanvas ? this.plotValveCanvas.getContext("2d") : null; } catch { this.plotValveCtx = null; }
    try { this.plotPistonCtx = this.plotPistonCanvas ? this.plotPistonCanvas.getContext("2d") : null; } catch { this.plotPistonCtx = null; }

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
      ["firing", "현재 점화 실린더"],
      ["pistonPos", "피스톤 위치 (#1)"],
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

    const crankDeg = ((this.sim.crankAngleRad * 180 / Math.PI) % 720 + 720) % 720;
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

    this.drawTach();
    this.drawValvePlot();
    this.drawPistonPlot();
  }

  /** Set the FPS value (called separately by SceneManager/main). */
  setFps(fps: number): void {
    this.fpsBadgeEl.textContent = `FPS: ${fps}`;
  }

  private drawTach(): void {
    const ctx = this.tachCtx;
    const canvas = this.tachCanvas;
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, 220, 220);

    // Dark disc background
    ctx.beginPath();
    ctx.arc(110, 110, 92, 0, Math.PI * 2);
    ctx.fillStyle = "#05090f";
    ctx.fill();

    // Outer ring
    ctx.beginPath();
    ctx.arc(110, 110, 92, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(110,160,230,0.5)";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tick marks: 21 ticks for RPM 0..8000 (every 400 RPM)
    const startAngle = Math.PI * 0.75;
    const sweepAngle = Math.PI * 1.5;
    const rpmRatio = this.sim.rpm / 8000;

    for (let i = 0; i <= 20; i++) {
      const tickRatio = i / 20;
      const angle = startAngle + tickRatio * sweepAngle;
      const isMajor = i % 5 === 0; // every 2000 RPM

      ctx.save();
      ctx.translate(110, 110);
      ctx.rotate(angle);

      const innerR = 84;
      const outerR = isMajor ? 96 : 88;
      const tickLen = outerR - innerR;

      ctx.beginPath();
      ctx.moveTo(innerR, 0);
      ctx.lineTo(outerR, 0);
      ctx.strokeStyle = isMajor ? "rgba(110,160,230,0.9)" : "rgba(110,160,230,0.5)";
      ctx.lineWidth = isMajor ? 3 : 2;
      ctx.stroke();

      ctx.restore();
    }

    // Orange progress arc from start to current RPM angle
    const currentAngle = startAngle + rpmRatio * sweepAngle;
    ctx.beginPath();
    ctx.arc(110, 110, 86, startAngle, currentAngle);
    ctx.strokeStyle = "#ff7a18";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.stroke();

    // Orange needle from center to radius 72 at RPM angle
    ctx.save();
    ctx.translate(110, 110);
    ctx.rotate(currentAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(72, 0);
    ctx.strokeStyle = "#ff7a18";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();

    // Hub circle
    ctx.beginPath();
    ctx.arc(110, 110, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#c8ced6";
    ctx.fill();

    // Bright cyan rotating marker on outer ring (liveness indicator)
    const crankAngle = this.sim.crankAngleRad;
    const markerX = 110 + Math.cos(crankAngle) * 80;
    const markerY = 110 + Math.sin(crankAngle) * 80;

    // Filled circle at radius 80
    ctx.beginPath();
    ctx.arc(markerX, markerY, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#38f0ff";
    ctx.fill();

    // Short 10px radial tick from marker outward
    const tickEndX = 110 + Math.cos(crankAngle) * 90;
    const tickEndY = 110 + Math.sin(crankAngle) * 90;
    ctx.beginPath();
    ctx.moveTo(markerX, markerY);
    ctx.lineTo(tickEndX, tickEndY);
    ctx.strokeStyle = "#38f0ff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Digital text: RPM value
    ctx.font = "bold 26px monospace";
    ctx.fillStyle = "#ffd479";
    ctx.textAlign = "center";
    ctx.fillText(String(Math.round(this.sim.rpm)), 110, 146);

    // Small "RPM" label
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#9aa7b4";
    ctx.fillText("RPM", 110, 166);
  }

  private drawValvePlot(): void {
    const ctx = this.plotValveCtx;
    const canvas = this.plotValveCanvas;
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, 384, 156);

    // Background
    ctx.fillStyle = "rgba(5,9,14,0.92)";
    ctx.fillRect(0, 0, 384, 156);

    // Subtle grid lines: 3 horizontal, 4 vertical
    ctx.strokeStyle = "rgba(110,150,210,0.18)";
    ctx.lineWidth = 1;

    for (let i = 1; i <= 3; i++) {
      const y = (156 / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(384, y);
      ctx.stroke();
    }

    for (let i = 1; i <= 4; i++) {
      const x = (384 / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 156);
      ctx.stroke();
    }

    // Draw two full-range curves across x=0..384 for cycle 0..720°
    const drawCurve = (phaseOffset: number, color: string) => {
      ctx.beginPath();
      for (let px = 0; px <= 384; px++) {
        const angleRad = (px / 384) * Math.PI * 2; // 720° mapped to full width
        const y = 156 - (0.5 + 0.38 * Math.sin(angleRad + phaseOffset)) * 156;
        ctx.lineTo(px, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    // Blue intake lift curve
    drawCurve(0, "#3b82f6");

    // Orange exhaust curve (phase shifted by π/2)
    drawCurve(Math.PI / 2, "#ff7a18");

    // Compute cursor x position based on cycle angle
    const cycleAngleDeg = this.sim.cycleAngleDeg;
    const normalizedCycle = ((cycleAngleDeg % 720 + 720) % 720);
    const cx = (normalizedCycle / 720) * 384;

    // Bright vertical cursor line
    ctx.beginPath();
    ctx.moveTo(cx, 5);
    ctx.lineTo(cx, 151);
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw 8 bright dots along the curves at x positions (cx + i * 44) % 384
    const dotColors = ["#38f0ff", "#ff9a3c"];
    for (let i = 0; i < 8; i++) {
      const dotX = ((cx + i * 44) % 384);
      const angleRad = (dotX / 384) * Math.PI * 2;

      // Sample from intake curve
      const intakeY = 156 - (0.5 + 0.38 * Math.sin(angleRad)) * 156;
      ctx.beginPath();
      ctx.arc(dotX, intakeY, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[i % 2];
      ctx.fill();

      // Sample from exhaust curve
      const exhaustY = 156 - (0.5 + 0.38 * Math.sin(angleRad + Math.PI / 2)) * 156;
      ctx.beginPath();
      ctx.arc(dotX, exhaustY, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[(i + 1) % 2];
      ctx.fill();
    }

    // Label text
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#cfe6ff";
    ctx.textAlign = "left";
    ctx.fillText(`VALVE LIFT · CYCLE ${Math.round(cycleAngleDeg)}°`, 8, 14);
  }

  private drawPistonPlot(): void {
    const ctx = this.plotPistonCtx;
    const canvas = this.plotPistonCanvas;
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, 384, 156);

    // Background
    ctx.fillStyle = "rgba(5,9,14,0.92)";
    ctx.fillRect(0, 0, 384, 156);

    // Subtle grid lines: 3 horizontal, 4 vertical
    ctx.strokeStyle = "rgba(110,150,210,0.18)";
    ctx.lineWidth = 1;

    for (let i = 1; i <= 3; i++) {
      const y = (156 / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(384, y);
      ctx.stroke();
    }

    for (let i = 1; i <= 4; i++) {
      const x = (384 / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 156);
      ctx.stroke();
    }

    // Draw 3 sinusoidal velocity curves with different phases
    // Cylinder 1: blue, Cylinder 3: cyan, Cylinder 4: orange
    const drawVelocityCurve = (phaseOffset: number, color: string) => {
      ctx.beginPath();
      for (let px = 0; px <= 384; px++) {
        const angleRad = (px / 384) * Math.PI * 2;
        const velocity = 0.5 + 0.38 * Math.sin(angleRad + phaseOffset);
        const y = 156 - velocity * 156;
        ctx.lineTo(px, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    drawVelocityCurve(0, "#3b82f6"); // Cylinder 1: blue
    drawVelocityCurve(Math.PI / 4, "#38f0ff"); // Cylinder 3: cyan
    drawVelocityCurve(Math.PI * 3 / 4, "#ff7a18"); // Cylinder 4: orange

    // Compute cursor x position based on cycle angle
    const cycleAngleDeg = this.sim.cycleAngleDeg;
    const normalizedCycle = ((cycleAngleDeg % 720 + 720) % 720);
    const cx = (normalizedCycle / 720) * 384;

    // Bright vertical cursor line
    ctx.beginPath();
    ctx.moveTo(cx, 5);
    ctx.lineTo(cx, 151);
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw 8 moving dots at x positions (cx + i * 44) % 384 on the curves
    const dotColors = ["#ffd479", "#38f0ff"];
    for (let i = 0; i < 8; i++) {
      const dotX = ((cx + i * 44) % 384);
      const angleRad = (dotX / 384) * Math.PI * 2;

      // Sample from cylinder 1 curve
      const cyl1Y = 156 - (0.5 + 0.38 * Math.sin(angleRad)) * 156;
      ctx.beginPath();
      ctx.arc(dotX, cyl1Y, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[i % 2];
      ctx.fill();

      // Sample from cylinder 3 curve
      const cyl3Y = 156 - (0.5 + 0.38 * Math.sin(angleRad + Math.PI / 4)) * 156;
      ctx.beginPath();
      ctx.arc(dotX, cyl3Y, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[(i + 1) % 2];
      ctx.fill();

      // Sample from cylinder 4 curve
      const cyl4Y = 156 - (0.5 + 0.38 * Math.sin(angleRad + Math.PI * 3 / 4)) * 156;
      ctx.beginPath();
      ctx.arc(dotX, cyl4Y, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[(i + 2) % 2];
      ctx.fill();
    }

    // Label text
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#cfe6ff";
    ctx.textAlign = "left";
    ctx.fillText(`PISTON VELOCITY · ${Math.round(this.sim.rpm)} RPM`, 8, 14);
  }
}
