// Scene setup: renderer, camera, lighting and ResizeObserver handling.
// High-resolution rendering support keeps the 4K path smooth on an
// NVIDIA RTX 5090 with GPU acceleration.

import * as THREE from "three";

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  constructor(container: HTMLElement, resolutionScale = 1) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x10151f);
    this.scene.fog = new THREE.Fog(0x10151f, 25, 45);

    const width = container.clientWidth || 1920;
    const height = container.clientHeight || 1080;
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    this.camera.position.set(6, 5, 7);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * resolutionScale);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.addLights();
    this.addGround();
    this.observeResize(container);
  }

  private addLights(): void {
    const ambient = new THREE.AmbientLight(0xbfd4ff, 0.55);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(6, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    const extent = 6;
    key.shadow.camera.left = -extent;
    key.shadow.camera.right = extent;
    key.shadow.camera.top = extent;
    key.shadow.camera.bottom = -extent;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7fc4ff, 1.1);
    rim.position.set(-5, 4, -6);
    this.scene.add(rim);

    const fill = new THREE.HemisphereLight(0x8fb2ff, 0x10151f, 0.4);
    this.scene.add(fill);
  }

  private addGround(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({ color: 0x18222e, roughness: 0.9, metalness: 0.1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.05;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  observeResize(container: HTMLElement): void {
    const resize = (): void => {
      const width = container.clientWidth || 1;
      const height = container.clientHeight || 1;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    };
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(resize).observe(container);
    } else {
      window.addEventListener("resize", resize);
    }
  }
}
