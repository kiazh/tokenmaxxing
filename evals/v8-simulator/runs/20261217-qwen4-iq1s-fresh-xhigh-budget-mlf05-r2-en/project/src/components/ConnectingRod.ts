/**
 * ConnectingRod.ts
 * 커넥팅 로드: big end(크랭크핀 베어링), rod body, small end(피스톤핀).
 * 크랭크핀 ↔ 피스톤핀 을 정확히 연결. rod 길이 상수 유지.
 *
 * 그룹 로컬 원점 = big end (크랭크핀 중심), long axis = 로컬 +Y (small end 방향).
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CylinderInfo } from '../core/EngineKinematics';

export interface ConnectingRodOptions {
  color?: number;
}

export class ConnectingRod {
  readonly group: THREE.Group;
  readonly cylinder: CylinderInfo;
  private materials: THREE.MeshStandardMaterial[] = [];

  constructor(cyl: CylinderInfo, options: ConnectingRodOptions = {}) {
    this.cylinder = cyl;
    this.group = new THREE.Group();
    this.group.name = `ConRod_${cyl.id}`;

    const color = options.color ?? 0x9aa0a6; // steel rod

    const bodyMat = new THREE.MeshStandardMaterial({
      color, metalness: 0.85, roughness: 0.35,
    });
    this.materials.push(bodyMat);

    const bearingMat = new THREE.MeshStandardMaterial({
      color: 0x6b6e73, metalness: 0.9, roughness: 0.3,
    });
    this.materials.push(bearingMat);

    const L = ENGINE_SPEC.rodLength;

    // ─── big end bearing (크랭크핀 베어링) — torus at y=0 ─
    const bigBearingGeo = new THREE.TorusGeometry(
      ENGINE_SPEC.crankPinRadius + 0.004, 0.006, 12, 24,
    );
    const bigBearing = new THREE.Mesh(bigBearingGeo, bearingMat);
    bigBearing.position.set(0, 0, 0);
    bigBearing.rotation.x = Math.PI / 2; // torus XY plane → align with crank pin axis (Z)
    this.group.add(bigBearing);

    // big end cap (bearing cap bolts) — small box
    const capGeo = new THREE.BoxGeometry(0.03, 0.012, 0.018);
    const cap = new THREE.Mesh(capGeo, bearingMat);
    cap.position.set(0, 0.006, 0);
    this.group.add(cap);

    // ─── rod body — tapered box from y=0 to y=L ──
    // I-beam approximation: central web + flanges
    const rodBodyGeo = new THREE.BoxGeometry(0.014, L - 0.02, 0.010);
    const rodBody = new THREE.Mesh(rodBodyGeo, bodyMat);
    rodBody.position.set(0, L / 2, 0); // centered along Y
    this.group.add(rodBody);

    // flanges (side plates) — thin boxes
    const flangeGeo = new THREE.BoxGeometry(0.004, L - 0.02, 0.018);
    for (const x of [-0.009, 0.009]) {
      const flange = new THREE.Mesh(flangeGeo, bodyMat);
      flange.position.set(x, L / 2, 0);
      this.group.add(flange);
    }

    // ─── small end bearing (피스톤핀) — torus at y=L ─
    const smallBearingGeo = new THREE.TorusGeometry(0.008, 0.004, 12, 24);
    const smallBearing = new THREE.Mesh(smallBearingGeo, bearingMat);
    smallBearing.position.set(0, L, 0);
    smallBearing.rotation.x = Math.PI / 2;
    this.group.add(smallBearing);

    // small end pin bore (visual) — cylinder along Z
    const pinBoreGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.02, 16);
    const pinBore = new THREE.Mesh(pinBoreGeo, bearingMat);
    pinBore.position.set(0, L, 0);
    pinBore.rotation.z = Math.PI / 2;
    this.group.add(pinBore);
  }

  /** big end ↔ small end 연결: kinematics 결과 적용 */
  setKinematicEndpoints(bigEnd: THREE.Vector3, smallEnd: THREE.Vector3): void {
    const dir = smallEnd.clone().sub(bigEnd);
    const angle = Math.atan2(dir.y, dir.x);
    // 그룹을 big end 에 배치, 로컬 +Y 를 small end 방향으로 정렬
    this.group.position.copy(bigEnd);
    this.group.rotation.z = angle - Math.PI / 2;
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