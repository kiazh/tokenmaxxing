/**
 * main.ts
 *
 * SPEC §10: Code structure — feature-based separation design.
 * SPEC §11: Performance — requestAnimationFrame usage, ResizeObserver-based handling.
 * SPEC §12: Additional features — sound, recording, screenshot, 360° auto-rotation.
 *
 * Single Source of Truth: crank rotation angle (crankAngle)
 * Rendering FPS and physics calculation time processing separated (SPEC §11).
 */

import * as THREE from 'three';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineSimulation } from './core/EngineSimulation';
import { EngineControls, ControlElements } from './controls/EngineControls';
import { EngineHUD, HUDElements } from './ui/EngineHUD';
import { EngineBlock } from './components/EngineBlock';
import { Piston } from './components/Piston';
import { ConnectingRod } from './components/ConnectingRod';
import { Crankshaft } from './components/Crankshaft';
import { Camshaft } from './components/Camshaft';
import { ValveAssembly } from './components/ValveAssembly';
import { CombustionEffect } from './effects/CombustionEffect';
import {
  computePistonPinPosition,
  getCylinderAxis,
  ENGINE_GEOMETRY,
  CYLINDER_PIN_MAP,
  CYLINDER_FIRING_CYCLE_ANGLE,
} from './core/EngineKinematics';

/**
 * EngineAssembly — manages the entire engine component group.
 * SPEC §4: Each component is created as an independent Object3D group.
 */
class EngineAssembly {
  readonly group: THREE.Group;

  private engineBlock: EngineBlock;
  private pistons: Piston[] = [];
  private connectingRods: ConnectingRod[] = [];
  private crankshaft: Crankshaft;
  private camshafts: Camshaft[] = [];
  private valveAssemblies: ValveAssembly[] = [];
  private combustionEffect: CombustionEffect;

  /** Smoothly interpolated exploded view factor (0 = assembled, 1 = fully exploded). */
  private explodedFactor = 0;

  /** Time-based smoothing — last update timestamp in ms since navigation start. */
  private lastUpdateMs = performance.now();

  /** Base positions for each component group (set during construction). */
  private baseBlockPos = new THREE.Vector3();
  private baseCrankPos = new THREE.Vector3();
  private baseCamPositions: THREE.Vector3[] = [];
  private baseValvePositions: THREE.Vector3[] = [];

  /** Visual axial x offset per cylinder matching EngineBlock bores. */
  private cylinderXOffsets: number[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'EngineAssembly';

    // Physics coordinate system → Three.js Y-up world mapping.
    // Local +Z (physical vertical) maps to world +Y (up).
    // Local +Y maps to world -Z.
    this.group.rotation.x = -Math.PI / 2;

    // SPEC §4.A: Engine Block
    this.engineBlock = new EngineBlock();
    this.baseBlockPos.copy(this.engineBlock.group.position);
    this.group.add(this.engineBlock.group);

    // Compute visual axial x offsets for each cylinder (bank order).
    // Cylinders 1,3,5,7 (bank 0) and 2,4,6,8 (bank 1) share the same x stations.
    const bankXStations = [-120, -40, 40, 120]; // mm
    for (let cyl = 1; cyl <= 8; cyl++) {
      const bankOrder = (cyl - 1) % 4; // 0-based index within bank
      this.cylinderXOffsets.push(bankXStations[bankOrder]);
    }

    // SPEC §4.B: Pistons (8 — per cylinder)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const piston = new Piston(cyl);
      this.pistons.push(piston);
      this.group.add(piston.group);
    }

