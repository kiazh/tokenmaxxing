// FILE SceneManager.ts

/**
 * scene/SceneManager.ts
 *
 * SPEC §2: Three.js latest stable version, WebGL-based GPU acceleration.
 * SPEC §7: Rendering — metallic PBR materials, shadows, ambient occlusion,
 *          environment lighting and studio lights, soft highlights.
 * SPEC §11: Performance — ResizeObserver-based screen size handling.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface SceneOptions {
  /** High-resolution rendering (SPEC §7: "high-resolution rendering support") */
  highRes: boolean;
}

/**
 * SceneManager — scene, lighting, and camera management.
 * ResizeObserver-based screen size handling (SPEC §11).
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private canvas: HTMLCanvasElement;
  private resizeObserver: ResizeObserver;

  /** Lighting — SPEC §7: environment lighting and studio lights */
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimSpot: THREE.SpotLight;

  constructor(canvas: HTMLCanvasElement, options: SceneOptions = { highRes: false }) {
    this.canvas = canvas;

    // Renderer — WebGL GPU acceleration (SPEC §2)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance', // NVIDIA RTX 5090 performance (SPEC §2)
      preserveDrawingBuffer: true, // Screenshot button's canvas.toDataURL works reliably
    });

    // High-resolution — SPEC §7
    const pixelRatio = options.highRes
      ? Math.min(window.devicePixelRatio * 2, 4)
      : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pixelRatio);

    // Shadows — SPEC §7: "shadows and ambient occlusion"
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Tone mapping — soft highlights (SPEC §7)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85; // Lower exposure so RoomEnvironment doesn't overexpose metallic engine surfaces

    // Output color space — SRGB (PBR material consistency)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Section View clipping — enable local clipping so clipping planes actually clip
    this.renderer.localClippingEnabled = true;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c12);
    this.scene.fog = new THREE.Fog(0x0a0c12, 800, 2000);

    // Camera — corrected V8 geometry: engine spans x [-150,150], y [-200,200], z [-80,320]
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 3000);
    this.camera.position.set(520, 360, 540);

    // OrbitControls — SPEC §7: mouse drag 360° rotation, wheel zoom, right-click pan
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 60;
    this.controls.maxDistance = 1600;
    this.controls.target.set(10, 100, 0);

    // Lighting — SPEC §7: environment lighting and studio lights

    // Hemisphere light — sky/ground fill
    this.hemiLight = new THREE.HemisphereLight(0xd4e8ff, 0x2a2a3a, 0.35);
    this.scene.add(this.hemiLight);

    // Ambient light — base illumination to avoid engine being too dark
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.12);
    this.scene.add(this.ambientLight);

    // Key directional light — main studio light with shadows
    this.keyLight = new THREE.DirectionalLight(0xffeedd, 1.2);
    this.keyLight.position.set(300, 400, 250);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 1000;
    this.keyLight.shadow.camera.left = -300;
    this.keyLight.shadow.camera.right = 300;
    this.keyLight.shadow.camera.top = 300;
    this.keyLight.shadow.camera.bottom = -300;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    // Fill directional light — reduce harsh shadows from the opposite side
    this.fillLight = new THREE.DirectionalLight(0x8899bb, 0.35);
    this.fillLight.position.set(-200, 150, -150);
    this.scene.add(this.fillLight);

    // Rim spot light — edge highlight for metallic surfaces
    this.rimSpot = new THREE.SpotLight(0xffffff, 0.5, 600, Math.PI / 8, 0.4);
    this.rimSpot.position.set(-250, 300, -200);
    this.scene.add(this.rimSpot);

    // Studio environment — RoomEnvironment via PMREMGenerator (SPEC §7: studio lighting)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 0.45; // Reduce IBL so metallic engine isn't overexposed/white
    pmrem.dispose();

    // ResizeObserver — SPEC §11: "ResizeObserver-based screen size handling"
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(canvas.parentElement ?? document.body);

    this.onResize();
  }

  private onResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  /** Render loop — requestAnimationFrame (SPEC §11) */
  render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Cleanup */
  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}