/**
 * components/Piston.ts
 *
 * SPEC §4.B: 피스톤 — 실린더별 피스톤을 실제 기계 부품처럼 제작.
 * - 피스톤 헤드, 피스톤 스커트, 피스톤 링 홈, 피스톤 링, 피스톤 핀
 * - 각 피스톤은 실린더 중심축을 따라 정확히 왕복운동
 * - 운동은 슬라이더-크랭크 기구학 (EngineKinematics) 기준
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface PistonOptions {
  /** 표시 여부 */
  visible: boolean;
  /** Cylinder Focus — 해당 실린더 강조 */
  focused: boolean;
  /** X-ray — 내부 부품 불투명 */
  xray: boolean;
}

/**
 * 피스톤 그룹 — 실린더 중심축 기준 프로시저럴 모델링.
 *
 * 로컬 좌표계: y = 실린더 축 방향 (TDC→BDC), x/z = bore 직경 방향.
 * 피스톤은 EngineKinematics가 계산한 pinPosition을 따라 이동한다.
 */
export class Piston {
  readonly group: THREE.Group;

  private headMesh: THREE.Mesh;
  private skirtMesh: THREE.Mesh;
  private ringGrooveMeshes: THREE.Mesh[] = [];
  private ringMeshes: THREE.Mesh[] = [];
  private pinMesh: THREE.Mesh;

  /** 재질 공유 */
  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `Piston${cylinderId}`;

    const boreR = ENGINE_GEOMETRY.bore / 2; // 43mm
    const pistonH = ENGINE_GEOMETRY.pistonHeight; // 55mm

    // 재질 캐싱
    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    // ── 피스톤 헤드 (상부 — TDC 방향) ──────────────────────────────────────
    // Bright forged-aluminum crown with slight domed profile
    const crownR = boreR * 0.98;
    this.headMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(crownR, crownR, 12, 32),
      getMat('pistonHead', { color: 0xd8dde4, metalness: 0.95, roughness: 0.22 })
    );
    this.headMesh.position.y = pistonH / 2 - 6; // 상단
    this.group.add(this.headMesh);

    // ── 두 개의 밸브 리세스 포켓 (어두운 원통형 디스크) ───────────────────
    const pocketR = boreR * 0.18;
    const pocketDepth = 2.5;
    for (let i = 0; i < 2; i++) {
      const angle = i === 0 ? Math.PI / 4 : -Math.PI / 4; // ±45° offset
      const px = Math.cos(angle) * crownR * 0.55;
      const pz = Math.sin(angle) * crownR * 0.55;
      const pocket = new THREE.Mesh(
        new THREE.CylinderGeometry(pocketR, pocketR, pocketDepth, 16),
        getMat('valvePocket', { color: 0x2a3038, metalness: 0.7, roughness: 0.5 })
      );
      pocket.position.set(px, pistonH / 2 - 6 + 1.5, pz); // slightly recessed into crown
      this.group.add(pocket);
    }

    // ── 피스톤 스커트 (본체) — bright forged aluminum ──────────────────────
    const skirtR = boreR * 0.97;
    this.skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(skirtR, skirtR, pistonH - 12, 32),
      getMat('pistonSkirt', { color: 0xc4cad2, metalness: 0.92, roughness: 0.28 })
    );
    this.skirtMesh.position.y = 0;
    this.group.add(this.skirtMesh);

    // ── 링 홈 (3개 — 어두운 bands) ─────────────────────────────────────────
    for (let i = 0; i < 3; i++) {
      const groove = new THREE.Mesh(
        new THREE.CylinderGeometry(skirtR, skirtR, 2.5, 32),
        getMat('ringGroove', { color: 0x363c44, metalness: 0.8, roughness: 0.4 })
      );
      groove.position.y = 10 + i * 12; // 링 위치
      this.ringGrooveMeshes.push(groove);
      this.group.add(groove);
    }

    // ── 피스톤 링 (3개 — bright steel compression rings) ───────────────────
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(skirtR * 1.02, skirtR * 1.02, 2, 32),
        getMat('pistonRing', { color: 0xe4e8ee, metalness: 0.98, roughness: 0.15 })
      );
      ring.position.y = 10 + i * 12;
      this.ringMeshes.push(ring);
      this.group.add(ring);
    }

    // ── 피스톤 핀 bosses (좌우 — skirt에 돌출) ─────────────────────────────
    const bossR = boreR * 0.15;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? 1 : -1;
      const boss = new THREE.Mesh(
        new THREE.CylinderGeometry(bossR, bossR, skirtR * 0.6, 16),
        getMat('pinBoss', { color: 0xb4bac2, metalness: 0.9, roughness: 0.3 })
      );
      boss.rotation.z = Math.PI / 2; // x축 방향
      boss.position.set(sign * (skirtR + bossR * 0.3), -10, 0);
      this.group.add(boss);
    }

    // ── 피스톤 핀 (SPEC: 피스톤 핀 — 커넥팅로드와 연결) ────────────────────
    const pinLen = boreR * 1.2;
    this.pinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6, pinLen, 16),
      getMat('pistonPin', { color: 0xa7aeb8, metalness: 0.95, roughness: 0.2 })
    );
    this.pinMesh.rotation.z = Math.PI / 2; // x축 방향 (크랭크핀과 평행)
    this.pinMesh.position.y = -10; // 하단 (bigEnd와 연결)
    this.group.add(this.pinMesh);

    // ── skirt side panel (어두운 contrast panel — 좌우) ────────────────────
    const panelW = 4;
    const panelH = 20;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? 1 : -1;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(panelW, panelH, skirtR * 0.8),
        getMat('sidePanel', { color: 0x4a5058, metalness: 0.85, roughness: 0.35 })
      );
      panel.position.set(sign * (skirtR + panelW / 2 - 1), -5, 0);
      this.group.add(panel);
    }

    // ── skirt scallop cutout (하단 — box to simulate material removal) ────
    const scallop = new THREE.Mesh(
      new THREE.BoxGeometry(skirtR * 0.6, 8, skirtR * 0.4),
      getMat('scallop', { color: 0xb4bac2, metalness: 0.9, roughness: 0.3 })
    );
    scallop.position.set(0, -pistonH / 2 + 6, 0); // bottom edge
    this.group.add(scallop);
  }

  /**
   * 피스톤 위치 업데이트 — EngineKinematics 계산 결과 적용.
   * @param pinPos 피스톤 핀 위치 (크랭크 중심 기준, Vector3)
   * @param axis 실린더 축 단위 벡터
   * @param opts 표시 옵션
   */
  update(pinPos: THREE.Vector3, axis: THREE.Vector3, opts: PistonOptions): void {
    // 피스톤은 실린더 축을 따라 pinPosition에서 offset된 위치로 이동
    const pistonCenter = pinPos.clone().add(axis.clone().multiplyScalar(ENGINE_GEOMETRY.pistonHeight / 2));

    // 로컬 좌표계: y = 축 방향 — group.position으로 이동
    this.group.position.copy(pistonCenter);

    // 실린더 축(tilted bank)에 맞춰 로컬 +Y를 정렬
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());

    // 표시 여부
    this.group.visible = opts.visible;

    // Cylinder Focus 강조 (SPEC §8: 해당 실린더 강조, 나머지 반투명)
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

    // X-ray: 내부 부품 불투명 (SPEC §8)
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