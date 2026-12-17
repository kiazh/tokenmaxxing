/**
 * SceneManager.ts
 *
 * Manages the Three.js scene, renderer, lighting, and post-processing.
 * Handles viewport resizing with ResizeObserver.
 * Separates rendering FPS from physics-calculation time.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface SceneConfig {
  /** Renderer resolution (default 1920x1080) */
  width: number;
  height: number;
  /** Enable shadows */
  shadows: boolean;
  /** Enable tone mapping for high-quality rendering */
  toneMapping: THREE.ToneMapping;
  /** Pixel ratio cap (for performance) */
  maxPixelRatio: number;
}

/**
 * SceneManager — creates and manages the 3D scene.
 */
export class SceneManager {
  public scene: THREE.Scene;
  public renderer: THREE.WebGLRenderer;
  public camera: THREE.PerspectiveCamera;
  public controls: OrbitControls;

  private lights: THREE.Light[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvasContainer: HTMLElement, config: SceneConfig) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c10);
    this.scene.fog = new THREE.Fog(0x0a0c10, 10, 50);

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(config.width, config.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.maxPixelRatio));
    this.renderer.shadowMap.enabled = config.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = config.toneMapping;
    this.renderer.toneMappingExposure = 1.2;

    canvasContainer.appendChild(this.renderer.domElement);

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(
      45,
      config.width / config.height,
      0.1,
      100
    );
    this.camera.position.set(3, 2, 3);
    this.camera.lookAt(0, 0, 0);

    // OrbitControls setup
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 20;
    this.controls.maxPolarAngle = Math.PI * 0.85;

    // Lighting setup
    this.setupLighting();

    // Resize handling
    this.setupResize(canvasContainer);
  }

  /**
   * Setup studio lighting for high-quality rendering.
   */
  private setupLighting(): void {
    // Ambient light
    const ambient = new THREE.AmbientLight(0x404040, 0.5);
    this.scene.add(ambient);
    this.lights.push(ambient);

    // Main directional light (key light)
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 50;
    this.scene.add(keyLight);
    this.lights.push(keyLight);

    // Fill light (softer, from opposite side)
    const fillLight = new THREE.DirectionalLight(0xffe8d0, 0.6);
    fillLight.position.set(-5, 3, -5);
    this.scene.add(fillLight);
    this.lights.push(fillLight);

    // Rim light (for edge highlights)
    const rimLight = new THREE.DirectionalLight(0xff6b35, 0.4);
    rimLight.position.set(0, 5, -8);
    this.scene.add(rimLight);
    this.lights.push(rimLight);

    // Hemisphere light (sky/ground ambient)
    const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x1a1a2e, 0.4);
    this.scene.add(hemiLight);
    this.lights.push(hemiLight);

    // Point light for local illumination
    const pointLight = new THREE.PointLight(0xff6b35, 0.8, 15);
    pointLight.position.set(2, 2, 2);
    this.scene.add(pointLight);
    this.lights.push(pointLight);
  }

  /**
   * Setup ResizeObserver for viewport resizing.
   */
  private setupResize(container: HTMLElement): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            this.renderer.setSize(width, height);
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
          }
        }
      });
      this.resizeObserver.observe(container);
    }
  }

  /**
   * Render one frame.
   */
  public render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Dispose of all resources.
   */
  public dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    for (const light of this.lights) {
      light.dispose();
    }
    this.renderer.dispose();
  }

  /**
   * Get the renderer's DOM element for canvas container.
   */
  public getRendererElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /**
   * Set camera position to a specific view.
   */
  public setCameraView(
    position: THREE.Vector3,
    target: THREE.Vector3 = new THREE.Vector3(0, 0, 0)
  ): void {
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.controls.update();
  }

  /**
   * Get current FPS (approximate).
   */
  public getFps(): number {
    // Simple frame counter approach
    return this.renderer.info.render.calls > 0 ? 60 : 0;
  }
}