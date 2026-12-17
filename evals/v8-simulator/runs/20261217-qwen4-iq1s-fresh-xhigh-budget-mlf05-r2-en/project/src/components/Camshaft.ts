/**
 * Camshaft.ts
 * 각 뱅크별 camshaft 1개 (총 2개). 크랭크의 1/2 속도로 회전.
 * cam lobes: intake/exhaust valve 에 연결.
 *
 * 그룹 로컬 원점 = camshaft 축 (Z), 회전 = 로컬 Z.
 * camAngle = crankAngle / 2.
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CYLINDERS } from '../core/EngineKinematics';

export interface CamshaftOptions {
  color?: number;
}

export class Camshaft {
  readonly group: THREE.Group;
  readonly bank: 'A' | 'B';
  private materials: THREE.Material[] = [];
  private lobeMeshes: THREE.Mesh[] = [];

  constructor(bank: 'A' | 'B', options: CamshaftOptions = {}) {
    this.bank = bank;
    this.group = new THREE.Group();
    this.group.name = `Camshaft_${bank}`;

    const color = options.color ?? 0x8d949c; // steel cam

    const shaftMat = new THREE.MeshStandardMaterial({
      color, metalness: 0.9, roughness: 0.3,
    });
    this.materials.push(shaftMat);

    const lobeMat = new THREE.MeshStandardMaterial({
      color: 0x6b727c, metalness: 0.85, roughness: 0.4,
    });
    this.materials.push(lobeMat);

    // ─── camshaft shaft ( cylinder along Z ) ─────
    const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.30, 24);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.rotation.x = Math.PI / 2; // align with Z
    this.group.add(shaft);

    // ─── cam lobes (각 실린드별 intake + exhaust) ──
    // 각 뱅크에 4 실린드 → 8 lobes (4 intake + 4 exhaust).
    const cylsInBank = CYLINDERS.filter((c) => c.bank === bank);

    for (const cyl of cylsInBank) {
      // lobe 는 camshaft 축 위 (원점) — radial offset 없음 (lobe 는 축 상).
      // lobe 각도: cycle phase 에 기반.
      // (구현: SceneManager 이 valve lift 계산 후 lobe 각도/위상 설정 —
      //  여기서는 lobe 메시를 축 상에 배치하고 회전만.)

      // lobe base circle (원통) — 축 상
      const lobeBaseGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.012, 24);
      const lobeBase = new THREE.Mesh(lobeBaseGeo, lobeMat);
      lobeBase.rotation.x = Math.PI / 2;
      lobeBase.position.set(0, 0, cyl.zPosition);
      this.group.add(lobeBase);

      // lobe peak (egg-shape) — 추가 offset 으로 고도
      const lobePeakGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.008, 24);
      const lobePeak = new THREE.Mesh(lobePeakGeo, lobeMat);
      lobePeak.rotation.x = Math.PI / 2;
      // lobe peak 은 축에서 radial 오프셋 (cam profile)
      lobePeak.position.set(0, 0.004, cyl.zPosition);
      this.group.add(lobePeak);

      this.lobeMeshes.push(lobeBase, lobePeak);
    }

    // ─── camshaft end / drive gear (전단) ─────────
    const gearMat = new THREE.MeshStandardMaterial({
      color: 0x5a616b, metalness: 0.8, roughness: 0.45,
    });
    this.materials.push(gearMat);
    const gearGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.012, 24);
    const gear = new THREE.Mesh(gearGeo, gearMat);
    gear.rotation.x = Math.PI / 2;
    gear.position.set(0, 0, 0.16); // front end (timing drive)
    this.group.add(gear);
  }

  /** camshaft 회전 적용 (크랭크의 1/2) */
  setCamAngle(angle: number): void {
    this.group.rotation.z = angle;
  }

  getMaterials(): THREE.Material[] {
    return this.materials;
  }

  setOpacity(opacity: number, transparent = true): void {
    for (const mat of this.materials) {
      mat.opacity = opacity;
      mat.transparent = transparent && opacity < 1;
      mat.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mat of this.materials) mat.dispose();
  }
}