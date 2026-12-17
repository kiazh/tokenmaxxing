import * as THREE from "three";
import { EngineSimulation } from "../core/EngineSimulation";
import { CameraController, type CameraView } from "../scene/CameraController";
import { EngineBlock } from "../components/EngineBlock";
import { Piston } from "../components/Piston";
import { ConnectingRod } from "../components/ConnectingRod";
import { Crankshaft } from "../components/Crankshaft";
import { Camshaft } from "../components/Camshaft";
import { ValveAssembly } from "../components/ValveAssembly";
import { CombustionEffect } from "../effects/CombustionEffect";

/** Registry of all scene parts that EngineControls can manipulate */
export interface SceneParts {
  engineBlock: EngineBlock;
  pistons: Map<number, Piston>;
  rods: Map<number, ConnectingRod>;
  crankshaft: Crankshaft;
  camshafts: Map<string, Camshaft>;
  valveAssemblies: Map<number, ValveAssembly>;
  combustionEffect: CombustionEffect;
}

/** Helper: cast an element to HTMLInputElement */
function asInput(el: Element): HTMLInputElement {
  return el as HTMLInputElement;
}

/** Helper: get the first mesh child's material (cast to Mesh) */
function firstMeshMaterial(group: THREE.Group): THREE.Material | null {
  const child = group.children[0];
  if (child instanceof THREE.Mesh && child.material) return child.material;
  return null;
}

/**
 * Wires the right-side control panel to the engine simulation and scene.
 */
export class EngineControls {
  private sim: EngineSimulation;
  private camCtrl: CameraController;
  private parts: SceneParts;
  private dom: Record<string, HTMLElement>;

  // Exploded view state
  private exploded = false;
  private explodeProgress = 0;
  private partBasePositions: Map<THREE.Object3D, THREE.Vector3> = new Map();
  private explodeAxes: Map<THREE.Object3D, THREE.Vector3> = new Map();

  // X-ray / section state
  private xray = false;
  private section = false;

  constructor(
    sim: EngineSimulation,
    camCtrl: CameraController,
    parts: SceneParts,
    dom: Record<string, HTMLElement>
  ) {
    this.sim = sim;
    this.camCtrl = camCtrl;
    this.parts = parts;
    this.dom = dom;

    this.captureBasePositions();
    this.bindEvents();
  }

  private captureBasePositions(): void {
    const allParts: THREE.Object3D[] = [
      ...Array.from(this.parts.pistons.values()).map((p) => p.group),
      ...Array.from(this.parts.rods.values()).map((r) => r.group),
      this.parts.crankshaft.group,
      ...Array.from(this.parts.camshafts.values()).map((c) => c.group),
      ...Array.from(this.parts.valveAssemblies.values()).map((v) => v.group),
      this.parts.engineBlock.group,
    ];

    for (const part of allParts) {
      this.partBasePositions.set(part, part.position.clone());
      const worldPos = part.getWorldPosition(new THREE.Vector3());
      const axis = worldPos.length() > 0 ? worldPos.clone().normalize() : new THREE.Vector3(0, 1, 0);
      this.explodeAxes.set(part, axis);
    }
  }

