/**
 * main.ts
 *
 * Application entry point. Assembles the V8 engine simulator:
 *   - Scene, camera, lighting (SceneManager)
 *   - Engine block, pistons, rods, crankshaft, camshafts, valves (components)
 *   - Combustion effects (effects)
 *   - Camera controller (scene/CameraController)
 *   - Engine controls (controls/EngineControls)
 *   - HUD (ui/EngineHUD)
 *   - Animation loop with physics/rendering separation
 */

import * as THREE from 'three';
import { SceneManager } from './scene/SceneManager';
import { CameraController, ViewPreset } from './scene/CameraController';
import { EngineSimulation } from './core/EngineSimulation';
import { EngineControls } from './controls/EngineControls';
import { EngineBlock } from './components/EngineBlock';
import { Piston } from './components/Piston';
import { ConnectingRod } from './components/ConnectingRod';
import { Crankshaft } from './components/Crankshaft';
import { Camshaft } from './components/Camshaft';
import { ValveAssembly } from './components/ValveAssembly';
import { CombustionEffect } from './effects/CombustionEffect';
import { EngineHUD } from './ui/EngineHUD';
import { ENGINE_SPEC, buildCylinderLayout } from './core/EngineKinematics';

/* ------------------------------------------------------------------ */
/* Material palette                                                    */
/* ------------------------------------------------------------------ */

function createMaterials(): Record<string, THREE.Material> {
  const aluminum = new THREE.MeshStandardMaterial({
    color: 0xb8bcc0,
    metalness: 0.9,
    roughness: 0.3,
    envMapIntensity: 1.0,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8a8a8a,
    metalness: 0.8,
    roughness: 0.4,
  });

  const castIron = new THREE.MeshStandardMaterial({
    color: 0x4a4a4a,
    metalness: 0.6,
    roughness: 0.5,
  });

  const manifold = new THREE.MeshStandardMaterial({
    color: 0x2a2a2a,
    metalness: 0.7,
    roughness: 0.4,
  });

  const pistonBody = new THREE.MeshStandardMaterial({
    color: 0xc0c0c0,
    metalness: 0.8,
    roughness: 0.3,
  });

  const pistonRings = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 0.9,
    roughness: 0.2,
  });

  const pistonPin = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 0.9,
    roughness: 0.2,
  });

  const rodBody = new THREE.MeshStandardMaterial({
    color: 0x909090,
    metalness: 0.7,
    roughness: 0.3,
  });

  const bigEnd = new THREE.MeshStandardMaterial({
    color: 0x707070,
    metalness: 0.8,
    roughness: 0.3,
  });

  const smallEnd = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 0.8,
    roughness: 0.3,
  });

  const bearing = new THREE.MeshStandardMaterial({
    color: 0xb87330, // copper/bronze
    metalness: 0.9,
    roughness: 0.2,
  });

  const crankBody = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 0.8,
    roughness: 0.3,
  });

  const counterweight = new THREE.MeshStandardMaterial({
    color: 0x505050,
    metalness: 0.7,
    roughness: 0.4,
  });

  const flywheel = new THREE.MeshStandardMaterial({
    color: 0x303030,
    metalness: 0.6,
    roughness: 0.5,
  });

  const camShaft = new THREE.MeshStandardMaterial({
    color: 0x707070,
    metalness: 0.8,
    roughness: 0.3,
  });

  const camLobe = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 0.8,
    roughness: 0.2,
  });

  const valveStem = new THREE.MeshStandardMaterial({
    color: 0x909090,
    metalness: 0.8,
    roughness: 0.3,
  });

  const valveHead = new THREE.MeshStandardMaterial({
    color: 0xa0a0a0,
    metalness: 0.7,
    roughness: 0.4,
  });

  const spring = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 0.9,
    roughness: 0.2,
  });

  const lifter = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 0.8,
    roughness: 0.3,
  });

  return {
    aluminum, steel, castIron, manifold,
    pistonBody, pistonRings, pistonPin,
    rodBody, bigEnd, smallEnd, bearing,
    crankBody, counterweight, flywheel,
    camShaft, camLobe,
    valveStem, valveHead, spring, lifter,
  };
}

/* ------------------------------------------------------------------ */
/* Main Application                                                    */
/* ------------------------------------------------------------------ */

