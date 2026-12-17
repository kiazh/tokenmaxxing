/**
 * ValveAssembly.ts
 * 각 실린드별 intake + exhaust valve (총 16개).
 * valve stem, head, spring, lifter/follower.
 *
 * valve lift 는 cam profile 에 기반 (크랭크 각도에서 계산).
 * 그룹 로컬 원점 = valve seat (시트), lift 방향 = 로컬 +Y (valve stem 위).
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CylinderInfo } from '../core/EngineKinematics';

export interface ValveAssemblyOptions {
  color?: number;
}

export class ValveAssembly {
  readonly group: THREE.Group;
  readonly cylinder: CylinderInfo;
  readonly valveType: 'intake' | 'exhaust';
  private materials: THREE.MeshStandardMaterial[] = [];
  private stemMesh: THREE.Mesh | null = null;
  private headMesh: THREE.Mesh | null = null;
  private springMesh: THREE.Mesh | null = null;
  private lifterMesh: THREE.Mesh | null = null;

  constructor(cyl: CylinderInfo, valveType: 'intake' | 'exhaust', options: ValveAssemblyOptions = {}) {
    this.cylinder = cyl;
    this.valveType = valveType;
    this.group = new THREE.Group();
    this.group.name = `Valve_${cyl.id}_${valveType}`;

    const color = options.color ?? 0xb8bec4; // valve steel

    const stemMat = new THREE.MeshStandardMaterial({
      color, metalness: 0.9, roughness: 0.25,
    });
    this.materials.push(stemMat);

    const springMat = new THREE.MeshStandardMaterial({
      color: 0x7a828a, metalness: 0.85, roughness: 0.4,
    });
    this.materials.push(springMat);

    const lifterMat = new THREE.MeshStandardMaterial({
      color: 0x6b727c, metalness: 0.8, roughness: 0.45,
    });
    this.materials.push(lifterMat);

    // ─── valve stem ( cylinder along Y ) ─────────
    const stemGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.06, 16);
    this.stemMesh = new THREE.Mesh(stemGeo, stemMat);
    this.stemMesh.position.set(0, 0.03, 0); // stem above seat
    this.group.add(this.stemMesh);

    // ─── valve head (disc/torus) — combustion chamber side ─
    const headGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.006, 24);
    this.headMesh = new THREE.Mesh(headGeo, stemMat);
    this.headMesh.position.set(0, -0.003, 0); // head below seat (in chamber)
    this.group.add(this.headMesh);

    // ─── valve spring (torus coils) — around stem ─
    const springGeo = new THREE.TorusGeometry(0.012, 0.002, 6, 24);
    this.springMesh = new THREE.Mesh(springGeo, springMat);
    this.springMesh.position.set(0, 0.045, 0);
    this.springMesh.rotation.x = Math.PI / 2;
    this.group.add(this.springMesh);

    // ─── valve lifter/follower (disc) — top of stem ─
    const lifterGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.008, 24);
    this.lifterMesh = new THREE.Mesh(lifterGeo, lifterMat);
    this.lifterMesh.position.set(0, 0.065, 0);
    this.group.add(this.lifterMesh);
  }

  /**
   * valve lift 설정 (크랭크 각도 기반).
   * lift = cam profile 에 기반, max lift ~0.012 m.
   */
  setLift(lift: number): void {
    // valve stem/head/lifter 를 lift 방향으로 이동
    const maxLift = 0.012;
    const clamped = Math.max(0, Math.min(maxLift, lift));
    if (this.stemMesh) this.stemMesh.position.y = 0.03 + clamped;
    if (this.headMesh) this.headMesh.position.y = -0.003 + clamped;
    if (this.lifterMesh) this.lifterMesh.position.y = 0.065 + clamped;
    // spring compress (scale) — visual
    if (this.springMesh) {
      this.springMesh.scale.y = 1 - clamped / maxLift * 0.3;
    }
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

  setHighlight(on: boolean): void {
    for (const mat of this.materials) {
      if (on) {
        mat.emissive.setHex(0x3b82f6);
        mat.emissiveIntensity = 0.4;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mat of this.materials) mat.dispose();
  }
}