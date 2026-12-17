/**
 * SceneManager.ts
 * ------------------------------------------------------------------
 * Builds and manages the 3D scene: renderer, camera, lights, and all
 * engine components. Runs the animation loop with requestAnimationFrame,
 * handles viewport resizing with ResizeObserver, and keeps rendering FPS
 * separate from the engine's physical rotation time.
 *
 * Engine part positions are NOT interpolated arbitrarily — they are
 * applied directly from the kinematic calculations (the single crank
 * angle). Only camera transitions and the exploded-view offset use eased
 * interpolation, which is a separate concern from the engine kinematics.
 */

import * as THREE from 'three';
import { EngineSimulation, EngineKinematicState } from '../core/EngineSimulation';
import { CameraController } from './CameraController';
import { createEngineBlock, EngineBlockParts } from '../components/EngineBlock';
import { createPiston, PistonParts } from '../components/Piston';
import { createConnectingRod, ConnectingRodParts } from '../components/ConnectingRod';
import { createCrankshaft, CrankshaftParts } from '../components/Crankshaft';
import { createCamshaft, CamshaftParts } from '../components/Camshaft';
import { createValveAssembly, ValveAssemblyParts } from '../components/ValveAssembly';
import { createCombustionEffect, CombustionEffectParts } from '../effects/CombustionEffect';

export interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  simulation: EngineSimulation;
}

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cameraController: CameraController;

  private simulation: EngineSimulation;
  private canvas: HTMLCanvasElement;

  // Engine components.
  private engineRoot = new THREE.Group();
  private block!: EngineBlockParts;
  private pistons: PistonParts[] = [];
  private rods: ConnectingRodParts[] = [];
  private crankshaft!: CrankshaftParts;
  private camshafts: CamshaftParts[] = [];
  private valves!: ValveAssemblyParts;
  private combustion!: CombustionEffectParts;

  // Display state.
  private exploded = false;
  private explodedProgress = 0; // 0..1
  private xray = false;
  private section = false;
  private focusedCylinder: number | null = null;
  private combustionVisible = true;

  // Timing.
  private lastTime = 0;
  private _fps = 0;
  private frameCount = 0;
  private fpsTimer = 0;

  private resizeObserver: ResizeObserver | null = null;
  private running = false;

  /** Optional per-frame callback (set by main.ts to update HUD/controls). */
  onFrame: ((fps: number) => void) | null = null;

  constructor(options: SceneManagerOptions) {
    this.canvas = options.canvas;
    this.simulation = options.simulation;

    // ---- Renderer ----
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      // Needed so toDataURL() works for high-resolution PNG screenshots.
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Guard against a zero-size canvas at construction (layout may not have
    // happened yet); fall back to window dimensions.
    const initW = this.canvas.clientWidth || window.innerWidth;
    const initH = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // ---- Scene ----
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101018);
    this.scene.fog = new THREE.Fog(0x101018, 2, 6);

    // ---- Camera ----
    this.camera = new THREE.PerspectiveCamera(
      50,
      initW / initH,
      0.01,
      10,
    );
    this.cameraController = new CameraController({
      camera: this.camera,
      domElement: this.canvas,
    });

    // ---- Lights ----
    this.setupLights();

    // ---- Engine components ----
    this.buildEngine();
    this.scene.add(this.engineRoot);

    // ---- Ground (subtle) ----
    this.setupGround();

    // ---- Resize handling ----
    this.setupResize();
  }

  private setupLights(): void {
    const ambient = new THREE.AmbientLight(0x404050, 0.6);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(1.5, 2.0, 1.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 5;
    key.shadow.camera.left = -1;
    key.shadow.camera.right = 1;
    key.shadow.camera.top = 1;
    key.shadow.camera.bottom = -1;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x8090ff, 0.5);
    fill.position.set(-1.5, 1.0, -1.0);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffa060, 0.4);
    rim.position.set(0, 1.5, -2.0);
    this.scene.add(rim);

    const hemi = new THREE.HemisphereLight(0xb0c0ff, 0x202030, 0.4);
    this.scene.add(hemi);
  }

  private setupGround(): void {
    const groundGeo = new THREE.PlaneGeometry(3, 3);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x181820,
      metalness: 0.2,
      roughness: 0.9,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private buildEngine(): void {
    const geo = this.simulation.geometry;

    this.block = createEngineBlock(geo);
    this.engineRoot.add(this.block.group);

    for (let i = 0; i < 8; i++) {
      const piston = createPiston(geo);
      this.pistons.push(piston);
      this.engineRoot.add(piston.group);
    }

    for (let i = 0; i < 8; i++) {
      const rod = createConnectingRod(geo);
      this.rods.push(rod);
      this.engineRoot.add(rod.group);
    }

    this.crankshaft = createCrankshaft(geo);
    this.engineRoot.add(this.crankshaft.group);

    for (const bank of ['R', 'L'] as const) {
      const cam = createCamshaft(geo, bank);
      this.camshafts.push(cam);
      this.engineRoot.add(cam.group);
    }

    this.valves = createValveAssembly(geo);
    this.engineRoot.add(this.valves.group);

    this.combustion = createCombustionEffect();
    this.engineRoot.add(this.combustion.group);

    this.engineRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  private setupResize(): void {
    const handleResize = () => {
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (w > 0 && h > 0) {
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(handleResize);
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', handleResize);
    }
  }

  /** Start the animation loop. */
  start(): void {
    this.running = true;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      requestAnimationFrame(loop);

      const dt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const cappedDt = Math.min(dt, 0.05);

      // Update the engine's physical rotation state (separate from FPS).
      this.simulation.update(cappedDt);

      // Get the kinematic state and apply it to the components.
      const state = this.simulation.getKinematicState();
      this.applyKinematics(state, cappedDt);

      // Update camera.
      this.cameraController.update(cappedDt);

      // Render.
      this.renderer.render(this.scene, this.camera);

      // FPS tracking (separate from physics time).
      this.frameCount++;
      this.fpsTimer += cappedDt;
      if (this.fpsTimer >= 1) {
        this._fps = Math.round(this.frameCount / this.fpsTimer);
        this.frameCount = 0;
        this.fpsTimer = 0;
      }

      // Per-frame callback for HUD/controls updates.
      if (this.onFrame) this.onFrame(this.fps);
    };
    requestAnimationFrame(loop);
  }

  /** Apply the kinematic state to all engine components. */
  private applyKinematics(state: EngineKinematicState, dtSeconds: number): void {
    const theta = state.theta;

    this.crankshaft.setRotation(theta);

    for (const cam of this.camshafts) {
      cam.setRotation(theta / 2);
    }

    for (let i = 0; i < 8; i++) {
      const cyl = this.simulation.cylinders[i];
      const pistonKin = state.pistons[i];
      const cycleState = state.cycleStates[i];

      // Piston: orient into the bank and position at the pin.
      const pistonGroup = this.pistons[i].group;
      const u = cyl.axis;
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        u,
      );
      pistonGroup.quaternion.copy(q);
      pistonGroup.position.set(pistonKin.x, pistonKin.y, pistonKin.z);

      // Connecting rod: connect crank pin to piston pin.
      const rod = this.rods[i];
      const phase = cyl.crankPin * (Math.PI / 2);
      const a = theta + phase;
      const R = this.simulation.geometry.crankRadius;
      const qx = R * Math.cos(a);
      const qy = R * Math.sin(a);
      const axialOffset = cyl.bank === 'R' ? 1 : -1;
      const bigEndPos = new THREE.Vector3(qx, qy, axialOffset * 0.0225);
      const smallEndPos = new THREE.Vector3(pistonKin.x, pistonKin.y, pistonKin.z);
      rod.setEnds(bigEndPos, smallEndPos);

      // Valves: update this cylinder's lifts.
      this.valves.updateCylinder(
        cyl.id,
        cycleState.intakeLift,
        cycleState.exhaustLift,
      );

      // Combustion effect.
      if (this.combustionVisible) {
        this.combustion.updateCylinder(
          cyl.id,
          cycleState.stroke,
          cycleState.cycleAngle,
        );
      }
    }

    // Exploded view offset (eased, separate from kinematics).
    this.updateExploded(dtSeconds);

    // Cylinder focus highlighting.
    this.applyCylinderFocus();
  }

  /** Update the exploded-view progress and apply offsets. */
  private updateExploded(dtSeconds: number): void {
    const target = this.exploded ? 1 : 0;
    const speed = 2.0; // per second
    const delta = (target - this.explodedProgress) * Math.min(1, dtSeconds * speed);
    this.explodedProgress += delta;

    if (Math.abs(this.explodedProgress - target) < 0.001) {
      this.explodedProgress = target;
    }

    const e = this.explodedProgress;
    // Smoothstep easing for smooth separation/restoration.
    const eased = e * e * (3 - 2 * e);

    // Move component groups apart along their own axes.
    this.block.group.position.y = eased * 0.18;
    this.crankshaft.group.position.y = -eased * 0.12;
    for (const cam of this.camshafts) {
      cam.group.position.y = eased * 0.22;
    }
    this.valves.group.position.y = eased * 0.14;

    // Pistons/rods: add an extra offset along the cylinder axis so they
    // separate from their cylinders. The offset is a fixed vector times the
    // progress (no cumulative drift).
    for (let i = 0; i < 8; i++) {
      const cyl = this.simulation.cylinders[i];
      const offset = eased * 0.12;
      this.pistons[i].group.position.x += cyl.axis.x * offset;
      this.pistons[i].group.position.y += cyl.axis.y * offset;
    }
  }

  /** Apply cylinder focus highlighting. */
  private applyCylinderFocus(): void {
    if (this.focusedCylinder === null) {
      for (const piston of this.pistons) {
        for (const mat of getMaterials(piston.group)) {
          if ('opacity' in mat) {
            (mat as THREE.MeshStandardMaterial).opacity = 1;
            (mat as THREE.MeshStandardMaterial).transparent = false;
          }
        }
      }
      return;
    }

    const focusedId = this.focusedCylinder;
    for (let i = 0; i < 8; i++) {
      const cyl = this.simulation.cylinders[i];
      const isFocused = cyl.id === focusedId;

      for (const piston of this.pistons) {
        for (const mat of getMaterials(piston.group)) {
          const m = mat as THREE.MeshStandardMaterial;
          if ('opacity' in m) {
            if (isFocused) {
              m.emissive.set(0x303050);
              m.opacity = 1;
              m.transparent = false;
            } else {
              m.emissive.set(0x000000);
              m.opacity = 0.3;
              m.transparent = true;
            }
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // Public display-option setters (called by EngineControls)
  // ------------------------------------------------------------------

  setExploded(exploded: boolean): void {
    this.exploded = exploded;
  }

  setXray(xray: boolean): void {
    this.xray = xray;
    this.block.setOpacity(xray ? 0.25 : 1);
  }

  setSection(section: boolean): void {
    this.section = section;
    if (section) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
      this.block.setClippingPlane(plane);
    } else {
      this.block.setClippingPlane(null);
    }
  }

  setFocusedCylinder(cylId: number | null): void {
    this.focusedCylinder = cylId;
    if (cylId !== null) {
      this.cameraController.setCylinderTarget(cylId);
    }
  }

  setCombustionVisible(visible: boolean): void {
    this.combustionVisible = visible;
    this.combustion.setVisible(visible);
  }

  setBlockOpacity(opacity: number): void {
    this.block.setOpacity(opacity);
  }

  /** Show/hide a part group by name (called by EngineControls). */
  setPartVisible(part: string, visible: boolean): void {
    switch (part) {
      case 'block':
        this.block.group.visible = visible;
        break;
      case 'heads':
        // Cylinder heads are part of the block group; we'll hide them by
        // toggling a sub-group if available, otherwise just hide the block.
        this.block.group.visible = visible;
        break;
      case 'pistons':
        for (const p of this.pistons) p.group.visible = visible;
        break;
      case 'rods':
        for (const r of this.rods) r.group.visible = visible;
        break;
      case 'crankshaft':
        this.crankshaft.group.visible = visible;
        break;
      case 'camshafts':
        for (const c of this.camshafts) c.group.visible = visible;
        break;
      case 'valves':
        this.valves.group.visible = visible;
        break;
    }
  }

  get fps(): number {
    return this._fps;
  }

  dispose(): void {
    this.running = false;
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}

/** Collect all materials from a group. */
function getMaterials(group: THREE.Group): THREE.Material[] {
  const mats: THREE.Material[] = [];
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material) {
      mats.push(obj.material as THREE.Material);
    }
  });
  return mats;
}