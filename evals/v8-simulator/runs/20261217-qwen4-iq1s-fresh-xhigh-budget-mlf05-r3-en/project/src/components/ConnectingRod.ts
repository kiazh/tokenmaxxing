import * as THREE from 'three';
import { CylinderGeometry, ROD_LENGTH_M } from '../core/EngineConstants';
import { EngineMaterials } from './Materials';

/**
 * 커맨드 로브 부품 (big end, small end, rod body, bearing section).
 *
 * 그룹은 big end(크랭크핀) 중심에 위치, 로컬 Y는 small end(피스톤핀) 방향으로 정렬.
 * rodLength = L (중심-중심) 이므로 small end는 로컬 +Y·L에 정확히 위치.
 * 로브는 rigid -> 길이 상수 유지, 크랭크핀-피스톤핀 선을 따라 회전.
 */
export class ConnectingRod {
  readonly group: THREE.Group;

  constructor(
    private readonly cyl: CylinderGeometry,
    private readonly materials: EngineMaterials,
  ) {
    this.group = new THREE.Group();
    this.group.name = `ConRod_${cyl.number}`;

    const bigEndR = 0.028; // big end 반지름 (크랭크핀 hole)
    const smallEndR = 0.014; // small end 반지름 (피스톤핀 hole)

    // --- Big End (크랭크핀 주위 링, bearing section 포함) ---
    const bigEndGeo = new THREE.CylinderGeometry(bigEndR, bigEndR, 0.022, 32);
    const bigEnd = new THREE.Mesh(bigEndGeo, materials.rodSteel);
    bigEnd.position.y = 0; // 로컬 원점 (big end 중심)
    bigEnd.rotation.x = Math.PI / 2; // 축을 로컬 Z로 (크랭크핀 축과 수직... hmm)
    bigEnd.castShadow = true;
    this.group.add(bigEnd);

    // bearing section (big end 안, 크랭크핀 hole)
    const bearingGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.024, 24);
    const bearing = new THREE.Mesh(bearingGeo, materials.darkSteel);
    bearing.position.y = 0;
    bearing.rotation.x = Math.PI / 2;
    this.group.add(bearing);

    // --- Rod Body (I-beam 형상, 0 -> L) ---
    // 간략화: 길쭉한 원통 + 플랫 (I-beam 시각적)
    const bodyGeo = new THREE.CylinderGeometry(0.012, 0.016, ROD_LENGTH_M - 0.03, 16);
    const body = new THREE.Mesh(bodyGeo, materials.rodSteel);
    body.position.y = ROD_LENGTH_M / 2; // 0과 L 사이
    body.castShadow = true;
    this.group.add(body);

    // I-beam 플랫 (양면)
    const flangeGeo = new THREE.BoxGeometry(0.03, ROD_LENGTH_M - 0.05, 0.006);
    for (let i = 0; i < 2; i++) {
      const flange = new THREE.Mesh(flangeGeo, materials.rodSteel);
      flange.position.set(0, ROD_LENGTH_M / 2, (i - 0.5) * 0.018);
      this.group.add(flange);
    }

    // --- Small End (피스톤핀 주위 링) ---
    const smallEndGeo = new THREE.CylinderGeometry(smallEndR, smallEndR, 0.018, 24);
    const smallEnd = new THREE.Mesh(smallEndGeo, materials.rodSteel);
    smallEnd.position.y = ROD_LENGTH_M; // 로컬 +Y·L (small end 중심)
    smallEnd.rotation.x = Math.PI / 2;
    smallEnd.castShadow = true;
    this.group.add(smallEnd);

    // small end bearing (피스톤핀 hole)
    const pinBearingGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.02, 16);
    const pinBearing = new THREE.Mesh(pinBearingGeo, materials.darkSteel);
    pinBearing.position.y = ROD_LENGTH_M;
    pinBearing.rotation.x = Math.PI / 2;
    this.group.add(pinBearing);
  }

  /**
   * 로브 상태 적용: 그룹 위치 = 크랭크핀 q, 로컬 Y = 피스톤핀 p 방향.
   * @param crankPinCenter 크랭크핀 중심 (q)
   * @param pistonPinCenter 피스톤핀 중심 (p)
   */
  update(crankPinCenter: { x: number; y: number; z: number }, pistonPinCenter: { x: number; y: number; z: number }): void {
    const q = new THREE.Vector3(crankPinCenter.x, crankPinCenter.y, crankPinCenter.z);
    const p = new THREE.Vector3(pistonPinCenter.x, pistonPinCenter.y, pistonPinCenter.z);

    // 그룹 위치 = q (big end 중심)
    this.group.position.copy(q);

    // 로컬 Y를 p->q 방향... actually q->p 방향으로 정렬
    const dir = p.clone().sub(q).normalize();
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }

  getCylinderNumber(): number {
    return this.cyl.number;
  }
}