class V8EngineSimulator {
  private sceneManager: SceneManager;
  private cameraController: CameraController;
  private simulation: EngineSimulation;
  private controls: EngineControls;
  private hud: EngineHUD;

  // Components
  private engineBlock: EngineBlock;
  private pistons: Map<number, Piston>;
  private rods: Map<number, ConnectingRod>;
  private crankshaft: Crankshaft;
  private camshafts: Map<string, Camshaft>;
  private valves: Map<number, ValveAssembly[]>;
  private combustionEffect: CombustionEffect;

  // Animation loop
  private lastTime = 0;
  private animationId = 0;
  private isDisposed = false;

  constructor(container: HTMLElement) {
    // Scene setup
    this.sceneManager = new SceneManager(container, {
      width: window.innerWidth,
      height: window.innerHeight,
      shadows: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      maxPixelRatio: 2,
    });

    // Camera controller
    this.cameraController = new CameraController(
      this.sceneManager.camera,
      this.sceneManager.controls
    );

    // Engine simulation
    this.simulation = new EngineSimulation();
    this.controls = new EngineControls(this.simulation);

    // Materials
    const materials = createMaterials();

    // Engine block
    this.engineBlock = new EngineBlock({
      aluminum: materials.aluminum as THREE.MeshStandardMaterial,
      steel: materials.steel as THREE.MeshStandardMaterial,
      castIron: materials.castIron as THREE.MeshStandardMaterial,
      manifold: materials.manifold as THREE.MeshStandardMaterial,
    });
    this.sceneManager.scene.add(this.engineBlock.group);

    // Pistons and rods
    this.pistons = new Map();
    this.rods = new Map();
    const layout = buildCylinderLayout();

    for (const cyl of layout) {
      const piston = new Piston({
        pistonBody: materials.pistonBody as THREE.MeshStandardMaterial,
        pistonRings: materials.pistonRings as THREE.MeshStandardMaterial,
        pistonPin: materials.pistonPin as THREE.MeshStandardMaterial,
      });
      this.sceneManager.scene.add(piston.group);
      this.pistons.set(cyl.id, piston);

      const rod = new ConnectingRod({
        rodBody: materials.rodBody as THREE.MeshStandardMaterial,
        bigEnd: materials.bigEnd as THREE.MeshStandardMaterial,
        smallEnd: materials.smallEnd as THREE.MeshStandardMaterial,
        bearing: materials.bearing as THREE.MeshStandardMaterial,
      });
      this.sceneManager.scene.add(rod.group);
      this.rods.set(cyl.id, rod);
    }

    // Crankshaft
    this.crankshaft = new Crankshaft({
      crankBody: materials.crankBody as THREE.MeshStandardMaterial,
      counterweight: materials.counterweight as THREE.MeshStandardMaterial,
      flywheel: materials.flywheel as THREE.MeshStandardMaterial,
    });
    this.sceneManager.scene.add(this.crankshaft.group);

    // Camshafts (one per bank)
    this.camshafts = new Map();
    for (const bank of ['L', 'R'] as const) {
      const camshaft = new Camshaft({
        camShaft: materials.camShaft as THREE.MeshStandardMaterial,
        camLobe: materials.camLobe as THREE.MeshStandardMaterial,
      }, bank);
      this.sceneManager.scene.add(camshaft.group);
      this.camshafts.set(bank, camshaft);
    }

    // Valves (16 total: 1 intake + 1 exhaust per cylinder)
    this.valves = new Map();
    for (const cyl of layout) {
      const valveArray: ValveAssembly[] = [];
      for (const type of ['intake', 'exhaust'] as const) {
        const valve = new ValveAssembly({
          valveStem: materials.valveStem as THREE.MeshStandardMaterial,
          valveHead: materials.valveHead as THREE.MeshStandardMaterial,
          spring: materials.spring as THREE.MeshStandardMaterial,
          lifter: materials.lifter as THREE.MeshStandardMaterial,
        }, type);
        this.sceneManager.scene.add(valve.group);
        valveArray.push(valve);
      }
      this.valves.set(cyl.id, valveArray);
    }

    // Combustion effects
    this.combustionEffect = new CombustionEffect({
      particleMaterial: new THREE.MeshStandardMaterial(),
      glowMaterial: new THREE.MeshBasicMaterial(),
    });
    this.sceneManager.scene.add(this.combustionEffect.group);

    // HUD
    this.hud = new EngineHUD(this.simulation, document.getElementById('hud-root')!);

    // Start animation loop
    this.lastTime = performance.now();
    this.animate();
  }

