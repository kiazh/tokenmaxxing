import * as THREE from "three";
import { EngineSimulation } from "../core/EngineSimulation";
import { SceneManager } from "../scene/SceneManager";
import { EngineModel } from "../core/EngineModel";
import { CameraView } from "../scene/CameraController";
import { EngineHUD } from "../ui/EngineHUD";

/**
 * EngineControls — wires the control panel to the engine simulation, scene,
 * and HUD. Handles all basic controls, model display options, advanced
 * features (exploded view, cylinder focus, X-ray, section), camera views, and
 * extension features (sound, recording, educational mode, disassembly,
 * screenshots, auto-rotate).
 */

export interface EngineControlsDeps {
  sim: EngineSimulation;
  sceneManager: SceneManager;
  hud: EngineHUD;
}

export class EngineControls {
  private deps: EngineControlsDeps;

  // UI state flags.
  private exploded = false;
  private xray = false;
  private sectionMode: "off" | "longitudinal" | "transverse" = "off";
  private focusCylinder: number | null = null;
  private soundOn = false;
  private recording = false;
  private eduCylinder: number | null = null;
  private autoRotate = false;

  // Audio / recording state.
  private audioCtx: AudioContext | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  // Synthesized engine-sound nodes (created lazily on first enable).
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private masterGain: GainNode | null = null;

  // Crank slider interaction flag (avoid fighting with animation).
  private crankSliderDragging = false;

  // Section clipping plane.
  private sectionPlane: THREE.Plane | null = null;

  // Toast auto-hide timer (cleared on each new toast to prevent collision).
  private toastTimer: number | null = null;

  constructor(deps: EngineControlsDeps) {
    this.deps = deps;
    this.buildDisplayOptions();
    this.buildCameraViews();
    this.buildFocusAndEduOptions();
    this.wireBasicControls();
    this.wireAdvancedControls();
    this.wireExtensionControls();
    this.syncInitialUI();
    this.wirePauseControl();
    this.wireFxSliders();
    this.wirePartInspector();
  }

  // ---- Basic controls ----------------------------------------------------

  private wireBasicControls(): void {
    const { sim } = this.deps;

    // Start / stop.
    const btnStartStop = document.getElementById("btn-start-stop") as HTMLButtonElement;
    btnStartStop.addEventListener("click", () => {
      const running = sim.toggleRunning();
      if (running && sim.rpm <= 0) {
        sim.setRpm(1200);
        this.syncRpmUI(1200);
      }
      btnStartStop.textContent = running ? "정지" : "시작";
      btnStartStop.classList.toggle("stop", running);
      // Reset pause UI when toggling running state.
      sim.setPaused(false);
      const bp = document.getElementById("btn-pause") as HTMLButtonElement | null;
      if (bp) {
        bp.textContent = "일시정지";
        bp.classList.remove("on");
      }
      this.showToast(running ? "엔진 시작" : "엔진 정지");
    });

    // Reset.
    const btnReset = document.getElementById("btn-reset") as HTMLButtonElement;
    btnReset.addEventListener("click", () => {
      sim.reset();
      this.syncRpmUI(1200);
      this.syncSlowMotionUI(0.1);
      btnStartStop.textContent = "정지";
      btnStartStop.classList.add("stop");
      // Reset pause UI (sim.reset() already clears paused).
      const bp = document.getElementById("btn-pause") as HTMLButtonElement | null;
      if (bp) {
        bp.textContent = "일시정지";
        bp.classList.remove("on");
      }
      this.updateCrankSlider();
      this.showToast("초기화");
    });

    // RPM slider.
    const rpmSlider = document.getElementById("rpm-slider") as HTMLInputElement;
    const rpmValue = document.getElementById("rpm-value") as HTMLElement;
    rpmSlider.addEventListener("input", () => {
      sim.setRpm(parseFloat(rpmSlider.value));
      rpmValue.textContent = rpmSlider.value;
    });

    // Slow motion.
    const slowMotion = document.getElementById("slow-motion") as HTMLSelectElement;
    slowMotion.addEventListener("change", () => {
      sim.setTimeScale(parseFloat(slowMotion.value));
    });

    // Crank angle slider (direct control).
    const crankSlider = document.getElementById("crank-slider") as HTMLInputElement;
    const crankValue = document.getElementById("crank-value") as HTMLElement;

    crankSlider.addEventListener("pointerdown", () => {
      this.crankSliderDragging = true;
    });
    crankSlider.addEventListener("pointerup", () => {
      this.crankSliderDragging = false;
    });
    crankSlider.addEventListener("input", () => {
      // Pause the engine so the angle stays where the user set it.
      if (sim.running) {
        sim.stop();
        const btn = document.getElementById("btn-start-stop") as HTMLButtonElement;
        btn.textContent = "시작";
        btn.classList.remove("stop");
      }
      sim.setCrankAngleDeg(parseFloat(crankSlider.value));
      crankValue.textContent = `${crankSlider.value}°`;
    });

    // Step buttons.
    const stepBack = document.getElementById("btn-step-back") as HTMLButtonElement;
    const stepFwd = document.getElementById("btn-step-fwd") as HTMLButtonElement;
    stepBack.addEventListener("click", () => this.stepByDegrees(-1));
    stepFwd.addEventListener("click", () => this.stepByDegrees(1));
  }

