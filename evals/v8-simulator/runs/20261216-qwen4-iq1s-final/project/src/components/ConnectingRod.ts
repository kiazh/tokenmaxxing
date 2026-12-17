/**
 * components/ConnectingRod.ts
 *
 * SPEC §4.C: 커넥팅로드 — 빅엔드, 스몰엔드, 로드 몸체, 베어링 부분.
 * - 피스톤 핀과 크랭크핀을 정확히 연결
 * - 크랭크샤프트 회전 시 로드가 자연스럽게 기울어지고, 길이는 일정
 * - 부품 이탈/연결 끊김 금지 (SPEC §5 필수 검증 조건 2·3)
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface ConnectingRodOptions {
  visible: boolean;
  focused: boolean;
  xray: boolean;
}

/**
 * Forged steel connecting rod group.
 *
 * Local coordinate system: y = rod center axis (bigEnd→smallEnd direction).
 * EngineKinematics provides bigEnd/smallEnd/rodDirection for placement.
 *
 * Geometry layout (center-to-center = ENGINE_GEOMETRY.rodLength = 150 mm):
 *   - Big end center at local y = -75  (crank pin bore)
 *   - Small end center at local y = +75 (piston pin bore)
 *   - I-beam rod body spans between the two ends
 */
export class ConnectingRod {
  readonly group: THREE.Group;

  private bigEndMesh: THREE.Mesh;
  private smallEndMesh: THREE.Mesh;
  private rodBodyMesh: THREE.Mesh;
  private bearingMeshes: THREE.Mesh[] = [];

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `ConnectingRod${cylinderId}`;

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const rodLen = ENGINE_GEOMETRY.rodLength; // 150 mm center-to-center

    // ── Big End (crank pin connection) ─────────────────────────────────────
    // Outer ring: radius 20, height 20, centered at y = -75
    this.bigEndMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(20, 20, 20, 32),
      getMat('bigEnd', { color: 0xcfd5dd, metalness: 0.92, roughness: 0.26 })
    );
    this.bigEndMesh.position.y = -rodLen / 2 + 10; // y = -75 (big end center)
    this.group.add(this.bigEndMesh);

    // Dark bearing ring inside big end (crank pin bore)
    const bigBearing = new THREE.Mesh(
      new THREE.TorusGeometry(16, 2.5, 8, 32),
      getMat('bearing', { color: 0x3c434b, metalness: 0.9, roughness: 0.2 })
    );
    bigBearing.rotation.x = Math.PI / 2;
    bigBearing.position.y = -rodLen / 2 + 10;
    this.bearingMeshes.push(bigBearing);
    this.group.add(bigBearing);

    // Big end cap (half-ring shape — simplified as a torus segment)
    const bigCap = new THREE.Mesh(
      new THREE.TorusGeometry(18, 3, 6, 24, Math.PI),
      getMat('bigEndCap', { color: 0xcfd5dd, metalness: 0.92, roughness: 0.26 })
    );
    bigCap.rotation.x = Math.PI / 2;
    bigCap.position.y = -rodLen / 2 + 10;
    this.group.add(bigCap);

    // Two bolts on the big end cap (bolts color 0x7f8791)
    for (let i = 0; i < 2; i++) {
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(2, 2, 14, 6),
        getMat('bolt', { color: 0x7f8791, metalness: 0.85, roughness: 0.3 })
      );
      const angle = (i === 0) ? Math.PI / 4 : -Math.PI / 4;
      bolt.position.set(
        Math.cos(angle) * 16,
        -rodLen / 2 + 10,
        Math.sin(angle) * 16
      );
      this.group.add(bolt);
    }

    // ── Small End (piston pin connection) ──────────────────────────────────
    // Outer ring: radius 12, height 16, centered at y = +75
    this.smallEndMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 12, 16, 24),
      getMat('smallEnd', { color: 0xcfd5dd, metalness: 0.92, roughness: 0.26 })
    );
    this.smallEndMesh.position.y = rodLen / 2 - 8; // y = +75 (small end center)
    this.group.add(this.smallEndMesh);

    // Bronze bushing ring inside small end (piston pin bore)
    const smallBushing = new THREE.Mesh(
      new THREE.TorusGeometry(7, 1.5, 6, 24),
      getMat('bronzeBushing', { color: 0xb08d57, metalness: 0.7, roughness: 0.35 })
    );
    smallBushing.rotation.x = Math.PI / 2;
    smallBushing.position.y = rodLen / 2 - 8;
    this.bearingMeshes.push(smallBushing);
    this.group.add(smallBushing);

    // ── Rod Body (sculpted I-beam — central web + two side flanges) ────────
    // Central web box: thin slab connecting big end to small end
    const webHeight = rodLen - 36; // span between end centers minus end heights
    const webMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4, webHeight, 8),
      getMat('rodWeb', { color: 0xcfd5dd, metalness: 0.92, roughness: 0.26 })
    );
    webMesh.position.y = 0;
    this.group.add(webMesh);

    // Two side flanges (tapered boxes) — left and right of the web
    for (let i = 0; i < 2; i++) {
      const flange = new THREE.Mesh(
        new THREE.BoxGeometry(5, webHeight - 4, 6),
        getMat('rodFlange', { color: 0xcfd5dd, metalness: 0.92, roughness: 0.26 })
      );
      flange.position.set((i === 0) ? -5 : 5, 0, 0);
      this.group.add(flange);
    }

    // Rod body composite mesh (for API compatibility — use the web as rodBodyMesh)
    this.rodBodyMesh = webMesh;

    // ── Bearing meshes array (already populated above) ─────────────────────
  }

  /**
   * Connecting rod position/orientation update.
   * @param bigEnd Crank pin center (Vector3)
   * @param smallEnd Piston pin center (Vector3)
   * @param rodDir Rod direction unit vector
   * @param opts Display options
   */
  update(bigEnd: THREE.Vector3, smallEnd: THREE.Vector3, rodDir: THREE.Vector3, opts: ConnectingRodOptions): void {
    // Group position: midpoint between bigEnd and smallEnd
    const center = bigEnd.clone().add(smallEnd).multiplyScalar(0.5);
    this.group.position.copy(center);

    // Orientation: align local +Y to rodDir (bigEnd→smallEnd direction)
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, rodDir);
    this.group.quaternion.copy(quat);

    // Visibility
    this.group.visible = opts.visible;

    // Cylinder Focus highlight
    if (opts.focused) {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.emissive.setHex(0x332200);
        m.emissiveIntensity = 0.4;
      }
    } else {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }

    // X-ray: ensure internal parts remain opaque (no transparency override needed)
    if (opts.xray) {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.transparent = false;
        m.opacity = 1;
      }
    }
  }

  dispose(): void {
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
  }
}