  /**
   * Animation loop — separates physics from rendering.
   */
  private animate(): void {
    if (this.isDisposed) return;

    const now = performance.now();
    const dt = (now - this.lastTime) / 1000; // seconds
    this.lastTime = now;

    // Physics step (engine rotation)
    const physicsDt = dt * this.controls.getSlowMotionFactor();
    this.simulation.step(physicsDt);

    // Update component positions from kinematics
    this.updateComponents();

    // Camera transition
    this.cameraController.update(dt);

    // Render
    this.sceneManager.render();

    // HUD update
    this.hud.update(dt);

    // Continue animation
    this.animationId = requestAnimationFrame(() => this.animate());
  }

  /**
   * Update all component positions based on kinematic calculations.
   */
  private updateComponents(): void {
    const crankRad = (this.simulation.getCrankAngleDeg() * Math.PI) / 180;
    const layout = buildCylinderLayout();

    // Crankshaft rotation
    this.crankshaft.rotate(crankRad);

    // Camshafts (half speed)
    for (const [bank, camshaft] of this.camshafts) {
      camshaft.rotate(crankRad * ENGINE_SPEC.CAM_RATIO);
    }

    // Pistons and rods
    for (const cyl of layout) {
      const piston = this.pistons.get(cyl.id);
      const rod = this.rods.get(cyl.id);
      if (!piston || !rod) continue;

      // Piston position from slider-crank kinematics
      const result = this.simulation.getPistonPinWorld(cyl.id);
      piston.group.position.copy(result);
      piston.orientAlong(cyl.axis);

      // Rod orientation
      const crankPin = this.simulation.getCrankPinWorld(cyl.id);
      rod.connect(result, crankPin);

      // Valve lift
      const stroke = this.simulation.getCycle().getStroke(cyl.id);
      const valveArray = this.valves.get(cyl.id);
      if (valveArray) {
        for (const valve of valveArray) {
          const lift = valve.computeLift(crankRad, stroke);
          valve.setLift(lift);
        }
      }
    }

    // Combustion effects
    const strokeStates = new Map<number, string>();
    for (const cyl of layout) {
      strokeStates.set(cyl.id, this.simulation.getCycle().getStroke(cyl.id));
    }
    this.combustionEffect.update(strokeStates, 0.016); // ~60fps default dt
  }

  /**
   * Set a view preset.
   */
  public setView(preset: ViewPreset, cylinderId?: number): void {
    this.cameraController.transitionTo(preset, cylinderId);
  }

  /**
   * Dispose of all resources.
   */
  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.animationId);
    this.sceneManager.dispose();
    this.hud.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

function bootstrap(): void {
  const container = document.getElementById('viewport')!;
  const loadingScreen = document.getElementById('loading-screen')!;

  // Create the simulator
  const simulator = new V8EngineSimulator(container);

  // Hide loading screen after a short delay
  setTimeout(() => {
    loadingScreen.classList.add('hidden');
  }, 500);

  // Expose simulator for UI connections
  (window as any).v8Simulator = simulator;

  // Update status bar elements each frame
  const updateStatusBar = () => {
    const snapshot = simulator['simulation'].getSnapshot();
    const rpmEl = document.getElementById('rpm-value');
    const crankEl = document.getElementById('crank-angle-value');
    const firingEl = document.getElementById('firing-cyl-value');
    const stateEl = document.getElementById('engine-state-value');

    if (rpmEl) rpmEl.textContent = Math.round(snapshot.rpm).toString();
    if (crankEl) crankEl.textContent = `${Math.round(snapshot.crankAngleDeg)}°`;
    if (firingEl) firingEl.textContent = snapshot.firingCylinder ? `#${snapshot.firingCylinder}` : '-';
    if (stateEl) stateEl.textContent = snapshot.isRunning ? 'running' : 'stopped';

    requestAnimationFrame(updateStatusBar);
  };
  updateStatusBar();
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}