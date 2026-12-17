import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EngineSimulation } from '../core/EngineSimulation.js';

/**
 * Manages the renderer, scene, lighting and the render loop. Handles viewport
 * resizing with ResizeObserver and supports high-resolution rendering.
 */
export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;

  private resizeObserver: ResizeObserver | null = null;
  private container: HTMLElement;
  private simulation: EngineSimulation;

  /** Ambient occlusion is approximated via a subtle AO map on materials. */
  private aoEnabled = true;

  constructor(container: HTMLElement, simulation: EngineSimulation) {
    this.container = container;
    this.simulation = simulation;

    // Renderer with WebGL GPU acceleration and high-resolution support.
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    // In three.js r187 PCFSoftShadowMap was removed; PCFShadowMap is the
    // supported replacement and produces equivalent soft-shadow quality.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Camera.
    this.camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.01,
      100,
    );
    this.camera.position.set(1.2, 0.6, 1.2);
    this.camera.lookAt(0, 0, 0);

    // Environment map for soft highlights and PBR reflections.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    const envTexture = pmrem.fromScene(envScene, 0.04).texture;
    this.scene.environment = envTexture;
    pmrem.dispose();

    // Background gradient.
    this.scene.background = new THREE.Color(0x0a0d12);

    this.setupLighting();
    this.addEngine();
    this.setupResize();
  }

  private setupLighting(): void {
    // Studio lighting: key light, fill light and rim light.
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2, 3, 2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 10;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xbfd8ff, 0.6);
    fill.position.set(-2, 1, -1);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffaa88, 0.8);
    rim.position.set(0, 2, -3);
    this.scene.add(rim);

    // Ambient light for overall illumination.
    const ambient = new THREE.AmbientLight(0x404050, 0.4);
    this.scene.add(ambient);

    // Ground plane to receive shadows.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4),
      new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.9, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.45;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private addEngine(): void {
    // Enable shadows on all engine meshes.
    this.simulation.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.scene.add(this.simulation.root);
  }

  private setupResize(): void {
    this.resizeObserver = new ResizeObserver(() => {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (w > 0 && h > 0) {
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      }
    });
    this.resizeObserver.observe(this.container);
  }

  /** Render one frame. */
  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Get the renderer for screenshot capture. */
  getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
  }
}