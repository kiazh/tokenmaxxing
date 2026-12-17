import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EngineSimulation } from "../core/EngineSimulation";
import { EngineModel } from "../core/EngineModel";
import { CameraController } from "./CameraController";

/**
 * SceneManager — owns the renderer, scene, lighting, camera controller, and
 * the engine model. Handles viewport resizing with ResizeObserver and tracks
 * render FPS separately from the engine's physical rotation time.
 */

export interface SceneManagerOptions {
  /** Pixel ratio cap for performance (default 2). */
  maxPixelRatio?: number;
  /** Enable shadows (default true). */
  shadows?: boolean;
}

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly cameraController: CameraController;
  readonly engineModel: EngineModel;

  private sim: EngineSimulation;
  private opts: SceneManagerOptions;
  private resizeObserver: ResizeObserver | null = null;
  private container: HTMLElement | null = null;

  // PMREM environment map reference for disposal.
  private envTexture: THREE.Texture | null = null;

  // FPS tracking (render time, decoupled from physics).
  private fpsFrames = 0;
  private fpsLastTime = 0;
  fps = 0;

  constructor(sim: EngineSimulation, opts: SceneManagerOptions = {}) {
    this.sim = sim;
    this.opts = opts;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x151b22);
    this.scene.fog = new THREE.Fog(0x151b22, 6, 16);

    // Renderer — WebGL with GPU acceleration, high-res support.
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.opts.maxPixelRatio ?? 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.opts.shadows !== false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Enable local clipping so Section View clipping planes cut geometry.
    this.renderer.localClippingEnabled = true;

    // Neutral studio environment map via RoomEnvironment + PMREMGenerator.
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = 0.95;
      this.envTexture = envRT.texture;
      pmrem.dispose();
    } catch {
      // Fallback: no environment map, rely on direct lights only.
    }

    // Camera controller (OrbitControls + preset views).
    this.cameraController = new CameraController(this.renderer, {
      kin: sim.kinematics,
    });

    // Engine model.
    this.engineModel = new EngineModel(this.sim);
    this.scene.add(this.engineModel.group);

    this.setupLights();
  }

  /** Attach to a container element and start resize observation. */
  mount(container: HTMLElement): void {
    container.appendChild(this.renderer.domElement);
    this.container = container;

    // ResizeObserver for viewport resizing (spec §11).
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.floor(entry.contentRect.width);
          const h = Math.floor(entry.contentRect.height);
          if (w > 0 && h > 0) {
            this.renderer.setSize(w, h);
            this.cameraController.resize(w, h);
          }
        }
      });
      this.resizeObserver.observe(container);
    }

    // Fallback: window resize.
    window.addEventListener("resize", () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.cameraController.resize(window.innerWidth, window.innerHeight);
    });
  }

  private setupLights(): void {
    // Ambient lighting — low to preserve contrast and deepen shadows.
    const ambient = new THREE.AmbientLight(0xffffff, 0.22);
    ambient.name = "AmbientLight";
    this.scene.add(ambient);

    // Hemisphere light for studio-like soft illumination — reduced for deeper shadows.
    const hemi = new THREE.HemisphereLight(0xdfe9ff, 0x1a2030, 0.4);
    hemi.name = "HemisphereLight";
    this.scene.add(hemi);

    // Key directional light with shadows — strong specular/highlight on aluminum.
    const key = new THREE.DirectionalLight(0xfff4e6, 3.4);
    key.position.set(1.5, 2.0, 1.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 6;
    key.shadow.camera.left = -2;
    key.shadow.camera.right = 2;
    key.shadow.camera.top = 2;
    key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0004;
    key.name = "KeyLight";
    this.scene.add(key);

    // Fill light from the opposite side — lower to preserve contrast.
    const fill = new THREE.DirectionalLight(0x8fb8ff, 0.55);
    fill.position.set(-1.2, 0.6, -0.8);
    fill.name = "FillLight";
    this.scene.add(fill);

    // Cool rim/back light from behind for edge definition.
    const rim = new THREE.DirectionalLight(0xc0d8ff, 1.55);
    rim.position.set(-0.5, 1.0, -1.5);
    rim.name = "RimLight";
    this.scene.add(rim);

    // Warm accent light from lower-right to add visual interest without breaking contrast.
    const warmAccent = new THREE.DirectionalLight(0xffc896, 0.35);
    warmAccent.position.set(1.0, -0.4, -0.6);
    warmAccent.name = "WarmAccentLight";
    this.scene.add(warmAccent);

    // Enable shadows on all meshes in the engine model.
    this.engineModel.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).castShadow = true;
        (o as THREE.Mesh).receiveShadow = true;
      }
    });
  }

  /**
   * Update the full pipeline for one frame.
   * @param dtSeconds wall-clock delta since last frame
   */
  update(dtSeconds: number): void {
    // 1) Advance the engine simulation (physics time, fixed-step).
    this.sim.update(dtSeconds);

    // 2) Update all engine components from the resulting state.
    this.engineModel.update(dtSeconds);

    // 3) Update the camera (transitions + controls).
    this.cameraController.update(dtSeconds);

    // 4) Render.
    this.renderer.render(this.scene, this.cameraController.camera);

    // 5) Track FPS (render time only).
    this.trackFps();
  }

  private trackFps(): void {
    const now = performance.now();
    if (this.fpsLastTime === 0) {
      this.fpsLastTime = now;
      return;
    }
    this.fpsFrames++;
    const elapsed = now - this.fpsLastTime;
    if (elapsed >= 1000) {
      this.fps = Math.round(this.fpsFrames * 1000 / elapsed);
      this.fpsFrames = 0;
      this.fpsLastTime = now;
    }
  }

  /** Dispose all resources. */
  dispose(): void {
    this.resizeObserver?.disconnect();
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.engineModel.dispose();
    this.cameraController.dispose();
    this.renderer.dispose();
  }
}
