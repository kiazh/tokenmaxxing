import * as THREE from "three";

/**
 * Manages the renderer, scene, lighting, and viewport resizing.
 * Lighting uses ambient + studio directional lights with shadows.
 * Viewport resizing is handled with ResizeObserver.
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  private canvasContainer: HTMLElement;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvasContainer: HTMLElement) {
    this.canvasContainer = canvasContainer;

    // --- Renderer (WebGL, GPU acceleration, high-resolution support) ---
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(canvasContainer.clientWidth, canvasContainer.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasContainer.appendChild(this.renderer.domElement);

    // --- Scene ---
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0d12);
    this.scene.fog = new THREE.Fog(0x0a0d12, 400, 900);

    // --- Lighting: ambient + studio directional with shadows ---
    this.setupLighting();

    // --- Ground plane (subtle, for shadow catching) ---
    this.setupGround();

    // --- Resize handling with ResizeObserver ---
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(canvasContainer);
  }

  private setupLighting(): void {
    // Ambient light (soft fill)
    const ambient = new THREE.AmbientLight(0xffffff, 0.35);
    ambient.name = "ambient";
    this.scene.add(ambient);

    // Hemisphere light (sky/ground bounce)
    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x1a1f2e, 0.5);
    hemi.name = "hemisphere";
    this.scene.add(hemi);

    // Key directional light (studio lighting, shadows)
    const key = new THREE.DirectionalLight(0xfff4e6, 1.6);
    key.position.set(120, 180, 140);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 600;
    key.shadow.camera.left = -150;
    key.shadow.camera.right = 150;
    key.shadow.camera.top = 150;
    key.shadow.camera.bottom = -150;
    key.shadow.bias = -0.0004;
    key.name = "key-light";
    this.scene.add(key);

    // Fill directional light (softer, no shadows)
    const fill = new THREE.DirectionalLight(0xcfe8ff, 0.5);
    fill.position.set(-140, 120, -120);
    fill.name = "fill-light";
    this.scene.add(fill);

    // Rim light (highlights on curved surfaces)
    const rim = new THREE.DirectionalLight(0xffd9a0, 0.4);
    rim.position.set(-60, 160, -200);
    rim.name = "rim-light";
    this.scene.add(rim);
  }

  private setupGround(): void {
    const groundGeo = new THREE.PlaneGeometry(600, 600);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x12151c,
      roughness: 0.9,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -90;
    ground.receiveShadow = true;
    ground.name = "ground";
    this.scene.add(ground);
  }

  private onResize(): void {
    const w = this.canvasContainer.clientWidth;
    const h = this.canvasContainer.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }

  /** Render one frame using the active camera */
  render(): void {
    if (!this.camera) return;
    this.renderer.render(this.scene, this.camera);
  }

  private camera: THREE.Camera | null = null;

  setCamera(camera: THREE.Camera): void {
    this.camera = camera;
  }

  getCamera(): THREE.Camera | null {
    return this.camera;
  }

  getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
  }
}