import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY } from '../core/EngineParams';

/**
 * 커맨드 로브 — 각 실린더의 커맨드 로브.
 *
 * Spec §4.C — "각 커맨드 로브를 실제 기계 부품처럼 model":
 *   - Big end (크랭크 핀에 attach)
 *   - Small end (피스턴 pin에 attach)
 *   - Rod body (로브 본체)
 *   - Bearing section (베어링 섹션)
 *
 * 커맨드 로브는 피스턴 pin과 크랭크 pin을 정확히 connect.
 * 크랭크 축 회전 시 로브가 자연스럽게 tilt, constant length 유지.
 *
 * Geometry approach: 로브 group origin = small end (피스턴 pin).
 * 로브는 local +Y direction으로 big end(크랭크 pin) 방향으로 extend.
 * 로브 각도 = 피스턴 pin → 크랭크 pin 방향 (운동학 결과 rodDirection).
 */
export class ConnectingRod {
  readonly group: THREE.Group;

  private bodyMaterial: THREE.MeshStandardMaterial;
  private bearingMaterial: THREE.MeshStandardMaterial;

  /** 로브 길이 (중심-중심, m) — constant 유지 */
  private rodLength: number;

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'ConnectingRod';

    this.rodLength = geometry.rodLength; // 0.12 m

    // 재질 — steel ( metallic PBR )
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x9aa0ac, metalness: 0.9, roughness: 0.3,
    });
    this.bearingMaterial = new THREE.MeshStandardMaterial({
      color: 0x80848c, metalness: 0.95, roughness: 0.2,
    });

    this.buildRod(geometry);
  }

  /** 로브 geometry build — small end origin, big end +Y direction */
  private buildRod(g: EngineGeometry): void {
    const L = this.rodLength; // 0.12 m
    const bigEndRadius = g.crankPinDiameter / 2 + 0.008; // 크랭크 핀 반경 + bearing
    const smallEndRadius = g.pinDiameter / 2 + 0.006; // 피스턴 pin 반경 + bearing

    // 로브 본체 (rod body) — I-beam shape (간략화: box)
    // 로브는 small end(origin)에서 big end(+Y, L distance)까지 extend
    const bodyGeo = new THREE.BoxGeometry(0.018, L - 0.02, 0.03);
    const bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMaterial);
    bodyMesh.position.set(0, L / 2, 0); // 중앙 (small end ~ big end 사이)
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.group.add(bodyMesh);

    // Small end (피스턴 pin에 attach) — origin附近
    const smallEndGeo = new THREE.TorusGeometry(smallEndRadius, 0.006, 8, 24);
    const smallEndMesh = new THREE.Mesh(smallEndGeo, this.bearingMaterial);
    smallEndMesh.position.set(0, 0, 0); // origin (small end)
    smallEndMesh.rotation.x = Math.PI / 2; // torus를 XY 평면으로
    smallEndMesh.castShadow = true;
    this.group.add(smallEndMesh);

    // Big end (크랭크 핀에 attach) — +Y, L distance
    const bigEndGeo = new THREE.TorusGeometry(bigEndRadius, 0.008, 8, 24);
    const bigEndMesh = new THREE.Mesh(bigEndGeo, this.bearingMaterial);
    bigEndMesh.position.set(0, L, 0); // big end (L distance from small end)
    bigEndMesh.rotation.x = Math.PI / 2;
    bigEndMesh.castShadow = true;
    this.group.add(bigEndMesh);

    // Bearing section (big end bearing) — 추가 detail
    const bearingGeo = new THREE.CylinderGeometry(bigEndRadius * 0.9, bigEndRadius * 0.9, 0.012, 24);
    const bearingMesh = new THREE.Mesh(bearingGeo, this.bearingMaterial);
    bearingMesh.position.set(0, L, 0);
    bearingMesh.rotation.z = Math.PI / 2; // big end bearing
    bearingMesh.castShadow = true;
    this.group.add(bearingMesh);
  }

  /**
   * 로브 위치/방향 업데이트 — 운동학 결과에 기반.
   * @param smallEndWorld 피스턴 pin 위치 (World, small end)
   * @param bigEndWorld 크랭크 pin 위치 (World, big end)
   * @param rodDirection 로브 방향 단위벡터 (피스턴 pin → 크랭크 pin)
   */
  updatePosition(smallEndWorld: THREE.Vector3, bigEndWorld: THREE.Vector3, rodDirection: THREE.Vector3): void {
    // 로브 group을 small end(피스턴 pin) 위치로 이동
    this.group.position.copy(smallEndWorld);

    // 로브 방향(rodDirection)으로 orient — local +Y가 big end direction
    // (로브는 small end origin에서 big end +Y direction으로 extend)
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodDirection);
    this.group.quaternion.copy(quat);

    // 로브 길이 검증: |bigEnd - smallEnd| = L (constant 유지)
    const dist = bigEndWorld.distanceTo(smallEndWorld);
    if (Math.abs(dist - this.rodLength) > 0.001) {
      // 로브 길이가 L에서 벗어난 경우 — warning (운동학 오류)
      console.warn(`ConnectingRod length mismatch: ${dist} vs expected ${this.rodLength}`);
    }
  }

  /**
   * 로브 길이 getter.
   */
  get length(): number {
    return this.rodLength;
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
    for (const mat of [this.bodyMaterial, this.bearingMaterial]) {
      mat.emissive.set(highlight ? 0x4fc3f7 : 0x000000);
      mat.emissiveIntensity = highlight ? 0.6 : 0;
    }
  }

  /**
   * 반투명 (cylinder focus 시 나머지 parts).
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.bodyMaterial, this.bearingMaterial]) {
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
    this.bodyMaterial.dispose();
    this.bearingMaterial.dispose();
  }
}