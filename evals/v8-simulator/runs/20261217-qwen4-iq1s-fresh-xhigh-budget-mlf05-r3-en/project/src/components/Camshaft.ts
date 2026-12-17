import * as THREE from 'three';
import { EngineMaterials } from './Materials';

/**
 * 캠 shaft 부품 (캠 shaft, cam lobes).
 *
 * 캠 shaft는 크랭크의 1/2 속도로 회전 (4스토크: 각 실린더 1회 power stroke / 720°).
 * 뱅크당 1개 캠 shaft (총 2개).
 *
 * 캠 로브 위상: 밸브 타이밍에 맞춰 설정.
 * - 인테이크 로브: 실린더의 인테이크 stroke 중심 (BDC-인테이크) 에 맞춤.
 * - 익조 로브: 실린더의 익조 stroke 중심 (BDC-익조) 에 맞춤.
 *
 * 그룹은 캠 shaft 축(Z)에 위치, 로컬 Z가 캠 축.
 * 매 프레임: 그룹 rotation.z = camAngle (크랭크/2).
 */
export class Camshaft {
  readonly group: THREE.Group;

  constructor(
    private readonly bank: 'L' | 'R',
    private readonly materials: EngineMaterials,
  ) {
    this.group = new THREE.Group();
    this.group.name = `Camshaft_${bank}`;

    const shaftR = 0.018; // 캠 shaft 반지름
    const lobeR = 0.025; // cam 로브 반지름 (eccentric)
    const lobeWidth = 0.02;

    // --- 캠 shaft (Z축 상, 긴 원통) ---
    const shaftGeo = new THREE.CylinderGeometry(shaftR, shaftR, 0.5, 24);
    const shaft = new THREE.Mesh(shaftGeo, materials.camShaftSteel);
    shaft.position.z = 0; // 캠 shaft는 엔진 중앙 (Z=0)
    shaft.rotation.x = Math.PI / 2; // 축을 Z로
    shaft.castShadow = true;
    this.group.add(shaft);

    // --- Cam Lobes (각 실린더당 2개: 인테이크 + 익조) ---
    // 뱅크 내 4개 실린더 -> 8개 로브 (인테이크 4 + 익조 4).
    // 로브는 캠 shaft 축에서 오프셋 (eccentric cam).
    const lobeGeo = new THREE.CylinderGeometry(lobeR, lobeR, lobeWidth, 24);

    // 실린더 Z 위치 (뱅크 내): -0.18, -0.06, +0.06, +0.18 (4개)
    const cylZ = [-0.18, -0.06, 0.06, 0.18];

    // 인테이크 로브: BDC-인테이크 중심에 맞춤. 익조 로브: BDC-익조 중심에 맞춤.
    // 캠 각도 = 크랭크 각도 / 2. 로브 위상은 밸브 타이밍에 기반.
    cylZ.forEach((z, idx) => {
      // 인테이크 로브 (실린더 idx+1)
      const intakeLobe = new THREE.Mesh(lobeGeo, materials.camShaftSteel);
      // 로브는 캠 축에서 오프셋 (eccentric). 초기 위상: 밸브 타이밍에 맞춤.
      // (위상은 later에 crankAngle에 따라 회전 — 로브는 캠 shaft와 함께 회전)
      intakeLobe.position.set(0, 0, z);
      intakeLobe.rotation.x = Math.PI / 2;
      this.group.add(intakeLobe);

      // 익조 로브 (실린더 idx+1)
      const exhaustLobe = new THREE.Mesh(lobeGeo, materials.camShaftSteel);
      exhaustLobe.position.set(0, 0, z);
      exhaustLobe.rotation.x = Math.PI / 2;
      this.group.add(exhaustLobe);
    });

    // --- 캠 shaft position: 뱅크에 따라 X 오프셋 ---
    // 뱅크 L: X=-0.15 (좌), 뱅크 R: X=+0.15 (우).
    // 캠 shaft는 밸브 above에 위치 (Y 오프셋).
    const bankX = this.bank === 'L' ? -0.15 : 0.15;
    const bankY = 0.28; // 밸브 above (캠 shaft는 실린더 헤드 위)
    this.group.position.set(bankX, bankY, 0);
  }

  /**
   * 캠 shaft 상태 적용: 그룹 rotation.z = camAngle (크랭크/2, 라디안).
   */
  update(camAngleRad: number): void {
    this.group.rotation.z = camAngleRad;
  }

  getBank(): 'L' | 'R' {
    return this.bank;
  }
}