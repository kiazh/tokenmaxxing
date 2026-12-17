import * as THREE from 'three';

/**
 * 씬 관리: 렌더러, 조명(스튜디오 조명), 배경, 그림자, ResizeObserver.
 * - PBR 머티리얼 지원 (metalness/roughness)
 * - 부드러운 그림자 (PCFSoftShadowMap)
 * - ACESFilmic 톤 매핑으로 고품질 렌더링
 * - ResizeObserver로 뷰포트 리사이즈 처리
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  private readonly resizeObserver: ResizeObserver;
  private readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;

    // 렌더러 설정 (고해상도 지원, GPU 가속)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // 스크린샷 캡처용
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true; // 컷어웨이(섹션 뷰)용

    container.appendChild(this.renderer.domElement);

    // 씬 설정
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c10);
    this.scene.fog = new THREE.Fog(0x0a0c10, 3, 12);

    this.setupLights();
    this.setupGround();

    // ResizeObserver로 뷰포트 리사이즈 처리
    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(container);
  }

  /** 스튜디오 조명: 앰비언트 + 키 라이트(그림자) + 필 라이트 + 림 라이트 */
  private setupLights(): void {
    // 환경 앰비언트 (부드러운 전체 조명)
    const ambient = new THREE.AmbientLight(0x404855, 0.6);
    this.scene.add(ambient);

    // hemisphere light (상하 그라디언트 조명)
    const hemi = new THREE.HemisphereLight(0x8899bb, 0x222233, 0.5);
    this.scene.add(hemi);

    // 키 라이트 (주광, 그림자 생성) — 스튜디오 스포트라이트 느낌
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(1.5, 2.5, 1.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 6;
    keyLight.shadow.camera.left = -1;
    keyLight.shadow.camera.right = 1;
    keyLight.shadow.camera.top = 1;
    keyLight.shadow.camera.bottom = -1;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // 필 라이트 (보조 조명, 그림자 없음) — 부드러운 채우기
    const fillLight = new THREE.DirectionalLight(0x99aacc, 0.8);
    fillLight.position.set(-1.5, 1, -1);
    this.scene.add(fillLight);

    // 림 라이트 (엔진 실루엣 강조)
    const rimLight = new THREE.SpotLight(0xffffff, 1.5, 5, Math.PI / 6, 0.5, 1);
    rimLight.position.set(-1, 2, -2);
    rimLight.target.position.set(0, 0, 0);
    this.scene.add(rimLight);
    this.scene.add(rimLight.target);

    // 하단 반사광 (바닥에서 올라오는 부드러운 빛)
    const bounce = new THREE.PointLight(0x334455, 0.4, 3);
    bounce.position.set(0, -0.5, 0.5);
    this.scene.add(bounce);
  }

  /** 바닥 (그림자 수신, 미묘한 반사) */
  private setupGround(): void {
    const groundGeo = new THREE.PlaneGeometry(6, 6);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x14171c, metalness: 0.3, roughness: 0.85,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 그리드 (기술 시뮬레이션 느낌)
    const grid = new THREE.GridHelper(6, 30, 0x2a2f38, 0x1c2028);
    grid.position.y = -0.349;
    this.scene.add(grid);
  }

  private handleResize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
  }

  /** 렌더링 */
  render(camera: THREE.Camera): void {
    this.renderer.render(this.scene, camera);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}