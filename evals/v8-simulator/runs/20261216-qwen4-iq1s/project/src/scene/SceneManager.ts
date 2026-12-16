/**
 * scene/SceneManager.ts
 *
 * SPEC §2: Three.js 최신 안정 버전, WebGL 기반 GPU 가속.
 * SPEC §7: 렌더링 — 금속성 PBR 재질, 그림자, Ambient Occlusion,
 * 환경광 및 스튜디오 조명, 부드러운 하이라이트.
 * SPEC §11: 성능 — ResizeObserver 기반 화면 크기 대응.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface SceneOptions {
  /** 고해상도 렌더링 (SPEC §7: "고해상도 렌더링 지원") */
  highRes: boolean;
}

/**
 * SceneManager — 씬, 조명, 카메라 관리.
 * ResizeObserver 기반 화면 크기 대응 (SPEC §11).
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private canvas: HTMLCanvasElement;
  private resizeObserver: ResizeObserver;

  /** 조명 — SPEC §7: 환경광 및 스튜디오 조명 */
  private ambientLight: THREE.AmbientLight;
  private directionalLight: THREE.DirectionalLight;
  private spotLight: THREE.SpotLight;
  private hemiLight: THREE.HemisphereLight;

  constructor(canvas: HTMLCanvasElement, options: SceneOptions = { highRes: false }) {
    this.canvas = canvas;

    // 렌더러 — WebGL GPU 가속 (SPEC §2)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance', // NVIDIA RTX 5090 성능 활용 (SPEC §2)
    });

    // 고해상도 — SPEC §7
    const pixelRatio = options.highRes ? Math.min(window.devicePixelRatio * 2, 4) : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pixelRatio);

    // 그림자 — SPEC §7: "그림자 및 Ambient Occlusion"
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 톤 매핑 — 부드러운 하이라이트 (SPEC §7)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // 출력 색 space — SRGB (PBR 재질 정합성)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // 씬
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c12);
    this.scene.fog = new THREE.Fog(0x0a0c12, 500, 1000);

    // 카메라 — SPEC §7: OrbitControls
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    this.camera.position.set(300, 200, 300);

    // OrbitControls — SPEC §7: 마우스 드래그 360도 회전, 휠 확대/축소, 우클릭 이동
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 50;
    this.controls.maxDistance = 1000;
    this.controls.target.set(0, 30, 0);

    // 조명 — SPEC §7: 환경광 및 스튜디오 조명
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    this.scene.add(this.ambientLight);

    this.directionalLight = new THREE.DirectionalLight(0xffeedd, 1.5);
    this.directionalLight.position.set(200, 300, 200);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.scene.add(this.directionalLight);

    this.spotLight = new THREE.SpotLight(0xffffff, 1.0, 500, Math.PI / 6, 0.3);
    this.spotLight.position.set(-200, 200, -200);
    this.scene.add(this.spotLight);

    // Studio 환경 — PMREMGenerator (SPEC §7: 스튜디오 조명)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTexture = pmrem.fromScene(new THREE.Scene(), 0.04).texture;
    this.scene.environment = envTexture;
    pmrem.dispose();

    // ResizeObserver — SPEC §11: "ResizeObserver 기반 화면 크기 대응"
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

  /** 렌더 루프 — requestAnimationFrame (SPEC §11) */
  render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** 정리 */
  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
