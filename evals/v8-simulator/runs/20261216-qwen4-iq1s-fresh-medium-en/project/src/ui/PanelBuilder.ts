/**
 * PanelBuilder.ts
 *
 * Builds the left (info) and right (control) panels.
 * Connects UI widgets to the engine simulation and scene manager.
 */

import * as THREE from 'three';
import { EngineControls } from '../controls/EngineControls';
import { SceneManager } from '../scene/SceneManager';
import { CameraController, ViewPreset } from '../scene/CameraController';
import { ENGINE_SPEC } from '../core/EngineKinematics';

// Type for the simulator instance (accessed via window.v8Simulator)
interface SimulatorInstance {
  setView(preset: ViewPreset, cylinderId?: number): void;
  engineBlock: any;
  pistons: Map<number, any>;
  rods: Map<number, any>;
  crankshaft: any;
  camshafts: Map<string, any>;
  valves: Map<number, any[]>;
  combustionEffect: any;
  simulation: any;
}

/**
 * PanelBuilder — constructs UI panels and wires them to the simulator.
 */
export class PanelBuilder {
  private simulator: SimulatorInstance;
  private controls: EngineControls;
  private sceneManager: SceneManager;
  private cameraController: CameraController;
  private isRecording = false;
  private autoRotate = false;

  constructor(simulator: SimulatorInstance) {
    this.simulator = simulator;
    this.controls = (window as any).v8Controls || new EngineControls(simulator.simulation);
    this.sceneManager = (simulator as any).sceneManager;
    this.cameraController = (simulator as any).cameraController;
  }

  /**
   * Build the left info panel.
   */
  public buildInfoPanel(): void {
    const body = document.getElementById('info-panel-body')!;
    body.innerHTML = '';

    // Engine specifications section
    const specSection = this.createSection('엔진 사양 (Engine Specifications)');
    this.addRow(specSection, '엔진 타입', '90° V8, 4-stroke 가솔린');
    this.addRow(specSection, '실린더 수', '8 (좌/우 각 4개)');
    this.addRow(specSection, '크랭크샤프트', '크로스 플레인 (cross-plane)');
    this.addRow(specSection, '크랭크 핀', '4개, 90° 위상');
    this.addRow(specSection, '피스톤', '8개');
    this.addRow(specSection, '연결 로드', '8개');
    this.addRow(specSection, '캠샤프트', '뱅크당 1개, 총 2개');
    this.addRow(specSection, '밸브', '16개 (吸入 + 배기)');
    this.addRow(specSection, '점화 interval', '90° 크랭크 회전');
    this.addRow(specSection, '전체 operating cycle', '720°');
    body.appendChild(specSection);

    // Cylinder numbering section
    const cylSection = this.createSection('실린더 번호 (Cylinder Numbering)');
    this.addRow(cylSection, '한 뱅크', '1, 3, 5, 7');
    this.addRow(cylSection, '반대 뱅크', '2, 4, 6, 8');
    body.appendChild(cylSection);

    // Firing order section
    const firingSection = this.createSection('점화 순서 (Firing Order)');
    const firingOrder = document.createElement('div');
    firingOrder.style.cssText = `
      font-family: 'Consolas', monospace; font-size: 16px;
      color: #ffb27d; text-align: center; padding: 8px;
      background: rgba(255,107,53,0.1); border-radius: 6px;
      margin-top: 4px;
    `;
    firingOrder.textContent = ENGINE_SPEC.FIRING_ORDER.join(' → ');
    firingSection.appendChild(firingOrder);
    body.appendChild(firingSection);

    // Cylinder diagram section
    const diagramSection = this.createSection('실린더 상태 다이어그램 (Cylinder State Diagram)');
    const diagram = document.createElement('div');
    diagram.style.cssText = `
      display: grid; grid-template-columns: repeat(4, 1fr);
      gap: 6px; margin-top: 8px;
    `;

    for (let cyl = 1; cyl <= 8; cyl++) {
      const cell = document.createElement('div');
      cell.style.cssText = `
        aspect-ratio: 1; border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.08);
        display: flex; align-items: center; justify-content: center;
        font-size: 13px; font-weight: 600; cursor: pointer;
        transition: all 0.25s ease;
        background: rgba(255,255,255,0.04);
      `;
      cell.textContent = `${cyl}`;
      cell.addEventListener('click', () => {
        this.simulator.setView('cylinder', cyl);
      });
      diagram.appendChild(cell);
    }

    diagramSection.appendChild(diagram);
    body.appendChild(diagramSection);

    // Real-time info section
    const infoSection = this.createSection('실시간 정보 (Real-Time Information)');
    this.addRow(infoSection, '현재 RPM', '--');
    this.addRow(infoSection, '크랭크 각도', '--');
    this.addRow(infoSection, '캠shaft 각도', '--');
    this.addRow(infoSection, '현재 점화 cylinder', '--');
    this.addRow(infoSection, 'FPS', '--');
    body.appendChild(infoSection);
  }