    // SPEC §4.C: Connecting Rods (8)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const rod = new ConnectingRod(cyl);
      this.connectingRods.push(rod);
      this.group.add(rod.group);
    }

    // SPEC §4.D: Crankshaft
    this.crankshaft = new Crankshaft();
    this.baseCrankPos.copy(this.crankshaft.group.position);
    this.group.add(this.crankshaft.group);

    // SPEC §4.E: Camshafts (1 per bank — total 2)
    for (let bank = 0; bank < 2; bank++) {
      const cam = new Camshaft(bank);
      this.camshafts.push(cam);
      this.group.add(cam.group);
    }

    // Position camshafts: bank 0 at getCylinderAxis(1) * 235, bank 1 at getCylinderAxis(2) * 235
    for (let bank = 0; bank < 2; bank++) {
      const cylId = bank === 0 ? 1 : 2;
      const axis = getCylinderAxis(cylId);
      const basePos = axis.clone().multiplyScalar(235); // mm along cylinder axis
      this.camshafts[bank].group.position.copy(basePos);
      this.baseCamPositions.push(basePos.clone());
    }

    // SPEC §4.E: Valve Assemblies (per cylinder: intake 1 + exhaust 1 — total 16)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const valve = new ValveAssembly(cyl);
      this.valveAssemblies.push(valve);
      this.group.add(valve.group);

      // Position each ValveAssembly group at (xOffset,0,0) + axis * 235
      const axis = getCylinderAxis(cyl);
      const basePos = new THREE.Vector3(this.cylinderXOffsets[cyl - 1], 0, 0)
        .add(axis.clone().multiplyScalar(235));
      valve.group.position.copy(basePos);
      this.baseValvePositions.push(basePos.clone());
    }

    // SPEC §6: Combustion visual effect
    this.combustionEffect = new CombustionEffect();
    this.group.add(this.combustionEffect.group);
  }

  /**
   * Engine state update — SPEC §5: "Compute all engine component positions based on a single crank rotation angle."
   * @param engineState Engine state (based on crankAngle)
   * @param options Display options
   */
  update(
    engineState: {
      crankAngleDeg: number;
      camAngleDeg: number;
      cylinders: Array<{ id: number; strokePhase: number }>;
    },
    options: {
      exploded: boolean;
      xray: boolean;
      section: boolean;
      focusedCylinder: number;
      modelOptions: Record<string, boolean>;
      blockOpacity: number;
    }
  ): void {
    const crankAngle = engineState.crankAngleDeg;
    const camAngle = engineState.camAngleDeg;

    // Time-based delta computation — independent of rendering FPS
    const nowMs = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastUpdateMs) / 1000));
    this.lastUpdateMs = nowMs;

    // Exploded View — smooth exponential lerp toward target factor (time-based)
    const targetFactor = options.exploded ? 1 : 0;
    const smoothingFactor = 1 - Math.exp(-8 * dt);
    this.explodedFactor += (targetFactor - this.explodedFactor) * smoothingFactor;

    // Engine Block position — moved toward exhaust/down when exploded
    this.engineBlock.group.position
      .copy(this.baseBlockPos)
      .add(new THREE.Vector3(0, 0, -40).multiplyScalar(this.explodedFactor));

    // Crankshaft position — moved down when exploded
    this.crankshaft.group.position
      .copy(this.baseCrankPos)
      .add(new THREE.Vector3(0, 0, -50).multiplyScalar(this.explodedFactor));

    // Camshaft positions — moved outward along axis when exploded
    for (let bank = 0; bank < this.camshafts.length; bank++) {
      const cylId = bank === 0 ? 1 : 2;
      const axis = getCylinderAxis(cylId);
      const offset = axis.clone().multiplyScalar(45 * this.explodedFactor);
      this.camshafts[bank].group.position
        .copy(this.baseCamPositions[bank])
        .add(offset);
    }

    // Component position updates — apply kinematics results (no arbitrary interpolation)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const idx = cyl - 1;
      const state = engineState.cylinders.find(s => s.id === cyl);
      if (!state) continue;

      const axis = getCylinderAxis(cyl);
      const xOff = this.cylinderXOffsets[idx];

      // Compute piston pin position from corrected EngineKinematics
      const kinematicResult = computePistonPinPosition(cyl, crankAngle);
      const pinPosLocal = kinematicResult.pinPos; // on cylinder axis (Y-Z plane)

      // Piston pin world position: (xOffset, 0, 0) + pinPosLocal
      const pinWorld = new THREE.Vector3(xOff, 0, 0).add(pinPosLocal);

      // Apply exploded offset to piston position
      if (this.explodedFactor > 0) {
        pinWorld.add(axis.clone().multiplyScalar(35 * this.explodedFactor));
      }

      // Piston update (SPEC §4.B: reciprocates along cylinder center axis)
      this.pistons[idx].update(pinWorld, axis, {
        visible: options.modelOptions.piston ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });

      // Compute crank pin position (q vector in Y-Z plane)
      const pinPhase = CYLINDER_PIN_MAP[cyl] ?? 0;
      const totalPhase = ((pinPhase + crankAngle) % 360 + 360) % 360;
      const phaseRad = (totalPhase * Math.PI) / 180;
      const r = ENGINE_GEOMETRY.crankRadius; // mm

      const qLocal = new THREE.Vector3(
        0,
        r * Math.sin(phaseRad),
        r * Math.cos(phaseRad)
      );

      // Crank pin world position: (xOffset, 0, 0) + qLocal
      const crankPinWorld = new THREE.Vector3(xOff, 0, 0).add(qLocal);

      // Apply exploded offset to connecting rod endpoints
      if (this.explodedFactor > 0) {
        const rodOffset = axis.clone().multiplyScalar(15 * this.explodedFactor);
        crankPinWorld.add(rodOffset);
        pinWorld.add(rodOffset);
      }

      // Connecting Rod update (SPEC §4.C: connects piston pin and crank pin)
      const rodDir = new THREE.Vector3().subVectors(pinWorld, crankPinWorld).normalize();
      this.connectingRods[idx].update(crankPinWorld, pinWorld, rodDir, {
        visible: options.modelOptions.connectingRod ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });

      // Valve update (SPEC §4.E: linked to 4-stroke cycle)
      const firingAngle = CYLINDER_FIRING_CYCLE_ANGLE[cyl] ?? 0;
      const relPhase = ((crankAngle - firingAngle) % 720 + 720) % 720;

      // Apply exploded offset to valve position
      if (this.explodedFactor > 0) {
        this.valveAssemblies[idx].group.position
          .copy(this.baseValvePositions[idx])
          .add(axis.clone().multiplyScalar(55 * this.explodedFactor));
      }

      this.valveAssemblies[idx].update(state.strokePhase, relPhase, {
        visible: options.modelOptions.valve ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });
    }

    // Crankshaft rotation (SPEC §4.D: rotates around engine length axis center)
    this.crankshaft.update(crankAngle, {
      visible: options.modelOptions.crankshaft ?? true,
      xray: options.xray,
    });

    // Camshaft rotation (SPEC §4.E: exactly half of crank speed)
    for (const cam of this.camshafts) {
      cam.update(camAngle, {
        visible: options.modelOptions.camshaft ?? true,
        xray: options.xray,
      });
    }

    // Engine Block options (SPEC §4.A: transparency/section/X-ray)
    this.engineBlock.updateOptions({
      showHead: options.modelOptions.head ?? true,
      opacity: options.blockOpacity,
      xray: options.xray,
      section: options.section,
      sectionPlaneX: 0,
    });

    // Engine Block visibility
    this.engineBlock.group.visible = options.modelOptions.block ?? true;

    // Combustion effect (SPEC §6)
    this.combustionEffect.update(engineState.cylinders, crankAngle, {
      visible: options.modelOptions.combustion ?? true,
      intensity: 1,
    });
  }

  /** Cleanup */
  dispose(): void {
    this.engineBlock.dispose();
    for (const p of this.pistons) p.dispose();
    for (const r of this.connectingRods) r.dispose();
    this.crankshaft.dispose();
    for (const c of this.camshafts) c.dispose();
    for (const v of this.valveAssemblies) v.dispose();
    this.combustionEffect.dispose();
  }
}