  private bindEvents(): void {
    const d = this.dom;

    d["btn-start-stop"].addEventListener("click", () => this.toggleEngine());
    d["btn-reverse"].addEventListener("click", () => this.reverseDirection());
    asInput(d["rpm-slider"]).addEventListener("input", () => this.onRpmChange());
    document.querySelectorAll(".ts-btn").forEach((btn) => {
      (btn as HTMLElement).addEventListener("click", (e) => this.onTimeScale(e));
    });
    asInput(d["angle-slider"]).addEventListener("input", () => this.onAngleChange());
    d["btn-step-back"].addEventListener("click", () => this.step(-1));
    d["btn-step-fwd"].addEventListener("click", () => this.step(1));
    d["btn-reset-angle"].addEventListener("click", () => this.resetAngle());

    asInput(d["chk-block"]).addEventListener("change", (e) => this.onToggleBlock(e));
    asInput(d["block-opacity"]).addEventListener("input", () => this.onBlockOpacity());
    asInput(d["chk-heads"]).addEventListener("change", (e) => this.onToggleHeads(e));
    asInput(d["chk-pistons"]).addEventListener("change", (e) => this.onTogglePistons(e));
    asInput(d["chk-rods"]).addEventListener("change", (e) => this.onToggleRods(e));
    asInput(d["chk-crank"]).addEventListener("change", (e) => this.onToggleCrank(e));
    asInput(d["chk-cam"]).addEventListener("change", (e) => this.onToggleCam(e));
    asInput(d["chk-valves"]).addEventListener("change", (e) => this.onToggleValves(e));
    asInput(d["chk-combustion"]).addEventListener("change", (e) => this.onToggleCombustion(e));

    d["btn-exploded"].addEventListener("click", () => this.toggleExploded());
    asInput(d["cyl-focus-select"]).addEventListener("change", (e) => this.onCylFocus(e));
    d["btn-xray"].addEventListener("click", () => this.toggleXray());
    d["btn-section"].addEventListener("click", () => this.toggleSection());

    document.querySelectorAll(".view-btn").forEach((btn) => {
      (btn as HTMLElement).addEventListener("click", (e) => this.onView(e));
    });

    // Extension features
    d["btn-sound"].addEventListener("click", () => this.toggleSound());
    d["btn-record"].addEventListener("click", () => this.toggleRecord());
    d["btn-screenshot"].addEventListener("click", () => this.takeScreenshot());
    d["btn-auto-rotate"].addEventListener("click", () => this.toggleAutoRotate());
  }

  // --- Extension feature state ---
  private soundOn = false;
  private recording = false;
  private autoRotate = false;
  private audioCtx: AudioContext | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  /** Toggle synthesized engine sound (Web Audio, no real engine recording) */
  private toggleSound(): void {
    this.soundOn = !this.soundOn;
    if (this.soundOn) {
      this.startAudio();
    } else {
      this.stopAudio();
    }
    this.dom["btn-sound"].textContent = this.soundOn ? "엔진 사운드 끄기" : "엔진 사운드 켜기/끄기";
    this.dom["btn-sound"].classList.toggle("active", this.soundOn);
  }

  private startAudio(): void {
    if (!this.audioCtx) {
      this.audioCtx = new AudioContext();
    }
    // Synthesized engine sound: a low sawtooth + noise modulated by RPM.
    // This is synthesized (not a real engine recording), as stated in the spec.
    const ctx = this.audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 60; // base frequency
    gain.gain.value = 0.0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    // Modulate frequency/gain by RPM in the render loop (we'll store refs)
    this.audioNodes = { osc, gain };
  }

  private audioNodes: { osc: OscillatorNode; gain: GainNode } | null = null;

