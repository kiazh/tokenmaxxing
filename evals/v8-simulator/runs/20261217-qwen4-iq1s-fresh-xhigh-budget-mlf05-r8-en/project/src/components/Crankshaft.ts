import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY, crankRadius, cylinderZPosition } from '../core/EngineParams';

/**
 * 크랭크 shaft — 실제 V8 cross-plane 구조.
 *
 * Spec §4.D — "실제 V8 cross-plane 구조를 implement":
 *   - Main journals (주널)
 *   - Crank pins (크랭크 핀)
 *   - Crank webs (웹)
 *   - Counterweights (카운터 웨이트)
 *   - Flywheel (플라이휠)
 *
 * 크랭크 shaft는 엔진의 longitudinal axis(Z) 주위로 회전.
 *
 * 구조: corresponding cylinders in 두 뱅크가 동일 크랭크 핀을 공유.
 * 로브는 axial 간섭이 없도록 arrange (rod journal 오프셋).
 *
 * Geometry approach: 크랭크 shaft group은 Z축(크랭크 축) 주위로 회전.
 * 각 크랭크 핀은 XY 평면 내 r 반경에 위치 (크로스 플레인: 90° 간격).
 * main journals는 Z축 direction에 위치.
 */
export class Crankshaft {
  readonly group: THREE.Group;

  private journalMaterial: THREE.MeshStandardMaterial;
  private pinMaterial: THREE.MeshStandardMaterial;
  private webMaterial: THREE.MeshStandardMaterial;
  private counterweightMaterial: THREE.MeshStandardMaterial;
  private flywheelMaterial: THREE.MeshStandardMaterial;

  /** 크랭크 반경 (m) */
  private crankRadius: number;

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    this.crankRadius = crankRadius(geometry); // 0.0375 m