  /**
   * Build the right control panel.
   */
  public buildControlPanel(): void {
    const body = document.getElementById('control-panel-body')!;
    body.innerHTML = '';

    // Engine start/stop section
    const engineSection = this.createSection('엔진 시작/정지 (Engine Start/Stop)');
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display: flex; gap: 6px; margin-bottom: 8px;';

    const startBtn = document.createElement('button');
    startBtn.textContent = '시작 (Start)';
    startBtn.className = 'btn primary';
    startBtn.addEventListener('click', () => {
      this.controls.startEngine();
      updateStatus();
    });

    const stopBtn = document.createElement('button');
    stopBtn.textContent = '정지 (Stop)';
    stopBtn.className = 'btn';
    stopBtn.addEventListener('click', () => {
      this.controls.stopEngine();
      updateStatus();
    });

    btnRow.appendChild(startBtn);
    btnRow.appendChild(stopBtn);
    engineSection.appendChild(btnRow);
    body.appendChild(engineSection);

    // RPM slider section
    const rpmSection = this.createSection('RPM 슬라이더 (0–8,000 RPM)');
    const rpmSlider = document.createElement('input');
    rpmSlider.type = 'range';
    rpmSlider.min = '0';
    rpmSlider.max = '8000';
    rpmSlider.value = '800';
    rpmSlider.style.cssText = 'width: 100%; margin-bottom: 4px;';

    const rpmLabel = document.createElement('div');
    rpmLabel.style.cssText = `
      display: flex; justify-content: space-between;
      font-size: 12px; color: #9aa0a6; margin-bottom: 4px;
    `;
    rpmLabel.innerHTML = '<span>RPM</span><span id="rpm-display">800</span>';

    rpmSlider.addEventListener('input', () => {
      this.controls.setRpm(parseInt(rpmSlider.value));
      document.getElementById('rpm-display')!.textContent = rpmSlider.value;
    });

    rpmSection.appendChild(rpmLabel);
    rpmSection.appendChild(rpmSlider);
    body.appendChild(rpmSection);

    // Slow motion section
    const slowSection = this.createSection('슬로우 모션 (Slow Motion)');
    const slowBtnRow = document.createElement('div');
    slowBtnRow.style.cssText = 'display: flex; gap: 4px; flex-wrap: wrap;';

    for (const factor of [0.1, 0.25, 0.5, 1.0]) {
      const btn = document.createElement('button');
      btn.textContent = `${factor}x`;
      btn.className = 'btn';
      btn.addEventListener('click', () => {
        this.controls.setSlowMotionFactor(factor);
        slowBtnRow.querySelectorAll('.btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
      slowBtnRow.appendChild(btn);
    }

    slowSection.appendChild(slowBtnRow);
    body.appendChild(slowSection);

    // Crank angle control section
    const crankSection = this.createSection('크랭크 각도 직접 제어 (0–720°)');
    const crankSlider = document.createElement('input');
    crankSlider.type = 'range';
    crankSlider.min = '0';
    crankSlider.max = '720';
    crankSlider.value = '0';
    crankSlider.style.cssText = 'width: 100%; margin-bottom: 4px;';

    const crankLabel = document.createElement('div');
    crankLabel.style.cssText = `
      display: flex; justify-content: space-between;
      font-size: 12px; color: #9aa0a6; margin-bottom: 4px;
    `;
    crankLabel.innerHTML = '<span>크랭크 각도</span><span id="crank-display">0°</span>';

    crankSlider.addEventListener('input', () => {
      this.controls.setCrankAngle(parseInt(crankSlider.value));
      document.getElementById('crank-display')!.textContent = `${crankSlider.value}°`;
    });

    crankSection.appendChild(crankLabel);
    crankSection.appendChild(crankSlider);
    body.appendChild(crankSection);

    // Step mode section
    const stepSection = this.createSection('스텝 모드 (Step Mode)');
    const stepBtnRow = document.createElement('div');
    stepBtnRow.style.cssText = 'display: flex; gap: 4px; margin-bottom: 8px;';

    const stepBtn = document.createElement('button');
    stepBtn.textContent = '스텝 (Step)';
    stepBtn.className = 'btn';
    stepBtn.addEventListener('click', () => {
      this.controls.step();
    });

    const enableStepBtn = document.createElement('button');
    enableStepBtn.textContent = '스텝 활성화 (Enable)';
    enableStepBtn.className = 'btn';
    enableStepBtn.addEventListener('click', () => {
      this.controls.enableStepMode(true);
      enableStepBtn.classList.add('active');
    });

    stepBtnRow.appendChild(stepBtn);
    stepBtnRow.appendChild(enableStepBtn);
    stepSection.appendChild(stepBtnRow);
    body.appendChild(stepSection);

    // Model display options section
    const displaySection = this.createSection('모델 표시 옵션 (Model Display Options)');
    this.addToggle(displaySection, '엔진 블록 표시', true, (visible: boolean) => {
      this.simulator.engineBlock.setPartVisible(
        this.simulator.engineBlock.getBlockParts(), visible
      );
    });
    this.addToggle(displaySection, '실린더 헤드 표시', true, (visible: boolean) => {
      this.simulator.engineBlock.setPartVisible(
        this.simulator.engineBlock.getHeadParts(), visible
      );
    });
    this.addToggle(displaySection, '피스톤 표시', true, (visible: boolean) => {
      for (const piston of this.simulator.pistons.values()) {
        piston.group.visible = visible;
      }
    });
    this.addToggle(displaySection, '연결 로드 표시', true, (visible: boolean) => {
      for (const rod of this.simulator.rods.values()) {
        rod.group.visible = visible;
      }
    });
    this.addToggle(displaySection, '크랭크샤프트 표시', true, (visible: boolean) => {
      this.simulator.crankshaft.group.visible = visible;
    });
    this.addToggle(displaySection, '캠샤프트 표시', true, (visible: boolean) => {
      for (const camshaft of this.simulator.camshafts.values()) {
        camshaft.group.visible = visible;
      }
    });
    this.addToggle(displaySection, '밸브 표시', true, (visible: boolean) => {
      for (const valveArray of this.simulator.valves.values()) {
        for (const valve of valveArray) {
          valve.group.visible = visible;
        }
      }
    });
    this.addToggle(displaySection, '연소 시각 효과', true, (visible: boolean) => {
      this.simulator.combustionEffect.setVisible(visible);
    });

    body.appendChild(displaySection);

    // Advanced features section
    const advancedSection = this.createSection('고급 기능 (Advanced Features)');

    // Exploded view button
    const explodedBtn = document.createElement('button');
    explodedBtn.textContent = '분해 뷰 (Exploded View)';
    explodedBtn.className = 'btn';
    explodedBtn.addEventListener('click', () => {
      this.toggleExplodedView(explodedBtn);
    });
    advancedSection.appendChild(explodedBtn);

    // X-ray mode button
    const xrayBtn = document.createElement('button');
    xrayBtn.textContent = 'X-ray 모드 (X-ray Mode)';
    xrayBtn.className = 'btn';
    xrayBtn.addEventListener('click', () => {
      this.toggleXRayMode(xrayBtn);
    });
    advancedSection.appendChild(xrayBtn);

    // Section view button
    const sectionBtn = document.createElement('button');
    sectionBtn.textContent = '섀션 뷰 (Section View)';
    sectionBtn.className = 'btn';
    sectionBtn.addEventListener('click', () => {
      this.toggleSectionView(sectionBtn);
    });
    advancedSection.appendChild(sectionBtn);

    // Recording button
    const recordBtn = document.createElement('button');
    recordBtn.textContent = '레코딩 (Record)';
    recordBtn.className = 'btn';
    recordBtn.addEventListener('click', () => {
      this.toggleRecording(recordBtn);
    });
    advancedSection.appendChild(recordBtn);

    // Screenshot button
    const screenshotBtn = document.createElement('button');
    screenshotBtn.textContent = '스크린샷 (Screenshot)';
    screenshotBtn.className = 'btn';
    screenshotBtn.addEventListener('click', () => {
      this.takeScreenshot();
    });
    advancedSection.appendChild(screenshotBtn);

    // Auto-rotate button
    const autoRotateBtn = document.createElement('button');
    autoRotateBtn.textContent = '자동 회전 (Auto Rotate)';
    autoRotateBtn.className = 'btn';
    autoRotateBtn.addEventListener('click', () => {
      this.toggleAutoRotate(autoRotateBtn);
    });
    advancedSection.appendChild(autoRotateBtn);

    // Cylinder focus selector
    const focusLabel = document.createElement('div');
    focusLabel.style.cssText = 'font-size: 12px; color: #9aa0a6; margin: 8px 0 4px;';
    focusLabel.textContent = '실린더 포커스 (Cylinder Focus)';
    advancedSection.appendChild(focusLabel);

    const focusSelect = document.createElement('select');
    focusSelect.style.cssText = 'width: 100%; margin-bottom: 8px;';
    for (let cyl = 0; cyl <= 8; cyl++) {
      const option = document.createElement('option');
      option.value = cyl.toString();
      option.textContent = cyl === 0 ? '해제 (None)' : `#${cyl}`;
      focusSelect.appendChild(option);
    }
    focusSelect.addEventListener('change', () => {
      this.setCylinderFocus(parseInt(focusSelect.value));
    });
    advancedSection.appendChild(focusSelect);

    body.appendChild(advancedSection);

    // Camera views section
    const cameraSection = this.createSection('카메라 뷰 (Camera Views)');
    const cameraBtnRow = document.createElement('div');
    cameraBtnRow.style.cssText = 'display: flex; gap: 4px; flex-wrap: wrap;';

    for (const [label, preset] of [
      ['전체 (Full)', 'full'],
      ['전면 (Front)', 'front'],
      ['측면 (Side)', 'side'],
      ['상단 (Top)', 'top'],
      ['크랭크 (Crank)', 'crankshaft'],
    ] as const) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.className = 'btn';
      btn.addEventListener('click', () => {
        this.simulator.setView(preset as ViewPreset);
      });
      cameraBtnRow.appendChild(btn);
    }

    cameraSection.appendChild(cameraBtnRow);
    body.appendChild(cameraSection);

    // Update status function
    const updateStatus = () => {
      document.getElementById('engine-state-value')!.textContent =
        this.controls.isRunning() ? 'running' : 'stopped';
    };

    // Expose updateStatus for external use
    (window as any).updateEngineStatus = updateStatus;
  }

  /**
   * Create a section container.
   */
  private createSection(title: string): HTMLElement {
    const section = document.createElement('div');
    section.className = 'info-section';

    const titleEl = document.createElement('div');
    titleEl.className = 'info-section-title';
    titleEl.textContent = title;
    section.appendChild(titleEl);

    return section;
  }

  /**
   * Add an info row to a section.
   */
  private addRow(section: HTMLElement, label: string, value: string): void {
    const row = document.createElement('div');
    row.className = 'info-row';
    row.innerHTML = `<span class="label">${label}</span><span class="value">${value}</span>`;
    section.appendChild(row);
  }

  /**
   * Add a toggle switch to a section.
   */
  private addToggle(section: HTMLElement, label: string, defaultValue: boolean, callback: (visible: boolean) => void): void {
    const row = document.createElement('div');
    row.className = 'toggle-row';

    const labelEl = document.createElement('label');
    labelEl.textContent = label;
    row.appendChild(labelEl);

    const switchWrap = document.createElement('div');
    switchWrap.className = 'switch';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = defaultValue;

    const sliderToggle = document.createElement('span');
    sliderToggle.className = 'slider-toggle';

    input.addEventListener('change', () => {
      callback(input.checked);
    });

    switchWrap.appendChild(input);
    switchWrap.appendChild(sliderToggle);
    row.appendChild(switchWrap);

    section.appendChild(row);
  }

  /**
   * Toggle exploded view.
   */
  private toggleExplodedView(btn: HTMLElement): void {
    const isExploded = btn.classList.contains('active');

    if (!isExploded) {
      // Explode: move parts outward along their axes
      for (const piston of this.simulator['pistons'].values()) {
        piston.group.position.y += 0.3;
      }
      for (const rod of this.simulator['rods'].values()) {
        rod.group.position.y += 0.2;
      }
      for (const camshaft of this.simulator['camshafts'].values()) {
        camshaft.group.position.y += 0.4;
      }
      for (const valveArray of this.simulator['valves'].values()) {
        for (const valve of valveArray) {
          valve.group.position.y += 0.3;
        }
      }
      btn.classList.add('active');
    } else {
      // Restore: move parts back to assembled positions
      for (const piston of this.simulator['pistons'].values()) {
        piston.group.position.y -= 0.3;
      }
      for (const rod of this.simulator['rods'].values()) {
        rod.group.position.y -= 0.2;
      }
      for (const camshaft of this.simulator['camshafts'].values()) {
        camshaft.group.position.y -= 0.4;
      }
      for (const valveArray of this.simulator['valves'].values()) {
        for (const valve of valveArray) {
          valve.group.position.y -= 0.3;
        }
      }
      btn.classList.remove('active');
    }
  }

  /**
   * Toggle X-ray mode.
   */
  private toggleXRayMode(btn: HTMLElement): void {
    const isActive = btn.classList.contains('active');

    if (!isActive) {
      // Enable X-ray: block becomes semi-transparent, internals opaque
      this.simulator['engineBlock'].setOpacity(0.3, true);
      for (const piston of this.simulator['pistons'].values()) {
        piston.setOpacity(1.0);
      }
      for (const rod of this.simulator['rods'].values()) {
        rod.setOpacity(1.0);
      }
      btn.classList.add('active');
    } else {
      // Disable X-ray: restore normal opacity
      this.simulator['engineBlock'].setOpacity(1.0, false);
      for (const piston of this.simulator['pistons'].values()) {
        piston.setOpacity(1.0);
      }
      for (const rod of this.simulator['rods'].values()) {
        rod.setOpacity(1.0);
      }
      btn.classList.remove('active');
    }
  }

  /**
   * Toggle section view (cutaway).
   */
  private toggleSectionView(btn: HTMLElement): void {
    const isActive = btn.classList.contains('active');

    if (!isActive) {
      // Enable section view: apply clipping plane
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      this.simulator['engineBlock'].setClippingPlane(plane);
      btn.classList.add('active');
    } else {
      // Disable section view
      this.simulator['engineBlock'].setClippingPlane(null);
      btn.classList.remove('active');
    }
  }

  /**
   * Set cylinder focus.
   */
  private setCylinderFocus(cylId: number): void {
    if (cylId === 0) {
      // Clear focus
      for (const piston of this.simulator.pistons.values()) {
        piston.setHighlight(false);
        piston.setOpacity(1.0);
      }
      for (const rod of this.simulator.rods.values()) {
        rod.setHighlight(false);
        rod.setOpacity(1.0);
      }
      return;
    }

    // Highlight the focused cylinder, others semi-transparent
    for (const [id, piston] of this.simulator.pistons.entries()) {
      if (id === cylId) {
        piston.setHighlight(true);
        piston.setOpacity(1.0);
      } else {
        piston.setHighlight(false);
        piston.setOpacity(0.5);
      }
    }

    for (const [id, rod] of this.simulator.rods.entries()) {
      if (id === cylId) {
        rod.setHighlight(true);
        rod.setOpacity(1.0);
      } else {
        rod.setHighlight(false);
        rod.setOpacity(0.5);
      }
    }

    // Move camera to track the cylinder
    this.simulator.setView('cylinder', cylId);
  }

  /**
   * Toggle recording (engine operating state).
   */
  private toggleRecording(btn: HTMLElement): void {
    const isActive = btn.classList.contains('active');

    if (!isActive) {
      btn.classList.add('active');
      btn.textContent = '정지 (Stop Recording)';
      // Start recording — in a real implementation, this would capture
      // engine state data. For now, we simulate by storing snapshots.
      this.isRecording = true;
    } else {
      btn.classList.remove('active');
      btn.textContent = '레코딩 (Record)';
      this.isRecording = false;
    }
  }

  /**
   * Take a high-resolution PNG screenshot.
   */
  private takeScreenshot(): void {
    const canvas = document.querySelector('#viewport canvas') as HTMLCanvasElement;
    if (!canvas) return;

    // Create a temporary canvas for the screenshot
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const ctx = tempCanvas.getContext('2d')!;

    // Draw the current frame
    ctx.drawImage(canvas, 0, 0);

    // Convert to PNG and trigger download
    const link = document.createElement('a');
    link.download = `v8-engine-screenshot-${Date.now()}.png`;
    link.href = tempCanvas.toDataURL('image/png');
    link.click();
  }

  /**
   * Toggle auto-rotate presentation mode.
   */
  private toggleAutoRotate(btn: HTMLElement): void {
    const isActive = btn.classList.contains('active');

    if (!isActive) {
      btn.classList.add('active');
      btn.textContent = '정지 (Stop Auto Rotate)';
      this.autoRotate = true;
    } else {
      btn.classList.remove('active');
      btn.textContent = '자동 회전 (Auto Rotate)';
      this.autoRotate = false;
    }
  }

  /**
   * Get the current recording state.
   */
  public getRecordingState(): boolean {
    return this.isRecording;
  }

  /**
   * Get the current auto-rotate state.
   */
  public getAutoRotateState(): boolean {
    return this.autoRotate;
  }
}