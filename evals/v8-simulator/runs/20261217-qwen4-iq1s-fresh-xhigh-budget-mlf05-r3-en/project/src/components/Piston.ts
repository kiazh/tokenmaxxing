import * as THREE from 'three';
import { CylinderGeometry, PISTON_HEIGHT_M, PISTON_SKIRT_LENGTH_M, CYLINDER_BORE_M } from '../core/EngineConstants';
import { EngineMaterials } from './Materials';

/**
 * 피스톤 부품 (헤드, 스커트, 링 홈, 링, 피스톤 핀).
 * 각 부품은 독립 Object3D 그룹.
 *
 * 그룹 로컬 Y = 실린더 축 u. 피스톤 핀 중심 = p0 + s·u (s는 kinematics).
 * 헤드는 핀 위(+Y), 스커트는 아래(-Y).
 */
export class Piston {
  readonly group: THREE.Group;
  private readonly pinCenterLocal = new THREE.Vector3();

  constructor(
    private readonly cyl: CylinderGeometry,
    private readonly materials: EngineMaterials,
  ) {
    this.group = new THREE.Group();
    this.group.name = `Piston_${cyl.number}`;

    const boreR = CYLINDER_BORE_M / 2 - 0.0015; // 실린더 간격 (클리어런스)

    // --- 피스톤 헤드 (상단, 디스크형) ---
    const headGeo = new THREE.CylinderGeometry(boreR, boreR, PISTON_HEIGHT_M * 0.6, 32);
    const head = new THREE.Mesh(headGeo, materials.pistonAluminum);
    head.position.y = PISTON_HEIGHT_M * 0.35; // 핀 위
    head.castShadow = true;
    this.group.add(head);

    // --- 피스톤 스커트 (하단) ---
    const skirtGeo = new THREE.CylinderGeometry(boreR, boreR, PISTON_SKIRT_LENGTH_M, 32);
    const skirt = new THREE.Mesh(skirtGeo, materials.pistonAluminum);
    skirt.position.y = -PISTON_SKIRT_LENGTH_M * 0.4; // 핀 아래
    skirt.castShadow = true;
    this.group.add(skirt);

    // --- 링 홈 (3개, 어두운 groove) ---
    const grooveGeo = new THREE.CylinderGeometry(boreR + 0.0005, boreR + 0.0005, 0.004, 32);
    for (let i = 0; i < 3; i++) {
      const groove = new THREE.Mesh(grooveGeo, materials.ringGroove);
      groove.position.y = PISTON_HEIGHT_M * 0.15 - i * 0.012;
      this.group.add(groove);
    }

    // --- 피스톤 링 (3개, 금속) ---
    const ringGeo = new THREE.TorusGeometry(boreR + 0.001, 0.0025, 8, 32);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(ringGeo, materials.crankSteel);
      ring.position.y = PISTON_HEIGHT_M * 0.12 - i * 0.012;
      ring.rotation.x = Math.PI / 2; // 수평 (축 Y와 수직)
      this.group.add(ring);
    }

    // --- 피스톤 핀 (작은 원통, 로브 스몰 엔드와 연결) ---
    const pinGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 16);
    const pin = new THREE.Mesh(pinGeo, materials.darkSteel);
    pin.rotation.z = Math.PI / 2; // 로컬 X 축 (수평, 축 Y에 수직)
    pin.position.y = 0; // 핀 중심
    this.group.add(pin);

    // --- 그룹 orientation: 로컬 Y를 실린더 축 u에 정렬 ---
    const u = new THREE.Vector3(cyl.axis.x, cyl.axis.y, cyl.axis.z).normalize();
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), u);

    // 핀 중심 로컬 위치 (0,0,0) — 그룹이 핀 중심에 위치
    this.pinCenterLocal.set(0, 0, 0);
  }

  /**
   * 피스톤 상태 적용: 그룹 위치 = p0 + s·u.
   * @param axialPosition 축선 위 위치 s (미터)
   */
  update(axialPosition: number): void {
    const u = new THREE.Vector3(this.cyl.axis.x, this.cyl.axis.y, this.cyl.axis.z).normalize();
    const ref = new THREE.Vector3(this.cyl.axisRef.x, this.cyl.axisRef.y, this.cyl.axisRef.z);
    const pos = ref.clone().add(u.clone().multiplyScalar(axialPosition));
    this.group.position.copy(pos);
  }

  /** 실린더 번호 */
  getCylinderNumber(): number {
    return this.cyl.number;
  }
}