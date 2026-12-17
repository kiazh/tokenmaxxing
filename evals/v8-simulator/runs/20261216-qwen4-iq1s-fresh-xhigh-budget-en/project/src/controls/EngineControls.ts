/**
 * EngineControls.ts
 * ------------------------------------------------------------------
 * Builds the Korean-language control panel and wires it to the engine
 * simulation and scene manager.
 *
 * Basic controls: start/stop, RPM slider (0–8000), slow motion, direct
 * crank angle control (0–720°), step, direction indicator, firing
 * cylinder indicator, crank angle display.
 *
 * Model display options: show/hide each part group, block opacity.
 *
 * Advanced features: exploded view, cylinder focus, X-ray mode, section
 * view.
 */

import { EngineSimulation } from '../core/EngineSimulation';
import { SceneManager } from '../scene/SceneManager';

export interface EngineControlsOptions {
  simulation: EngineSimulation;
  sceneManager: SceneManager;
  container: HTMLElement;
}

export class EngineControls {
  private simulation: EngineSimulation;
  private sceneManager: SceneManager;
  private container: HTMLElement;

  private startStopBtn!: HTMLButtonElement;
  private rpmSlider!: HTMLInputElement;
  private rpmValue!: HTMLElement;
  private crankSlider!: HTMLInputElement;
  private crankValue!: HTMLElement;
  private directionIndicator!: HTMLElement;
  private firingIndicator!: HTMLElement;
  private slowButtons: HTMLButtonElement[] = [];

  // Toggle state for advanced buttons.
  private explodedActive = false;
  private xrayActive = false;
  private sectionActive = false;

  constructor(options: EngineControlsOptions) {
    this.simulation = options.simulation;
    this.sceneManager = options.sceneManager;
    this.container = options.container;

    this.buildUI();
    this.wireEvents();
    this.updateStartStopLabel();
  }

  private buildUI(): void {
    const panel = document.createElement('div');
    panel.className = 'control-panel';
    panel.innerHTML = `
      <h2 class="panel-title">엔진 컨트롤</h2>

      <div class="control-group">
        <label class="control-label">엔진 시작 / 정지</label>
        <button id="startStop" class="btn btn-primary">시작</button>
      </div>

      <div class="control-group">
        <label class="control-label">RPM (0–8000)</label>
        <input type="range" id="rpm" min="0" max="8000" step="10" value="1200" class="slider" />
        <span id="rpmValue" class="value-display">1200 RPM</span>
      </div>

      <div class="control-group">
        <label class="control-label">슬로우 모션</label>
        <div class="btn-row">
          <button data-scale="0.1" class="btn btn-small">0.1x</button>
          <button data-scale="0.25" class="btn btn-small">0.25x</button>
          <button data-scale="0.5" class="btn btn-small">0.5x</button>
          <button data-scale="1" class="btn btn-small active">1x</button>
        </div>
      </div>

      <div class="control-group">
        <label class="control-label">크랭크 각도 직접 제어 (0–720°)</label>
        <input type="range" id="crank" min="0" max="720" step="1" value="0" class="slider" />
        <span id="crankValue" class="value-display">0°</span>
      </div>

      <div class="control-group">
        <label class="control-label">스텝 (1도씩 전진/후진)</label>
        <div class="btn-row">
          <button id="stepBack" class="btn btn-small">◀ 1도</button>
          <button id="stepFwd" class="btn btn-small">1도 ▶</button>
        </div>
      </div>

      <div class="control-group info-row">
        <div class="info-item">
          <span class="info-label">회전 방향</span>
          <span id="direction" class="info-value">정방향</span>
        </div>
        <div class="info-item">
          <span class="info-label">현재 점화 실린더</span>
          <span id="firing" class="info-value">-</span>
        </div>
      </div>

      <h2 class="panel-title">모델 표시 옵션</h2>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showBlock" checked />
        <label for="showBlock">엔진 블록</label>
        <input type="range" id="blockOpacity" min="0" max="100" step="1" value="100" class="slider-small" title="블록 투명도" />
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showHeads" checked />
        <label for="showHeads">실린더 헤드</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showPistons" checked />
        <label for="showPistons">피스톤</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showRods" checked />
        <label for="showRods">connecting rod (연결 rod)</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showCrank" checked />
        <label for="showCrank">크랭크轴 → 크랭크 shaft</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showCam" checked />
        <label for="showCam">camshaft (cam shaft)</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showValves" checked />
        <label for="showValves">밸브</label>
      </div>

      <div class="control-group checkbox-row">
        <input type="checkbox" id="showCombustion" checked />
        <label for="showCombustion">combustion effect (연소 효과)</label>
      </div>

      <h2 class="panel-title">고급 기능</h2>

      <div class="control-group">
        <button id="exploded" class="btn btn-secondary">분해 보기 (Exploded View)</button>
      </div>

      <div class="control-group">
        <label class="control-label">실린더 포커스</label>
        <select id="cylinderFocus" class="select">
          <option value="">없음</option>
          <option value="1">1번 실린더</option>
          <option value="2">2번 실린더</option>
          <option value="3">3번 실린더</option>
          <option value="4">4번 실린더</option>
          <option value="5">5번 실린더</option>
          <option value="6">6번 실린더</option>
          <option value="7">7번 실린더</option>
          <option value="8">8번 실린더</option>
        </select>
      </div>

      <div class="control-group">
        <button id="xray" class="btn btn-secondary">X-ray 모드 (투시)</button>
      </div>

      <div class="control-group">
        <button id="section" class="btn btn-secondary">단面 → 섹션 (Section View)</button>
      </div>
    `;

    this.container.appendChild(panel);

    this.startStopBtn = panel.querySelector('#startStop') as HTMLButtonElement;
    this.rpmSlider = panel.querySelector('#rpm') as HTMLInputElement;
    this.rpmValue = panel.querySelector('#rpmValue') as HTMLElement;
    this.crankSlider = panel.querySelector('#crank') as HTMLInputElement;
    this.crankValue = panel.querySelector('#crankValue') as HTMLElement;
    this.directionIndicator = panel.querySelector('#direction') as HTMLElement;
    this.firingIndicator = panel.querySelector('#firing') as HTMLElement;
    this.slowButtons = Array.from(panel.querySelectorAll('.btn-row button[data-scale]')) as HTMLButtonElement[];
  }

