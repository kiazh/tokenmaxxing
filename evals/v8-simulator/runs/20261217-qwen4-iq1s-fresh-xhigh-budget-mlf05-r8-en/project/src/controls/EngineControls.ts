import { EngineSimulation, TimeScaleOption } from '../core/EngineSimulation';
import { SceneManager } from '../scene/SceneManager';
import { CameraController } from '../scene/CameraController';
import { STROKE_COLORS, STROKE_KOREAN } from '../core/FourStrokeCycle';

/**
 * EngineControls — UI control wiring.
 *
 * Spec §8.B — "Basic Controls":
 *   - 엔진 start / stop
 *   - RPM slider: 0-8,000 RPM
 *   - Slow motion: 0.1x / 0.25x / 0.5x / 1x
 *   - Direct crankshaft angle control: 0-720°
 *   - Frame-by-frame or 1-degree Step
 *   - 엔진 rotation direction indicator
 *   - 현재 firing cylinder indicator
 *   - 현재 crank rotation angle display
 *
 * Spec §8.C — "Model Display Options":
 *   - Show / hide engine block
 *   - Engine block opacity control
 *   - Show / hide cylinder heads
 *   - Show / hide pistons
 *   - Show / hide connecting rods
 *   - Show / hide crankshaft
 *   - Show / hide camshafts
 *   - Show / hide valves
 *   - Show / hide combustion visual effects
 *
 * Spec §8.D — "Advanced Features":
 *   - Exploded View (smooth separation, restore to exact assembled positions)
 *   - Cylinder Focus (highlight + semi-transparent)
 *   - X-ray Mode (block semi-transparent, internals opaque)
 *   - Section View (real geometric clipping)
 */
export class EngineControls {
  private simulation: EngineSimulation;
  private sceneManager: SceneManager;
  private cameraController: CameraController;

  /** UI element references */
  private elements: Record<string, HTMLElement | HTMLInputElement | HTMLSelectElement> = {};

  /** 버튼 요소 조회 (textContent/classList 용) */
  private btn(key: string): HTMLElement | undefined {
    return this.elements[key];
  }

  /** 입력 요소(슬라이더/체크박스) 조회 — .value/.checked 접근 가능 */
  private input(key: string): HTMLInputElement | undefined {
    return this.elements[key] as HTMLInputElement | undefined;
  }

  /** 셀 요소(드롭다운) 조회 — .value 접근 가능 */
  private select(key: string): HTMLSelectElement | undefined {
    return this.elements[key] as HTMLSelectElement | undefined;
  }

  /** 현재 상태 (UI sync) */
  private currentState = {
    running: false,
    rpm: 0,
    timeScale: 1 as TimeScaleOption,
    crankAngleDeg: 0,
    firingCylinder: 1,
    strokeStates: {} as Record<number, string>,
    exploded: false,
    cylinderFocus: null as number | null,
    xray: false,
    section: false,
    autoRotate: false,
    cameraPreset: 'full' as string | null,
  };

  constructor(
    simulation: EngineSimulation,
    sceneManager: SceneManager,
    cameraController: CameraController,
  ) {
    this.simulation = simulation;
    this.sceneManager = sceneManager;
    this.cameraController = cameraController;
  }

  /**
   * UI element 바인딩 — event listener binding.
   */
  bindElements(elements: Record<string, HTMLElement | HTMLInputElement | HTMLSelectElement>): void {
    this.elements = elements;
    this.setupControls();
  }