/**
 * main — application entry point.
 * SPEC §13: Development order — Step 1 project setup → Step 7 execution/verification.
 */
async function main(): Promise<void> {
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
  if (!canvas) throw new Error('canvas not found');

  // SceneManager (SPEC §2: Three.js, WebGL GPU acceleration)
  const sceneManager = new SceneManager(canvas);

  // CameraController (SPEC §7: smooth transitions, cylinder tracking)
  const cameraController = new CameraController(sceneManager.camera, sceneManager.controls);

  // EngineSimulation (SPEC §10: Single Source of Truth — crankAngle)
  const simulation = new EngineSimulation();

  // EngineAssembly (SPEC §4: each component as independent Object3D group)
  const engineAssembly = new EngineAssembly();
  sceneManager.scene.add(engineAssembly.group);

  // EngineControls (SPEC §8: UI controls)
  const controls = new EngineControls(simulation, cameraController, {
    btnStart: document.getElementById('btn-start')!,
    btnStop: document.getElementById('btn-stop')!,
    rpmSlider: document.getElementById('rpm-slider') as HTMLInputElement,
    rpmValue: document.getElementById('rpm-value')!,
    slowMotionSelect: document.getElementById('slow-motion-select') as HTMLSelectElement,
    crankSlider: document.getElementById('crank-slider') as HTMLInputElement,
    crankValue: document.getElementById('crank-value')!,
    btnStepFrame: document.getElementById('btn-step-frame')!,
    btnStepDegree: document.getElementById('btn-step-degree')!,
    rotationDir: document.getElementById('rotation-dir')!,
    currentCyl: document.getElementById('current-cyl')!,
    modelOptionsContainer: document.getElementById('model-options')!,
    btnExploded: document.getElementById('btn-exploded')!,
    btnXray: document.getElementById('btn-xray')!,
    btnSection: document.getElementById('btn-section')!,
    cylFocusSelect: document.getElementById('cyl-focus-select') as HTMLSelectElement,
    cameraViewsContainer: document.getElementById('camera-views')!,
    btnSound: document.getElementById('btn-sound')!,
    btnRecord: document.getElementById('btn-record')!,
    btnScreenshot: document.getElementById('btn-screenshot')!,
    btnPresentation: document.getElementById('btn-presentation')!,
    recordStatus: document.getElementById('record-status')!,
  });

  // EngineHUD (SPEC §9: real-time information)
  const hud = new EngineHUD(simulation, {
    engineSpecs: document.getElementById('engine-specs')!,
    firingOrder: document.getElementById('firing-order')!,
    cylinderDiagram: document.getElementById('cylinder-diagram')!,
    liveInfo: document.getElementById('live-info')!,
    fpsDisplay: document.getElementById('fps-display')!,
  });

  // Hide loading overlay (SPEC §13: Step 7 — actual execution)
  const loadingOverlay = document.getElementById('loading-overlay');
  if (loadingOverlay) loadingOverlay.classList.add('hidden');

  // SPEC §12.7: 360° auto-rotation — Presentation mode
  let presentationAngle = 0;

  // SPEC §11: requestAnimationFrame usage — render loop
  function animate(nowMs: number): void {
    requestAnimationFrame(animate);

    // Physics calculation (SPEC §11: rendering FPS and physics time processing separated)
    const engineState = simulation.update(nowMs);

    // CameraController update (SPEC §7: smooth transitions)
    cameraController.update(nowMs);

    // Presentation mode — 360° auto-rotation (SPEC §12.7)
    if (controls.getPresentation()) {
      presentationAngle += 0.5; // 360°/sec — smooth rotation
      sceneManager.camera.position.set(
        Math.cos((presentationAngle * Math.PI) / 180) * 300,
        200,
        Math.sin((presentationAngle * Math.PI) / 180) * 300
      );
    }

    // EngineAssembly update (SPEC §5: apply kinematics calculation results)
    engineAssembly.update(engineState, {
      exploded: controls.getExploded(),
      xray: controls.getXray(),
      section: controls.getSection(),
      focusedCylinder: controls.getFocusedCylinder(),
      modelOptions: controls.getModelOptions(),
      blockOpacity: controls.getXray() ? controls.getBlockOpacity() : 1,
    });

    // Controls/HUD update (SPEC §8/§9)
    controls.update(nowMs);
    hud.update(nowMs);

    // Rendering (SPEC §11: requestAnimationFrame)
    sceneManager.render();
  }

  requestAnimationFrame(animate);
}

main().catch(err => {
  console.error('Engine simulator initialization error:', err);
});