  private wireEvents(): void {
    const panel = this.container.querySelector('.control-panel') as HTMLElement;

    this.startStopBtn.addEventListener('click', () => {
      this.simulation.toggle();
      this.updateStartStopLabel();
    });

    this.rpmSlider.addEventListener('input', () => {
      const rpm = parseInt(this.rpmSlider.value, 10);
      this.simulation.setRpm(rpm);
      this.rpmValue.textContent = `${rpm} RPM`;
    });

    for (const btn of this.slowButtons) {
      btn.addEventListener('click', () => {
        const scale = parseFloat(btn.dataset.scale!);
        this.simulation.setTimeScale(scale);
        for (const b of this.slowButtons) b.classList.remove('active');
        btn.classList.add('active');
      });
    }

    this.crankSlider.addEventListener('input', () => {
      const deg = parseInt(this.crankSlider.value, 10);
      this.simulation.setCrankAngleDeg(deg);
      this.crankValue.textContent = `${deg}°`;
    });

    panel.querySelector('#stepBack')!.addEventListener('click', () => {
      this.simulation.setCrankAngleDeg(this.simulation.crankAngleDeg - 1);
    });
    panel.querySelector('#stepFwd')!.addEventListener('click', () => {
      this.simulation.setCrankAngleDeg(this.simulation.crankAngleDeg + 1);
    });

    // Visibility toggles.
    const bind = (id: string, part: string) => {
      panel.querySelector(`#${id}`)!.addEventListener('change', (e) => {
        const checked = (e.target as HTMLInputElement).checked;
        this.sceneManager.setPartVisible(part, checked);
      });
    };
    bind('showBlock', 'block');
    bind('showHeads', 'heads');
    bind('showPistons', 'pistons');
    bind('showRods', 'rods');
    bind('showCrank', 'crankshaft');
    bind('showCam', 'camshafts');
    bind('showValves', 'valves');

    panel.querySelector('#blockOpacity')!.addEventListener('input', (e) => {
      const value = parseInt((e.target as HTMLInputElement).value, 10);
      this.sceneManager.setBlockOpacity(value / 100);
    });

    panel.querySelector('#showCombustion')!.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      this.sceneManager.setCombustionVisible(checked);
    });

    // Exploded view.
    panel.querySelector('#exploded')!.addEventListener('click', () => {
      this.explodedActive = !this.explodedActive;
      this.sceneManager.setExploded(this.explodedActive);
      const btn = panel.querySelector('#exploded') as HTMLButtonElement;
      btn.textContent = this.explodedActive
        ? '조립 보기 (Assembled View)'
        : '분해 보기 (Exploded View)';
    });

    // Cylinder focus.
    panel.querySelector('#cylinderFocus')!.addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      this.sceneManager.setFocusedCylinder(value === '' ? null : parseInt(value, 10));
    });

    // X-ray mode.
    panel.querySelector('#xray')!.addEventListener('click', () => {
      this.xrayActive = !this.xrayActive;
      this.sceneManager.setXray(this.xrayActive);
    });

    // Section view.
    panel.querySelector('#section')!.addEventListener('click', () => {
      this.sectionActive = !this.sectionActive;
      this.sceneManager.setSection(this.sectionActive);
    });
  }

  private updateStartStopLabel(): void {
    if (this.simulation.isRunning) {
      this.startStopBtn.textContent = '정지';
      this.startStopBtn.classList.add('btn-danger');
    } else {
      this.startStopBtn.textContent = '시작';
      this.startStopBtn.classList.remove('btn-danger');
    }
  }

  /** Get the currently focused cylinder id (or null). */
  getCurrentFocus(): number | null {
    const sel = this.container.querySelector('#cylinderFocus') as HTMLSelectElement;
    if (!sel || sel.value === '') return null;
    return parseInt(sel.value, 10);
  }

  /** Update dynamic indicators (called each frame). */
  updateIndicators(): void {
    this.directionIndicator.textContent =
      this.simulation.direction >= 0 ? '정방향' : '역방향';

    const firing = this.simulation.cycle.getFiringCylinder(
      this.simulation.crankAngleDeg,
    );
    this.firingIndicator.textContent = firing !== null ? `${firing}번` : '-';

    const deg = Math.round(this.simulation.crankAngleDeg);
    this.crankValue.textContent = `${deg}°`;
    if (Math.abs(parseInt(this.crankSlider.value, 10) - deg) > 2) {
      this.crankSlider.value = deg.toString();
    }
  }
}