  /** control setup — event listener binding */
  private setupControls(): void {
    // ---------- 엔진 start/stop ----------
    const startBtn = this.btn('startBtn');
    const stopBtn = this.btn('stopBtn');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        this.simulation.start(this.simulation.rpm || 1000);
        this.updateUI();
      });
    }
    if (stopBtn) {
      stopBtn.addEventListener('click', () => {
        this.simulation.stop();
        this.updateUI();
      });
    }

    // ---------- RPM slider ----------
    const rpmSlider = this.input('rpmSlider');
    const rpmValue = this.btn('rpmValue');
    if (rpmSlider) {
      rpmSlider.addEventListener('input', () => {
        const rpm = parseInt(rpmSlider.value);
        this.simulation.setRpm(rpm);
        if (rpmValue) rpmValue.textContent = `${rpm} RPM`;
        this.updateUI();
      });
    }

    // ---------- 배속 (slow motion) ----------
    const slowMotionBtns = this.elements['slowMotionBtns'];
    if (slowMotionBtns) {
      for (const btn of slowMotionBtns.querySelectorAll('button')) {
        btn.addEventListener('click', () => {
          const ts = parseFloat(btn.dataset['ts'] || '1') as TimeScaleOption;
          this.simulation.setTimeScale(ts);
          for (const b of slowMotionBtns.querySelectorAll('button')) {
            b.classList.remove('active');
          }
          btn.classList.add('active');
          this.updateUI();
        });
      }
    }

    // ---------- 크랭크 각도 직접 control ----------
    const crankAngleSlider = this.input('crankAngleSlider');
    const crankAngleValue = this.btn('crankAngleValue');
    if (crankAngleSlider) {
      crankAngleSlider.addEventListener('input', () => {
        const deg = parseInt(crankAngleSlider.value);
        this.simulation.setCrankAngleDeg(deg);
        if (crankAngleValue) crankAngleValue.textContent = `${deg}°`;
        this.updateUI();
      });
    }

    // ---------- 1도 Step / 프레임 Step ----------
    const stepBtn = this.btn('stepBtn');
    const frameStepBtn = this.btn('frameStepBtn');
    if (stepBtn) {
      stepBtn.addEventListener('click', () => {
        this.simulation.stepDeg();
        this.updateUI();
      });
    }
    if (frameStepBtn) {
      frameStepBtn.addEventListener('click', () => {
        this.simulation.stepFrame();
        this.updateUI();
      });
    }

    // ---------- Model Display Options ----------
    const blockToggle = this.input('blockToggle');
    const headsToggle = this.input('headsToggle');
    const pistonsToggle = this.input('pistonsToggle');
    const rodsToggle = this.input('rodsToggle');
    const crankshaftToggle = this.input('crankshaftToggle');
    const camshaftsToggle = this.input('camshaftsToggle');
    const valvesToggle = this.input('valvesToggle');
    const combustionToggle = this.input('combustionToggle');

    if (blockToggle) {
      blockToggle.addEventListener('change', () => {
        this.sceneManager.engineBlock.setPartVisibility('bank_0', blockToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('bank_1', blockToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('head_0', blockToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('head_1', blockToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('crankcase', blockToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('oilpan', blockToggle.checked);
        this.updateUI();
      });
    }
    if (headsToggle) {
      headsToggle.addEventListener('change', () => {
        this.sceneManager.engineBlock.setPartVisibility('head_0', headsToggle.checked);
        this.sceneManager.engineBlock.setPartVisibility('head_1', headsToggle.checked);
        this.updateUI();
      });
    }
    if (pistonsToggle) {
      pistonsToggle.addEventListener('change', () => {
        for (const piston of this.sceneManager.pistons) {
          piston.setVisible(pistonsToggle.checked);
        }
        this.updateUI();
      });
    }
    if (rodsToggle) {
      rodsToggle.addEventListener('change', () => {
        for (const rod of this.sceneManager.rods) {
          rod.setVisible(rodsToggle.checked);
        }
        this.updateUI();
      });
    }
    if (crankshaftToggle) {
      crankshaftToggle.addEventListener('change', () => {
        this.sceneManager.crankshaft.setVisible(crankshaftToggle.checked);
        this.updateUI();
      });
    }
    if (camshaftsToggle) {
      camshaftsToggle.addEventListener('change', () => {
        for (const camshaft of this.sceneManager.camshafts) {
          camshaft.setVisible(camshaftsToggle.checked);
        }
        this.updateUI();
      });
    }
    if (valvesToggle) {
      valvesToggle.addEventListener('change', () => {
        this.sceneManager.valveAssembly.setVisible(valvesToggle.checked);
        this.updateUI();
      });
    }
    if (combustionToggle) {
      combustionToggle.addEventListener('change', () => {
        this.sceneManager.combustionEffect.setVisible(combustionToggle.checked);
        this.updateUI();
      });
    }

    // ---------- 엔진 블록 opacity control ----------
    const blockOpacitySlider = this.input('blockOpacitySlider');
    if (blockOpacitySlider) {
      blockOpacitySlider.addEventListener('input', () => {
        const opacity = parseInt(blockOpacitySlider.value) / 100;
        this.sceneManager.engineBlock.setOpacity(opacity);
        this.updateUI();
      });
    }

    // ---------- Exploded View ----------
    const explodedBtn = this.btn('explodedBtn');
    if (explodedBtn) {
      explodedBtn.addEventListener('click', () => {
        this.currentState.exploded = !this.currentState.exploded;
        this.sceneManager.setExplodedView(this.currentState.exploded);
        explodedBtn.classList.toggle('active', this.currentState.exploded);
        this.updateUI();
      });
    }

    // ---------- Cylinder Focus ----------
    const cylinderFocusSelect = this.select('cylinderFocusSelect');
    if (cylinderFocusSelect) {
      cylinderFocusSelect.addEventListener('change', () => {
        const value = cylinderFocusSelect.value;
        if (value === 'none') {
          this.currentState.cylinderFocus = null;
          this.sceneManager.setCylinderFocus(null);
        } else {
          const cylNum = parseInt(value);
          this.currentState.cylinderFocus = cylNum;
          this.sceneManager.setCylinderFocus(cylNum);
        }
        this.updateUI();
      });
    }

    // ---------- X-ray Mode ----------
    const xrayBtn = this.btn('xrayBtn');
    if (xrayBtn) {
      xrayBtn.addEventListener('click', () => {
        this.currentState.xray = !this.currentState.xray;
        this.sceneManager.setXrayMode(this.currentState.xray);
        xrayBtn.classList.toggle('active', this.currentState.xray);
        this.updateUI();
      });
    }

    // ---------- Section View ----------
    const sectionBtn = this.btn('sectionBtn');
    if (sectionBtn) {
      sectionBtn.addEventListener('click', () => {
        this.currentState.section = !this.currentState.section;
        this.sceneManager.setSectionView(this.currentState.section);
        sectionBtn.classList.toggle('active', this.currentState.section);
        this.updateUI();
      });
    }

    // ---------- 360-degree auto-rotate (presentation mode) ----------
    const autoRotateBtn = this.btn('autoRotateBtn');
    if (autoRotateBtn) {
      autoRotateBtn.addEventListener('click', () => {
        this.currentState.autoRotate = !this.currentState.autoRotate;
        this.cameraController.setAutoRotate(this.currentState.autoRotate);
        autoRotateBtn.classList.toggle('active', this.currentState.autoRotate);
        this.updateUI();
      });
    }

    // ---------- Camera presets ----------
    const cameraPresetSelect = this.select('cameraPresetSelect');
    if (cameraPresetSelect) {
      cameraPresetSelect.addEventListener('change', () => {
        this.cameraController.setPreset(cameraPresetSelect.value);
        this.currentState.cameraPreset = cameraPresetSelect.value;
        this.updateUI();
      });
    }
  }

  /**
   * updateUI — HUD/control panel sync (매 frame 호출).
   */
  updateUI(): void {
    const rpmValue = this.elements['rpmValue'];
    if (rpmValue) rpmValue.textContent = `${Math.round(this.simulation.rpm)} RPM`;

    const crankAngleValue = this.elements['crankAngleValue'];
    if (crankAngleValue) {
      crankAngleValue.textContent = `${Math.round(this.simulation.crankAngleDeg)}°`;
    }

    const firingCylinderValue = this.elements['firingCylinderValue'];
    if (firingCylinderValue) {
      firingCylinderValue.textContent = `#${this.simulation.firingCylinder}`;
    }

    const strokeGrid = this.elements['strokeGrid'];
    if (strokeGrid) {
      for (let cyl = 1; cyl <= 8; cyl++) {
        const cell = strokeGrid.querySelector(`[data-cyl="${cyl}"]`) as HTMLElement | null;
        if (cell) {
          const strokeState = this.simulation.strokeStates[cyl];
          cell.textContent = STROKE_KOREAN[strokeState] || strokeState;
          cell.style.background = STROKE_COLORS[strokeState] || '#808080';
          if (this.currentState.cylinderFocus === cyl) {
            cell.classList.add('focused');
          } else {
            cell.classList.remove('focused');
          }
        }
      }
    }

    const pistonPositionValue = this.elements['pistonPositionValue'];
    const pistonVelocityValue = this.elements['pistonVelocityValue'];
    if (pistonPositionValue && pistonVelocityValue) {
      const cyl = this.simulation.firingCylinder;
      const position = this.simulation.pistonAxialPosition(cyl);
      const velocity = this.simulation.pistonVelocity(cyl);
      pistonPositionValue.textContent = `${(position * 1000).toFixed(1)} mm`;
      pistonVelocityValue.textContent = `${(velocity * 1000).toFixed(2)} mm/s`;
    }

    const fpsValue = this.elements['fpsValue'];
    if (fpsValue) {
      fpsValue.textContent = `${Math.round(this.sceneManager.fps)} FPS`;
    }

    const rotationDirectionValue = this.elements['rotationDirectionValue'];
    if (rotationDirectionValue) {
      rotationDirectionValue.textContent = this.simulation.running ? '정방향 (시계방향)' : '정지';
    }

    const startBtn = this.btn('startBtn');
    const stopBtn = this.btn('stopBtn');
    if (startBtn && stopBtn) {
      startBtn.classList.toggle('active', this.simulation.running);
      stopBtn.classList.toggle('active', !this.simulation.running);
    }
  }

  /**
   * 현재 상태 getter.
   */
  get state() {
    return this.currentState;
  }
}