  private stepByDegrees(deg: number): void {
    const { sim } = this.deps;
    if (sim.running) {
      sim.stop();
      const btn = document.getElementById("btn-start-stop") as HTMLButtonElement;
      btn.textContent = "시작";
      btn.classList.remove("stop");
    }
    sim.stepByDegrees(deg);
    this.updateCrankSlider();
  }

  private updateCrankSlider(): void {
    const { sim } = this.deps;
    if (this.crankSliderDragging) return;
    const crankSlider = document.getElementById("crank-slider") as HTMLInputElement;
    const crankValue = document.getElementById("crank-value") as HTMLElement;
    const deg = Math.round((sim.crankAngleRad * 180 / Math.PI) % 720);
    if (crankSlider) crankSlider.value = String(deg);
    if (crankValue) crankValue.textContent = `${deg}°`;
  }

  /** Called each frame from main to keep the crank slider in sync. */
  syncCrankSlider(): void {
    this.updateCrankSlider();
  }

  // ---- Display options ----------------------------------------------------

  private buildCameraViews(): void {
    const container = document.getElementById("camera-views") as HTMLElement;
    const views: [CameraView, string][] = [
      ["full", "전체 엔진 뷰"],
      ["front", "정면 (Front)"],
      ["side", "측면 (Side)"],
      ["top", "상단 (Top)"],
      ["crankshaft", "크랭크축 클로즈업"],
      ["cylinder", "실린더 추적"],
    ];
    for (const [view, label] of views) {
      const btn = document.createElement("button");
      btn.className = "btn camera-view-btn";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        this.deps.sceneManager.cameraController.setView(view);
        // Mark active.
        container.querySelectorAll(".camera-view-btn").forEach((b) =>
          b.classList.remove("active"),
        );
        btn.classList.add("active");
      });
      container.appendChild(btn);
    }
  }

  private buildDisplayOptions(): void {
    const container = document.getElementById("display-options") as HTMLElement;
    const options: [string, string][] = [
      ["block", "엔진 블록"],
      ["heads", "실린더 헤드"],
      ["pistons", "피스톤"],
      ["rods", "커넥팅 로드"],
      ["crankshaft", "크랭크축"],
      ["camshafts", "캠축"],
      ["valves", "밸브"],
      ["combustion", "연소 이펙트"],
      ["timing", "타이밍 체인"],
      ["intake", "흡기 매니폴드"],
      ["exhaust", "배기 헤더"],
      ["pulleys", "풀리 (Pulley)"],
      ["stand", "테스트 스탠드"],
    ];
    for (const [key, label] of options) {
      const row = document.createElement("div");
      row.className = "display-option";
      row.innerHTML = `<label for="opt-${key}">${label}</label><input type="checkbox" id="opt-${key}" checked />`;
      container.appendChild(row);
      const cb = row.querySelector("input") as HTMLInputElement;
      cb.addEventListener("change", () => this.applyDisplayOption(key, cb.checked));
    }

    // Block opacity control.
    const opacityRow = document.createElement("div");
    opacityRow.className = "opacity-row";
    opacityRow.innerHTML = `
      <label class="ctrl-label">블록 불투명도</label>
      <input type="range" id="block-opacity" min="0" max="100" step="1" value="20" />
      <output id="block-opacity-value" class="value-badge">20%</output>
    `;
    container.appendChild(opacityRow);

    const opacitySlider = opacityRow.querySelector("#block-opacity") as HTMLInputElement;
    const opacityValue = opacityRow.querySelector("#block-opacity-value") as HTMLElement;
    opacitySlider.addEventListener("input", () => {
      this.deps.sceneManager.engineModel.block.setOpacity(parseFloat(opacitySlider.value) / 100);
      opacityValue.textContent = `${opacitySlider.value}%`;
    });

    // Initialize block opacity to 20% (default cutaway visibility).
    opacitySlider.value = "20";
    opacityValue.textContent = "20%";
    this.deps.sceneManager.engineModel.block.setOpacity(0.20);
  }

  private applyDisplayOption(key: string, visible: boolean): void {
    const model = this.deps.sceneManager.engineModel;
    switch (key) {
      case "block":
        model.block.group.visible = visible;
        break;
      case "heads":
        model.block.setSubPartVisible("CylinderHead_0", visible);
        model.block.setSubPartVisible("CylinderHead_1", visible);
        break;
      case "pistons":
        for (const p of model.pistons.values()) p.group.visible = visible;
        break;
      case "rods":
        for (const r of model.rods.values()) r.group.visible = visible;
        break;
      case "crankshaft":
        model.crankshaft.group.visible = visible;
        break;
      case "camshafts":
        for (const c of model.camshafts.values()) c.group.visible = visible;
        break;
      case "valves":
        for (const v of model.valves.values()) v.group.visible = visible;
        break;
      case "combustion":
        model.combustion.setVisible(visible);
        break;
      case "timing":
      case "intake":
      case "exhaust":
      case "pulleys":
      case "stand":
        model.studio.setVisible(key, visible);
        break;
    }
  }

  // ---- Advanced features --------------------------------------------------

  private wireAdvancedControls(): void {
    const { sim, sceneManager } = this.deps;
    const model = sceneManager.engineModel;

    // Exploded view.
    const btnExplode = document.getElementById("btn-explode") as HTMLButtonElement;
    btnExplode.addEventListener("click", () => {
      this.exploded = !this.exploded;
      model.setExploded(this.exploded);
      btnExplode.classList.toggle("on", this.exploded);
      btnExplode.textContent = this.exploded ? "재조립 (Reassemble)" : "분해 (Exploded View)";
      this.showToast(this.exploded ? "분해 모드" : "원상복귀");
    });

    // X-ray mode.
    const btnXray = document.getElementById("btn-xray") as HTMLButtonElement;
    btnXray.addEventListener("click", () => {
      this.xray = !this.xray;
      model.block.setOpacity(this.xray ? 0.25 : 0.20);
      const opacitySlider = document.getElementById("block-opacity") as HTMLInputElement;
      if (opacitySlider) {
        opacitySlider.value = this.xray ? "25" : "20";
        const ov = document.getElementById("block-opacity-value");
        if (ov) ov.textContent = `${this.xray ? 25 : 20}%`;
      }
      btnXray.classList.toggle("on", this.xray);
      this.showToast(this.xray ? "X-ray 모드" : "X-ray 해제 — 기본 컷아웃");
    });

    // Section mode — button and select.
    const sectionSelect = document.getElementById("section-mode") as HTMLSelectElement;
    sectionSelect.addEventListener("change", () => {
      this.sectionMode = (sectionSelect.value as "off" | "longitudinal" | "transverse");
      this.applySection();
    });

    const btnSection = document.getElementById("btn-section") as HTMLButtonElement;
    if (btnSection) {
      btnSection.addEventListener("click", () => {
        if (this.sectionMode === "off") {
          this.sectionMode = "longitudinal";
        } else {
          this.sectionMode = "off";
        }
        if (sectionSelect) sectionSelect.value = this.sectionMode;
        this.applySection();
        btnSection.classList.toggle("on", this.sectionMode !== "off");
      });
    }

    // Cylinder focus.
    const focusSelect = document.getElementById("focus-cyl") as HTMLSelectElement;
    focusSelect.addEventListener("change", () => {
      this.focusCylinder = focusSelect.value === "none" ? null : parseInt(focusSelect.value);
      this.applyFocus();
    });
  }

  private applySection(): void {
    const model = this.deps.sceneManager.engineModel;
    const renderer = this.deps.sceneManager.renderer;

    if (this.sectionMode === "off") {
      model.block.setClippingPlane(null);
      renderer.localClippingEnabled = true;
      this.showToast("단면 보기 해제");
      return;
    }

    // Ensure local clipping is enabled.
    renderer.localClippingEnabled = true;

    // Build a clipping plane for the chosen orientation.
    let plane: THREE.Plane;
    if (this.sectionMode === "longitudinal") {
      // Cut along the Z plane (through the crank axis), keeping one side.
      plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    } else {
      // Cut along the X plane (through the banks), keeping one side.
      plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    }

    this.sectionPlane = plane;
    model.block.setClippingPlane(plane);
    this.applyClippingToAllParts(plane);
    this.showToast("단면 보기 적용");
  }

  /** Apply the clipping plane to all parts so the cut is visibly obvious. */
  private applyClippingToAllParts(plane: THREE.Plane | null): void {
    const model = this.deps.sceneManager.engineModel;

    // Apply to pistons.
    for (const p of model.pistons.values()) {
      p.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material as THREE.Material & {
            clippingPlanes?: THREE.Plane[];
          };
          if (mat.clippingPlanes !== undefined) {
            mat.clippingPlanes = plane ? [plane] : [];
            mat.needsUpdate = true;
          }
        }
      });
    }

    // Apply to rods.
    for (const r of model.rods.values()) {
      r.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material as THREE.Material & {
            clippingPlanes?: THREE.Plane[];
          };
          if (mat.clippingPlanes !== undefined) {
            mat.clippingPlanes = plane ? [plane] : [];
            mat.needsUpdate = true;
          }
        }
      });
    }

    // Apply to crankshaft.
    model.crankshaft.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mat = (o as THREE.Mesh).material as THREE.Material & {
          clippingPlanes?: THREE.Plane[];
        };
        if (mat.clippingPlanes !== undefined) {
          mat.clippingPlanes = plane ? [plane] : [];
          mat.needsUpdate = true;
        }
      }
    });

    // Apply to camshafts.
    for (const c of model.camshafts.values()) {
      c.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material as THREE.Material & {
            clippingPlanes?: THREE.Plane[];
          };
          if (mat.clippingPlanes !== undefined) {
            mat.clippingPlanes = plane ? [plane] : [];
            mat.needsUpdate = true;
          }
        }
      });
    }

    // Apply to valves.
    for (const v of model.valves.values()) {
      v.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material as THREE.Material & {
            clippingPlanes?: THREE.Plane[];
          };
          if (mat.clippingPlanes !== undefined) {
            mat.clippingPlanes = plane ? [plane] : [];
            mat.needsUpdate = true;
          }
        }
      });
    }
  }

  private applyFocus(): void {
    const model = this.deps.sceneManager.engineModel;
    const focused = this.focusCylinder;
    // Highlight the focused cylinder; others semi-transparent. When nothing
    // is focused, all parts return to normal (opaque) visibility.
    for (const [id, piston] of model.pistons) {
      const op = focused === null ? 1.0 : (id === focused ? 1.0 : 0.45);
      this.setPartOpacity(piston.group, op);
    }
    for (const [id, rod] of model.rods) {
      const op = focused === null ? 1.0 : (id === focused ? 1.0 : 0.45);
      this.setPartOpacity(rod.group, op);
    }
    // Camera tracks the focused cylinder if set.
    if (focused !== null) {
      this.deps.sceneManager.cameraController.trackCylinder(focused);
    }
  }

  private setPartOpacity(group: THREE.Object3D, opacity: number): void {
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mat = (o as THREE.Mesh).material as THREE.Material & {
          transparent?: boolean;
          opacity?: number;
        };
        mat.transparent = opacity < 1;
        mat.opacity = opacity;
        mat.needsUpdate = true;
      }
    });
  }

  private buildFocusAndEduOptions(): void {
    // Populate cylinder focus and educational-mode selects with 1..8.
    const focusSelect = document.getElementById("focus-cyl") as HTMLSelectElement;
    const eduSelect = document.getElementById("edu-cyl") as HTMLSelectElement;
    for (let i = 1; i <= 8; i++) {
      const optF = document.createElement("option");
      optF.value = String(i);
      optF.textContent = `#${i}`;
      focusSelect.appendChild(optF);

      const optE = document.createElement("option");
      optE.value = String(i);
      optE.textContent = `#${i}`;
      eduSelect.appendChild(optE);
    }
  }

  // ---- Extension controls -------------------------------------------------

  private wireExtensionControls(): void {
    const { sim } = this.deps;

    // Sound (synthesized).
    const btnSound = document.getElementById("btn-sound") as HTMLButtonElement;
    btnSound.addEventListener("click", () => {
      this.soundOn = !this.soundOn;
      btnSound.classList.toggle("on", this.soundOn);
      btnSound.textContent = this.soundOn ? "사운드 끄기" : "사운드 켜기";
      if (this.soundOn) this.ensureAudio();
      else if (this.audioCtx) this.audioCtx.suspend();
      this.showToast(this.soundOn ? "사운드 켜짐 (합성)" : "사운드 꺼짐");
    });

    // Recording.
    const btnRecord = document.getElementById("btn-record") as HTMLButtonElement;
    btnRecord.addEventListener("click", () => {
      this.recording = !this.recording;
      btnRecord.classList.toggle("on", this.recording);
      btnRecord.textContent = this.recording ? "정지" : "녹음 시작";
      if (this.recording) this.startRecording();
      else this.stopRecording();
    });

    // Educational mode (single cylinder).
    const eduSelect = document.getElementById("edu-cyl") as HTMLSelectElement;
    eduSelect.addEventListener("change", () => {
      this.eduCylinder = eduSelect.value === "none" ? null : parseInt(eduSelect.value);
      this.showToast(this.eduCylinder ? `교육 모드:#${this.eduCylinder}` : "교육 모드 해제");
    });

    // Disassemble / reassemble (step-by-step animation).
    const btnDisassemble = document.getElementById("btn-disassemble") as HTMLButtonElement;
    const btnReassemble = document.getElementById("btn-reassemble") as HTMLButtonElement;
    btnDisassemble.addEventListener("click", () => {
      this.deps.sceneManager.engineModel.startDisassembly();
      btnDisassemble.disabled = true;
      this.showToast("분해 애니메이션 시작");
    });
    btnReassemble.addEventListener("click", () => {
      this.deps.sceneManager.engineModel.startReassembly();
      btnReassemble.disabled = true;
      this.showToast("재조립 애니메이션 시작");
    });

    // Screenshot.
    const btnScreenshot = document.getElementById("btn-screenshot") as HTMLButtonElement;
    btnScreenshot.addEventListener("click", () => {
      this.takeScreenshot();
    });

    // Auto-rotate (360° presentation).
    const btnAutoRotate = document.getElementById("btn-autorotate") as HTMLButtonElement;
    btnAutoRotate.addEventListener("click", () => {
      this.autoRotate = !this.autoRotate;
      btnAutoRotate.classList.toggle("on", this.autoRotate);
      this.showToast(this.autoRotate ? "자동 회전 켜짐" : "자동 회전 꺼짐");
    });
  }

  /** Called each frame from main to handle auto-rotate and sync. */
  update(dtSeconds: number): void {
    if (this.autoRotate) {
      // Rotate the camera around the engine automatically.
      const cam = this.deps.sceneManager.cameraController.camera;
      const target = this.deps.sceneManager.cameraController.controls.target;
      // Orbit by rotating the position around the target's Y axis.
      const offset = new THREE.Vector3().subVectors(cam.position, target);
      const angle = 0.6 * dtSeconds; // ~34°/s
      const rotated = offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      cam.position.copy(target).add(rotated);
    }
    this.syncCrankSlider();
    this.updateSound();
  }

  private ensureAudio(): void {
    if (!this.audioCtx) {
      this.audioCtx = new AudioContext();
    }
    if (this.audioCtx.state === "suspended") this.audioCtx.resume();
  }

  /** Lazily build the synthesized engine-sound node graph. */
  private ensureAudioNodes(): void {
    if (!this.audioCtx || this.osc) return;
    this.osc = this.audioCtx.createOscillator();
    this.osc.type = "sawtooth";
    this.gain = this.audioCtx.createGain();
    this.masterGain = this.audioCtx.createGain();
    this.osc.connect(this.gain);
    this.gain.connect(this.masterGain);
    this.masterGain.connect(this.audioCtx.destination);
    this.osc.start();
  }

  /**
   * Update the synthesized engine sound each frame. The tone is synchronized
   * with crankshaft rotation: its frequency tracks the V8 firing rate
   * (RPM/60 × 4 power strokes per revolution), and its volume scales with RPM.
   * This is a SYNTHESIZED sound, not a real engine recording.
   */
  private updateSound(): void {
    if (!this.soundOn || !this.audioCtx) return;
    this.ensureAudioNodes();
    const { sim } = this.deps;

    if (!sim.running || sim.rpm <= 0) {
      // Engine off / idle: decay to silence.
      this.gain!.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.15);
      return;
    }

    // Firing rate of a 90° V8 four-stroke: RPM/60 × 4.
    const firingRateHz = (sim.rpm / 60) * 4;
    this.osc!.frequency.setTargetAtTime(firingRateHz, this.audioCtx.currentTime, 0.05);

    // Volume scales with RPM (louser at higher RPM), capped to avoid clipping.
    const vol = Math.min(0.28, (sim.rpm / 8000) * 0.24 + 0.06);
    this.gain!.gain.setTargetAtTime(vol, this.audioCtx.currentTime, 0.05);
  }

  private startRecording(): void {
    this.ensureAudio();
    const canvas = this.deps.sceneManager.renderer.domElement as HTMLCanvasElement;
    let stream: MediaStream;
    try {
      // Record the visual engine state from the canvas (video/webm).
      stream = canvas.captureStream(30);
    } catch {
      this.showToast("녹음 미지원 (captureStream 없음)");
      this.recording = false;
      return;
    }
    this.recordedChunks = [];
    try {
      this.mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    } catch {
      this.mediaRecorder = new MediaRecorder(stream);
    }
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordedChunks.push(e.data);
    };
    this.mediaRecorder.start();
  }

  private stopRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
    }
    this.mediaRecorder = null;
  }

  private takeScreenshot(): void {
    const renderer = this.deps.sceneManager.renderer;
    // Render at higher resolution for a high-res PNG.
    const scale = 2;
    const width = renderer.domElement.width * scale;
    const height = renderer.domElement.height * scale;
    renderer.setSize(width, height, false);
    renderer.render(this.deps.sceneManager.scene, this.deps.sceneManager.cameraController.camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    renderer.setSize(window.innerWidth, window.innerHeight);

    // Trigger download.
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `v8-engine-${Date.now()}.png`;
    a.click();
    this.showToast("고해상도 스크린샷 저장");
  }

  private showToast(message: string): void {
    const toast = document.getElementById("toast") as HTMLElement;
    if (!toast) return;
    // Clear any previous auto-hide timer so it doesn't hide a newer toast.
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    toast.textContent = message;
    toast.classList.remove("hidden");
    // Auto-hide after 2s.
    this.toastTimer = window.setTimeout(() => {
      toast.classList.add("hidden");
      this.toastTimer = null;
    }, 2000);
  }

  // ---- Pause / Hold control ------------------------------------------------

  private wirePauseControl(): void {
    const { sim } = this.deps;
    const btnPause = document.getElementById("btn-pause") as HTMLButtonElement | null;
    if (!btnPause) return;
    btnPause.addEventListener("click", () => {
      const paused = sim.togglePaused();
      btnPause.textContent = paused ? "재개" : "일시정지";
      btnPause.classList.toggle("on", paused);
      this.showToast(paused ? "일시정지" : "재개");
    });
  }

  // ---- Display FX sliders --------------------------------------------------

  private wireFxSliders(): void {
    const sm = this.deps.sceneManager;

    // Helper: bind a range input to a callback, update output text, invoke once at init.
    const bindSlider = (
      inputId: string,
      outputId: string,
      defaultVal: number,
      callback: (v: number) => void,
    ): void => {
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      const output = document.getElementById(outputId) as HTMLElement | null;
      if (!input || !output) return;

      const apply = (): void => {
        const v = parseFloat(input.value);
        callback(v / 100);
        output.textContent = `${v}%`;
      };

      // Set default value if not already set.
      if (input.value === "" || input.value === "0") {
        input.value = String(defaultVal);
      }

      apply(); // Invoke once at initialization to apply the default look.

      input.addEventListener("input", apply);
    };

    // Exposure slider (default 100).
    bindSlider("fx-exposure", "fx-exposure-value", 100, (v) => {
      sm.setExposure(v);
    });

    // Bloom slider (default 55).
    bindSlider("fx-bloom", "fx-bloom-value", 55, (v) => {
      sm.setBloom(v);
      const glow = document.getElementById("studio-glow") as HTMLElement | null;
      if (glow) {
        glow.style.setProperty("opacity", String(0.03 + 0.26 * v));
      }
    });

    // Background slider (default 20).
    bindSlider("fx-background", "fx-background-value", 20, (v) => {
      sm.setBackground(v);
    });

    // Environment slider (default 100).
    bindSlider("fx-environment", "fx-environment-value", 100, (v) => {
      sm.setEnvironment(v);
    });

    // Initialize studio-glow opacity even if bloom slider is absent.
    const glow = document.getElementById("studio-glow") as HTMLElement | null;
    if (glow && !glow.style.opacity) {
      glow.style.setProperty("opacity", String(0.03 + 0.26 * 0.55)); // default bloom 55%
    }
  }

  // ---- Part inspector ------------------------------------------------------

  private wirePartInspector(): void {
    const sm = this.deps.sceneManager;
    const dom = sm.renderer.domElement;
    let downX = 0, downY = 0, downT = 0;

    dom.addEventListener("pointerdown", (e) => {
      downX = e.clientX;
      downY = e.clientY;
      downT = performance.now();
    });

    dom.addEventListener("pointerup", (e) => {
      const dx = e.clientX - downX, dy = e.clientY - downY;
      if (Math.hypot(dx, dy) > 6 || performance.now() - downT > 650) return;

      const card = document.getElementById("part-card");
      const nameEl = document.getElementById("part-name");
      const descEl = document.getElementById("part-desc");
      if (!card || !nameEl || !descEl) return;

      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
      );

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, sm.cameraController.camera);
      const hits = raycaster.intersectObjects(sm.engineModel.group.children, true);

      let label = "";
      for (const hit of hits) {
        let o: THREE.Object3D | null = hit.object;
        while (o) {
          if (o.name && o.name.length > 1 && !/^(Mesh|Object|Group|Scene)/.test(o.name)) {
            label = o.name;
            break;
          }
          o = o.parent;
        }
        if (label) break;
      }

      if (!label && hits.length > 0) label = "V8 Engine Component";

      if (label) {
        const pretty = label.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
        const display = /[가-힣]/.test(pretty) ? pretty : pretty.replace(/\b\w/g, (c) => c.toUpperCase());
        nameEl.textContent = display;
        descEl.textContent = `${display} — procedurally generated V8 engine part rendered in real time with Three.js. Click empty space to close.`;
        card.classList.add("visible");
      } else {
        card.classList.remove("visible");
        nameEl.textContent = "";
        descEl.textContent = "";
      }
    });
  }

  // ---- Initial UI sync ----------------------------------------------------

  /**
   * Synchronize the UI with the simulation's auto-running defaults at startup.
   * Reflects: start/stop button state, RPM slider/value, slow-motion select,
   * crank slider, and display-option checkboxes.
   */
  private syncInitialUI(): void {
    const { sim } = this.deps;

    // Start/stop button reflects simulation running state.
    const btnStartStop = document.getElementById("btn-start-stop") as HTMLButtonElement;
    if (btnStartStop) {
      btnStartStop.textContent = sim.running ? "정지" : "시작";
      btnStartStop.classList.toggle("stop", sim.running);
    }

    // RPM slider and value.
    const rpmSlider = document.getElementById("rpm-slider") as HTMLInputElement;
    const rpmValue = document.getElementById("rpm-value") as HTMLElement;
    if (sim.rpm === 1200) {
      if (rpmSlider) rpmSlider.value = "1200";
      if (rpmValue) rpmValue.textContent = "1200";
    }

    // Slow-motion select.
    const slowMotion = document.getElementById("slow-motion") as HTMLSelectElement;
    if (slowMotion) {
      slowMotion.value = "0.1";
    }

    // Crank slider and value.
    this.updateCrankSlider();

    // Display-option checkboxes: ensure all are checked.
    const container = document.getElementById("display-options") as HTMLElement;
    if (container) {
      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      checkboxes.forEach((cb) => {
        (cb as HTMLInputElement).checked = true;
      });
    }
  }

  /** Sync RPM slider and value display. */
  private syncRpmUI(rpm: number): void {
    const rpmSlider = document.getElementById("rpm-slider") as HTMLInputElement;
    const rpmValue = document.getElementById("rpm-value") as HTMLElement;
    if (rpmSlider) rpmSlider.value = String(rpm);
    if (rpmValue) rpmValue.textContent = String(rpm);
  }

  /** Sync slow-motion select display. */
  private syncSlowMotionUI(value: number): void {
    const slowMotion = document.getElementById("slow-motion") as HTMLSelectElement;
    if (slowMotion) slowMotion.value = String(value);
  }
}