    // 재질 — steel ( metallic PBR )
    this.journalMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8f99, metalness: 0.9, roughness: 0.3,
    });
    this.pinMaterial = new THREE.MeshStandardMaterial({
      color: 0x70747c, metalness: 0.9, roughness: 0.35,
    });
    this.webMaterial = new THREE.MeshStandardMaterial({
      color: 0x6a6e76, metalness: 0.85, roughness: 0.4,
    });
    this.counterweightMaterial = new THREE.MeshStandardMaterial({
      color: 0x5a5e66, metalness: 0.8, roughness: 0.45,
    });
    this.flywheelMaterial = new THREE.MeshStandardMaterial({
      color: 0x40444c, metalness: 0.7, roughness: 0.5,
    });

    this.buildCrankshaft(geometry);
    this.buildFlywheel(geometry);
  }

  /** 크랭크 shaft geometry build — main journals, crank pins, webs, counterweights */
  private buildCrankshaft(g: EngineGeometry): void {
    const r = this.crankRadius; // 0.0375 m
    const pinDiameter = g.crankPinDiameter; // 0.04 m
    const journalDiameter = g.mainJournalDiameter; // 0.05 m
    const webThickness = g.webThickness; // 0.018 m

    // 크랭크 핀 위치 (Z축 direction) — 각 그룹의 실린더 Z position
    const pinZPositions = [
      cylinderZPosition(g, 1), // cyl 1 (group 0)
      cylinderZPosition(g, 3), // cyl 3 (group 1)
      cylinderZPosition(g, 5), // cyl 5 (group 2)
      cylinderZPosition(g, 7), // cyl 7 (group 3)
    ];

    // main journals — Z축 direction에 위치 (크랭크 핀 사이)
    const mainJournalPositions = [
      pinZPositions[0] - 0.06, // front main (cyl1 앞)
      (pinZPositions[0] + pinZPositions[1]) / 2, // main 2 (between pin1 & pin2)
      (pinZPositions[1] + pinZPositions[2]) / 2, // main 3 (between pin2 & pin3)
      (pinZPositions[2] + pinZPositions[3]) / 2, // main 4 (between pin3 & pin4)
      pinZPositions[3] + 0.06, // rear main (cyl7 뒤)
    ];

    // main journals build
    for (const z of mainJournalPositions) {
      const journalGeo = new THREE.CylinderGeometry(journalDiameter / 2, journalDiameter / 2, 0.03, 24);
      const journalMesh = new THREE.Mesh(journalGeo, this.journalMaterial);
      journalMesh.position.set(0, 0, z);
      journalMesh.rotation.x = Math.PI / 2; // cylinder를 Z축 direction으로
      journalMesh.castShadow = true;
      journalMesh.receiveShadow = true;
      this.group.add(journalMesh);
    }

    // crank pins build — 각 그룹의 크랭크 핀 (XY 평면 내 r 반경, 90° 간격)
    for (let pinIndex = 0; pinIndex < 4; pinIndex++) {
      const z = pinZPositions[pinIndex];
      const angle = pinIndex * (Math.PI / 2); // 크로스 플레인: 90° 간격

      // crank pin — XY 평면 내 r 반경에 위치, Z축 direction cylinder
      const pinGeo = new THREE.CylinderGeometry(pinDiameter / 2, pinDiameter / 2, 0.03, 24);
      const pinMesh = new THREE.Mesh(pinGeo, this.pinMaterial);
      // crank pin center: (r cos α, r sin α, z)
      pinMesh.position.set(r * Math.cos(angle), r * Math.sin(angle), z);
      pinMesh.rotation.x = Math.PI / 2; // cylinder를 Z축 direction으로
      pinMesh.castShadow = true;
      pinMesh.receiveShadow = true;
      this.group.add(pinMesh);

      // crank web — main journal에서 crank pin으로 connect (box)
      const webGeo = new THREE.BoxGeometry(r + 0.02, webThickness, 0.025);
      const webMesh = new THREE.Mesh(webGeo, this.webMaterial);
      // web center: main journal과 crank pin 사이 (반 r/2)
      webMesh.position.set(r * Math.cos(angle) / 2, r * Math.sin(angle) / 2, z);
      webMesh.rotation.z = angle; // web을 crank pin direction으로 rotate
      webMesh.castShadow = true;
      this.group.add(webMesh);

      // counterweight — crank pin 반대편 (balancing)
      const cwGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24, 1, false);
      const cwMesh = new THREE.Mesh(cwGeo, this.counterweightMaterial);
      // counterweight: crank pin 반대편 (-r direction)
      cwMesh.position.set(-r * Math.cos(angle), -r * Math.sin(angle), z);
      cwMesh.rotation.x = Math.PI / 2;
      cwMesh.castShadow = true;
      this.group.add(cwMesh);
    }
  }

  /** 플라이휠 build — rear end (-Z) */
  private buildFlywheel(g: EngineGeometry): void {
    const flywheelDiameter = g.flywheelDiameter; // 0.3 m
    const flywheelGeo = new THREE.CylinderGeometry(flywheelDiameter / 2, flywheelDiameter / 2, 0.04, 48);
    const flywheelMesh = new THREE.Mesh(flywheelGeo, this.flywheelMaterial);
    // 플라이휠: rear end (-Z direction)
    flywheelMesh.position.set(0, 0, -0.2);
    flywheelMesh.rotation.x = Math.PI / 2; // cylinder를 Z축 direction으로
    flywheelMesh.castShadow = true;
    flywheelMesh.receiveShadow = true;
    this.group.add(flywheelMesh);
  }

  /**
   * 크랭크 shaft 회전 업데이트 — 크랭크 각도 θ에 기반.
   * @param theta 크랭크 각도 (라디안)
   */
  updateRotation(theta: number): void {
    // 크랭크 shaft group을 Z축(크랭크 축) 주위로 회전
    this.group.rotation.z = theta;
  }

  /**
   * visibility toggle.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * 하이라이트 (cylinder focus 시).
   */
  setHighlight(highlight: boolean): void {
    for (const mat of [this.journalMaterial, this.pinMaterial, this.webMaterial, this.counterweightMaterial, this.flywheelMaterial]) {
      mat.emissive.set(highlight ? 0x4fc3f7 : 0x000000);
      mat.emissiveIntensity = highlight ? 0.4 : 0;
    }
  }

  /**
   * 반투명 (cylinder focus 시 나머지 parts).
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.journalMaterial, this.pinMaterial, this.webMaterial, this.counterweightMaterial, this.flywheelMaterial]) {
      mat.transparent = opacity < 1;
      mat.opacity = Math.min(1, Math.max(0, opacity));
      mat.depthWrite = opacity >= 0.99;
    }
  }

  /**
   * dispose.
   */
  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.journalMaterial.dispose();
    this.pinMaterial.dispose();
    this.webMaterial.dispose();
    this.counterweightMaterial.dispose();
    this.flywheelMaterial.dispose();
  }
}