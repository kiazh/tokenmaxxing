/**
 * Piston.ts
 * 각 실린드 피스톤: 헤드(crown), skirt, 링 groove, 링, pin.
 * slider-crank kinematics 에 따라 실린드 축을 따라 왕복 운동.
 *
 * 피스톤 그룹의 로컬 원점 = wrist pin 중심.
 * crown 은 +Y(축) 위, skirt 는 -Y(축) 아래.
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CylinderInfo } from '../core/EngineKinematics';

export interface PistonOptions {
  color?: number;
}

export class Piston {
  readonly group: THREE.Group;
  readonly cylinder: CylinderInfo;
  private materials: THREE.MeshStandardMaterial[] = [];
  private ringMeshes: THREE.Mesh[] = [];

  constructor(cyl: CylinderInfo, options: PistonOptions = {}) {
    this.cylinder = cyl;
    this.group = new THREE.Group();
    this.group.name = `Piston_${cyl.id}`;

    const color = options.color ?? 0xb8bec4; // aluminum piston

    // ─── 재질 ─────────────────────────────────────
    const bodyMat = new THREE.MeshStandardMaterial({
      color, metalness: 0.75, roughness: 0.35,
    });
    this.materials.push(bodyMat);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x4a4d52, metalness: 0.95, roughness: 0.3,
    });
    this.materials.push(ringMat);

    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x8a8d92, metalness: 0.9, roughness: 0.25,
    });
    this.materials.push(pinMat);

    // ─── 피스톤 헤드 (crown) — rounded cylinder ───
    const crownGeo = new THREE.CylinderGeometry(
      ENGINE_SPEC.boreRadius * 0.98, ENGINE_SPEC.boreRadius * 0.98,
      ENGINE_SPEC.pinToCrown, 32,
    );
    // slight dome: scale top
    const crown = new THREE.Mesh(crownGeo, bodyMat);
    crown.position.set(0, ENGINE_SPEC.pinToCrown / 2, 0);
    this.group.add(crown);

    // ─── 피스톤 skirt — cylinder below pin ───────
    const skirtGeo = new THREE.CylinderGeometry(
      ENGINE_SPEC.boreRadius * 0.98, ENGINE_SPEC.boreRadius * 0.98,
      ENGINE_SPEC.pinToSkirtBottom, 32,
    );
    const skirt = new THREE.Mesh(skirtGeo, bodyMat);
    skirt.position.set(0, -ENGINE_SPEC.pinToSkirtBottom / 2, 0);
    this.group.add(skirt);

    // ─── 링 groove (visual) — thin torus rings ───
    // 3 ring grooves: oil ring + 2 compression rings
    const grooveMat = new THREE.MeshStandardMaterial({
      color: 0x3a3d42, metalness: 0.9, roughness: 0.4,
    });
    this.materials.push(grooveMat);

    // ─── 피스톤 링 (rings) — torus geometry ──────
    const ringGeo = new THREE.TorusGeometry(
      ENGINE_SPEC.boreRadius * 0.98, 0.0025, 8, 32,
    );
    // rings positioned near the top of the skirt (compression rings)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      // position rings along the axis (Y), near crown area
      ring.position.set(0, ENGINE_SPEC.pinToCrown - 0.012 * i, 0);
      ring.rotation.x = Math.PI / 2; // torus in XY plane → align with axis
      this.ringMeshes.push(ring);
      this.group.add(ring);
    }

    // ─── 피스톤 pin — cylinder along Z (wrist pin) ─
    const pinGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 16);
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.rotation.z = Math.PI / 2; // align along Z (wrist pin axis)
    pin.position.set(0, 0, 0);
    this.group.add(pin);

    // ─── pin bosses (supporting the pin) ─────────
    const bossGeo = new THREE.BoxGeometry(0.012, 0.02, 0.028);
    for (const x of [-0.014, 0.014]) {
      const boss = new THREE.Mesh(bossGeo, bodyMat);
      boss.position.set(x, 0, 0);
      this.group.add(boss);
    }
  }

  /** 실린드 축을 따라 위치/방향 설정 (kinematics 결과 적용) */
  setKinematicPosition(pinCenter: THREE.Vector3, axisDir: THREE.Vector3): void {
    // 그룹을 pin 중심으로 이동
    this.group.position.copy(pinCenter);
    // 그룹을 실린드 축 방향으로 정렬: 로컬 +Y 를 축 방향에 맞춤
    // (축은 XY 평면 내; Z 는 크랭크축 방향)
    const angle = Math.atan2(axisDir.y, axisDir.x);
    this.group.rotation.z = angle - Math.PI / 2; // 로컬 +Y → 축 방향
  }

  /** 재질 목록 */
  getMaterials(): THREE.Material[] {
    return this.materials;
  }

  /** opacity/xray 설정 */
  setOpacity(opacity: number, transparent = true): void {
    for (const mat of this.materials) {
      mat.opacity = opacity;
      mat.transparent = transparent && opacity < 1;
      mat.needsUpdate = true;
    }
  }

  /** cylinder focus 하이라이트 */
  setHighlight(on: boolean): void {
    for (const mat of this.materials) {
      if (on) {
        // emissive 로 하이라이트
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