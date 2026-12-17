import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY, cylinderAxisUnit } from '../core/EngineParams';

/**
 * 피스턴 — 각 실린더의 피스턴.
 *
 * Spec §4.B — "각 실린더의 피스턴를 실제 기계 부품처럼 model":
 *   - 피스턴 헤드 (crown)
 *   - 피스턴 skirt
 *   - 피스턴 링 groove
 *   - 피스턴 링 (2-3개)
 *   - 피스턴 pin
 *
 * 각 피스턴는 cylinder center axis(u_i)를 따라 정확히 왕복.
 * 피스턴 pin 위치 = 운동학 계산 결과(s)에 기반 — 임의 보간 없음.
 *
 * Geometry approach: 피스턴 group origin = 피스턴 pin 위치 (World).
 * 피스턴는 local +Y direction(cylinder axis u_i) 방향으로 crown,
 * local -Y direction(skirt) 방향으로 extend.
 */
export class Piston {
  readonly group: THREE.Group;

  private headMaterial: THREE.MeshStandardMaterial;
  private skirtMaterial: THREE.MeshStandardMaterial;
  private ringMaterial: THREE.MeshStandardMaterial;
  private pinMaterial: THREE.MeshStandardMaterial;

  /** 피스턴 pin 위치 (운동학 결과에 기반) */
  private pinWorld = new THREE.Vector3();

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'Piston';

    // 재질 — 피스턴는 aluminum alloy ( metallic PBR )
    this.headMaterial = new THREE.MeshStandardMaterial({
      color: 0xc8ccd4, metalness: 0.9, roughness: 0.25,
    });
    this.skirtMaterial = new THREE.MeshStandardMaterial({
      color: 0xb0b4bc, metalness: 0.85, roughness: 0.35,
    });
    this.ringMaterial = new THREE.MeshStandardMaterial({
      color: 0x90949c, metalness: 0.95, roughness: 0.2,
    });
    this.pinMaterial = new THREE.MeshStandardMaterial({
      color: 0x80848c, metalness: 0.9, roughness: 0.3,
    });

    this.buildPiston(geometry);
  }

  /** 피스턴 geometry build — cylinder axis(u_i) 방향으로 align */
  private buildPiston(g: EngineGeometry): void {
    const boreRadius = g.boreDiameter / 2; // 0.043 m
    const pistonHeight = g.pistonHeight; // 0.07 m
    const pinToBottom = g.pinToPistonBottom; // 0.025 m

    // 피스턴 pin은 local origin(0,0,0)에 위치 — group origin = pin position
    // 피스턴는 pin 기준: crown 위(+Y), skirt 아래(-Y)

    // 피스턴 헤드 (crown) — pin 위 (+Y direction)
    const crownGeo = new THREE.CylinderGeometry(boreRadius * 0.98, boreRadius, 0.012, 32);
    const crownMesh = new THREE.Mesh(crownGeo, this.headMaterial);
    // crown: pin 위 — pistonHeight - pinToBottom 기준 (위쪽)
    crownMesh.position.set(0, pistonHeight - pinToBottom - 0.006, 0);
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;
    this.group.add(crownMesh);

    // 피스턴 skirt — pin 아래 (-Y direction), crown 아래
    const skirtGeo = new THREE.CylinderGeometry(boreRadius * 0.97, boreRadius * 0.95, pistonHeight - pinToBottom - 0.012, 32);
    const skirtMesh = new THREE.Mesh(skirtGeo, this.skirtMaterial);
    // skirt: pin 아래 — (pistonHeight - pinToBottom) / 2 기준 (중앙)
    skirtMesh.position.set(0, (pistonHeight - pinToBottom) / 2 - 0.006, 0);
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    this.group.add(skirtMesh);

    // 피스턴 링 (2-3개) — ring groove 위치 (crown 아래)
    const ringGeo = new THREE.TorusGeometry(boreRadius * 0.96, 0.0025, 8, 32);
    for (let i = 0; i < 3; i++) {
      const ringMesh = new THREE.Mesh(ringGeo, this.ringMaterial);
      // 링 위치 — crown 아래 (pistonHeight - pinToBottom - 0.015 기준)
      const ringY = pistonHeight - pinToBottom - 0.015 - i * 0.012;
      ringMesh.position.set(0, ringY, 0);
      ringMesh.rotation.x = Math.PI / 2; // torus를 XY 평면으로 (링 groove)
      ringMesh.castShadow = true;
      this.group.add(ringMesh);
    }

    // 피스턴 pin — local origin(0,0,0)에 위치 (group origin = pin position)
    const pinGeo = new THREE.CylinderGeometry(g.pinDiameter / 2, g.pinDiameter / 2, g.pinDiameter * 2.5, 16);
    const pinMesh = new THREE.Mesh(pinGeo, this.pinMaterial);
    // pin: local origin — group origin = pin position이므로 pin은 origin附近
    pinMesh.position.set(0, 0, 0);
    pinMesh.rotation.z = Math.PI / 2; // pin을 X축 direction으로 (크랭크 축과 수평)
    pinMesh.castShadow = true;
    this.group.add(pinMesh);
  }

  /**
   * 피스턴 위치 업데이트 — 운동학 결과(s)에 기반.
   * @param pistonPinWorld 피스턴 pin 위치 (World, 운동학 계산 결과)
   * @param cylinderIndex 실린더 인덱스 (0-7)
   * @param geometry 엔진 geometry
   */
  updatePosition(pistonPinWorld: THREE.Vector3, cylinderIndex: number, geometry: EngineGeometry): void {
    // 피스턴 group을 pin 위치로 이동 — pin은 group 내 local origin(0,0,0)附近
    this.group.position.copy(pistonPinWorld);

    // cylinder axis(u_i) 방향으로 align — 피스턴이 실린더 축선을 따라 이동
    const axis = cylinderAxisUnit(geometry, cylinderIndex);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    this.group.quaternion.copy(quat);

    this.pinWorld.copy(pistonPinWorld);
  }

  /**
   * 피스턴 pin 위치 getter (World).
   */
  get pinPosition(): THREE.Vector3 {
    return this.pinWorld;
  }

  /**
   * visibility toggle.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * 하이라이트 (cylinder focus 시) — emissive 추가.
   */
  setHighlight(highlight: boolean): void {
    for (const mat of [this.headMaterial, this.skirtMaterial, this.ringMaterial, this.pinMaterial]) {
      mat.emissive.set(highlight ? 0x4fc3f7 : 0x000000);
      mat.emissiveIntensity = highlight ? 0.6 : 0;
    }
  }

  /**
   * 반투명 (cylinder focus 시 나머지 parts).
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.headMaterial, this.skirtMaterial, this.ringMaterial, this.pinMaterial]) {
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
    this.headMaterial.dispose();
    this.skirtMaterial.dispose();
    this.ringMaterial.dispose();
    this.pinMaterial.dispose();
  }
}