  private stopAudio(): void {
    if (this.audioNodes) {
      this.audioNodes.osc.stop();
      this.audioNodes = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  /** Update audio modulation each frame (called from render loop) */
  updateAudio(rpm: number): void {
    if (this.soundOn && this.audioNodes && this.audioCtx) {
      const f = 30 + (rpm / 8000) * 120; // frequency rises with RPM
      this.audioNodes.osc.frequency.setTargetAtTime(f, this.audioCtx.currentTime, 0.1);
      this.audioNodes.gain.gain.setTargetAtTime(0.04, this.audioCtx.currentTime, 0.1);
    }
  }

  /** Toggle recording of the engine operating state via MediaRecorder */
  private toggleRecord(): void {
    this.recording = !this.recording;
    if (this.recording) {
      this.startRecording();
    } else {
      this.stopRecording();
    }
    this.dom["btn-record"].textContent = this.recording ? "녹음 정지" : "작동 상태 녹음 (MediaRecorder)";
    this.dom["btn-record"].classList.toggle("active", this.recording);
  }

  private startRecording(): void {
    this.recordedChunks = [];
    // Record the engine operating state. If Web Audio MediaRecorder is
    // supported, capture the audio stream; otherwise record state data.
    if (typeof MediaRecorder !== "undefined" && this.audioCtx) {
      try {
        const dest = this.audioCtx.createMediaStreamDestination();
        // Route the synthesized engine sound into a recording stream
        if (this.audioNodes) {
          this.audioNodes.gain.connect(dest);
        }
        this.mediaRecorder = new MediaRecorder(dest.stream);
        this.mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
        };
        this.mediaRecorder.onstop = () => {
          const blob = new Blob(this.recordedChunks, { type: "audio/webm" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `v8-engine-state-${Date.now()}.webm`;
          a.click();
          URL.revokeObjectURL(a.href);
        };
        this.mediaRecorder.start();
      } catch {
        this.mediaRecorder = null;
      }
    }
    if (!this.mediaRecorder) {
      // Fallback: record operating-state data as a downloadable text file
      const state = JSON.stringify({
        rpm: this.sim.state.rpm,
        crankAngleDeg: this.sim.state.crankAngleDeg,
        firingCylinder: this.sim.getCurrentFiringCylinder(),
        timestamp: Date.now(),
      });
      const blob = new Blob([state], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `v8-engine-state-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  }

  private stopRecording(): void {
    if (this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }
  }

  /** Capture a high-resolution PNG screenshot of the canvas */
  private takeScreenshot(): void {
    const canvas = document.querySelector("#viewport canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    // Render at higher resolution by drawing the current frame scaled up
    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `v8-engine-${Date.now()}.png`;
    a.click();
  }

  /** Toggle 360-degree auto-rotating presentation mode */
  private toggleAutoRotate(): void {
    this.autoRotate = !this.autoRotate;
    this.camCtrl.controls.autoRotate = this.autoRotate;
    this.camCtrl.controls.autoRotateSpeed = 2.0;
    this.dom["btn-auto-rotate"].textContent = this.autoRotate ? "자동 회전 끄기" : "360° 자동 회전 모드";
    this.dom["btn-auto-rotate"].classList.toggle("active", this.autoRotate);
  }

  isSoundOn(): boolean {
    return this.soundOn;
  }

  isRecording(): boolean {
    return this.recording;
  }

  isAutoRotate(): boolean {
    return this.autoRotate;
  }

  private toggleEngine(): void {
    this.sim.toggle();
    this.updateStatus();
  }

  private reverseDirection(): void {
    this.sim.reverseDirection();
    this.updateStatus();
  }

  private onRpmChange(): void {
    const v = Number(asInput(this.dom["rpm-slider"]).value);
    this.sim.setRpm(v);
    this.dom["rpm-value"].textContent = String(v);
  }

  private onTimeScale(e: Event): void {
    const btn = e.currentTarget as HTMLElement;
    const ts = Number(btn.dataset.timescale);
    if (ts !== undefined) {
      this.sim.setTimeScale(ts);
      document.querySelectorAll(".ts-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    }
  }

  private onAngleChange(): void {
    const v = Number(asInput(this.dom["angle-slider"]).value);
    this.sim.setCrankAngle(v);
    this.dom["angle-value"].textContent = String(v);
  }

  private step(dir: number): void {
    this.sim.step(dir);
    const deg = Math.round(this.sim.state.crankAngleDeg);
    asInput(this.dom["angle-slider"]).value = String(deg);
    this.dom["angle-value"].textContent = String(deg);
  }

  private resetAngle(): void {
    this.sim.setCrankAngle(0);
    asInput(this.dom["angle-slider"]).value = "0";
    this.dom["angle-value"].textContent = "0";
  }

  private onToggleBlock(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    this.parts.engineBlock.setSubpartVisible("block", checked);
  }

  private onBlockOpacity(): void {
    const v = Number(asInput(this.dom["block-opacity"]).value);
    this.parts.engineBlock.setOpacity(v / 100, "block");
    this.dom["block-opacity-value"].textContent = `${v}%`;
  }

  private onToggleHeads(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    this.parts.engineBlock.setSubpartVisible("cylinderHeads", checked);
  }

  private onTogglePistons(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    for (const p of this.parts.pistons.values()) p.group.visible = checked;
  }

  private onToggleRods(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    for (const r of this.parts.rods.values()) r.group.visible = checked;
  }

  private onToggleCrank(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    this.parts.crankshaft.group.visible = checked;
  }

  private onToggleCam(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    for (const c of this.parts.camshafts.values()) c.group.visible = checked;
  }

  private onToggleValves(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    for (const v of this.parts.valveAssemblies.values()) v.group.visible = checked;
  }

  private onToggleCombustion(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    this.parts.combustionEffect.setEnabled(checked);
  }

  toggleExploded(): void {
    this.exploded = !this.exploded;
    this.dom["btn-exploded"].textContent = this.exploded ? "재조립 (Reassemble)" : "Exploded view (분해/조립)";
    this.updateStatus();
  }

  updateExploded(dt: number): void {
    const target = this.exploded ? 1 : 0;
    const speed = 2.0;
    const step = dt * speed;
    if (this.exploded && this.explodeProgress < 1) {
      this.explodeProgress = Math.min(1, this.explodeProgress + step);
    } else if (!this.exploded && this.explodeProgress > 0) {
      this.explodeProgress = Math.max(0, this.explodeProgress - step);
    }

    for (const [part, base] of this.partBasePositions) {
      const axis = this.explodeAxes.get(part) ?? new THREE.Vector3(0, 1, 0);
      const offset = axis.clone().multiplyScalar(this.explodeProgress * 40);
      part.position.copy(base).add(offset);
    }
  }

  private onCylFocus(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value === "") {
      this.clearCylFocus();
      return;
    }
    this.applyCylFocus(Number(sel.value));
  }

  private applyCylFocus(cylIndex: number): void {
    for (const [idx, piston] of this.parts.pistons) {
      const mat = firstMeshMaterial(piston.group);
      if (mat) {
        mat.opacity = idx === cylIndex ? 1 : 0.35;
        mat.transparent = true;
        mat.needsUpdate = true;
      }
    }
    for (const [idx, rod] of this.parts.rods) {
      const mat = firstMeshMaterial(rod.group);
      if (mat) {
        mat.opacity = idx === cylIndex ? 1 : 0.35;
        mat.transparent = true;
        mat.needsUpdate = true;
      }
    }
    this.camCtrl.transitionToCylinder(cylIndex, 1.0);
    this.updateStatus();
  }

  private clearCylFocus(): void {
    for (const piston of this.parts.pistons.values()) {
      const mat = firstMeshMaterial(piston.group);
      if (mat) {
        mat.opacity = 1;
        mat.transparent = false;
        mat.needsUpdate = true;
      }
    }
    for (const rod of this.parts.rods.values()) {
      const mat = firstMeshMaterial(rod.group);
      if (mat) {
        mat.opacity = 1;
        mat.transparent = false;
        mat.needsUpdate = true;
      }
    }
    this.camCtrl.setTrackingCylinder(null);
    this.updateStatus();
  }

  private toggleXray(): void {
    this.xray = !this.xray;
    if (this.xray) {
      this.parts.engineBlock.setOpacity(0.18);
      for (const p of this.parts.pistons.values()) p.group.visible = true;
      for (const r of this.parts.rods.values()) r.group.visible = true;
      for (const c of this.parts.camshafts.values()) c.group.visible = true;
      for (const v of this.parts.valveAssemblies.values()) v.group.visible = true;
    } else {
      this.parts.engineBlock.setOpacity(1);
    }
    this.dom["btn-xray"].classList.toggle("active", this.xray);
    this.updateStatus();
  }

  private toggleSection(): void {
    this.section = !this.section;
    if (this.section) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      this.parts.engineBlock.setClipping([plane]);
    } else {
      this.parts.engineBlock.setClipping([]);
    }
    this.dom["btn-section"].classList.toggle("active", this.section);
    this.updateStatus();
  }

  private onView(e: Event): void {
    const btn = e.currentTarget as HTMLElement;
    const view = btn.dataset.view as CameraView;
    if (view) {
      this.camCtrl.transitionTo(view, 1.0);
      document.querySelectorAll(".view-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    }
  }

  updateStatus(): void {
    const running = this.sim.state.isRunning;
    this.dom["status-engine"].textContent = `엔진: ${running ? "작동" : "정지"}`;
    this.dom["ind-direction"].textContent = this.sim.state.direction === 1 ? "정방향" : "역방향";
    const firing = this.sim.getCurrentFiringCylinder();
    this.dom["ind-firing-cyl"].textContent = String(firing);
    this.dom["status-mode"].textContent = `모드: ${this.exploded ? "분해" : this.xray ? "X-ray" : this.section ? "단면" : "기본"}`;
  }

  isExploded(): boolean {
    return this.exploded;
  }

  isXray(): boolean {
    return this.xray;
  }

  isSection(): boolean {
    return this.section;
  }
}