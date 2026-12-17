import * as THREE from 'three';
import { CylinderGeometry } from '../core/EngineConstants';
import { StrokePhase } from '../core/FourStrokeCycle';

/**
 * 연소 시각 효과 (각 실린더의 스톤별 기체 흐름).
 *
 * - 인테이크: 파란색 반투명 입자 유입.
 * - 컴프레션: 혼합기 압축 시각 효과.
 * - 파워: 빨강/주황 연소 효과.
 * - 익조: 회색/주황 입자 방출.
 *
 * 각 실린더당 소수(5~8)의 반투명 구(공유 geometry/material) -> draw call 최적화.
 * 스톤에 따라 머티리얼 색/투명도 변경. Ignition은 컴프레션 TDC에서.
 */
export class CombustionEffect {
  readonly group: THREE.Group;
  private readonly particleGroups: Map<number, THREE.Group> = new Map();
  private readonly sharedGeo: THREE.SphereGeometry;
  private readonly strokeMats: Map<StrokePhase, THREE.MeshBasicMaterial>;

  constructor(cylinders: CylinderGeometry[]) {
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffects';

    // 공유 geometry (성능: 재사용)
    this.sharedGeo = new THREE.SphereGeometry(0.014, 8, 6);

    // 스톤별 머티리얼 (파란/주황/빨강/회색)
    this.strokeMats = new Map<StrokePhase, THREE.MeshBasicMaterial>([
      ['intake', new THREE.MeshBasicMaterial({ color: 0x4a90d9, transparent: true, opacity: 0.55 })],
      ['compression', new THREE.MeshBasicMaterial({ color: 0x8fb8d6, transparent: true, opacity: 0.45 })],
      ['power', new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.75 })],
      ['exhaust', new THREE.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true, opacity: 0.45 })],
    ]);

    // 각 실린더당 입자 그룹 생성 ( combustion chamber near TDC )
    cylinders.forEach((cyl) => {
      const g = new THREE.Group();
      g.name = `Combustion_${cyl.number}`;

      // 실린더 축 위 TDC 부근에 입자 배치 (헤드 안, chamber)
      const u = new THREE.Vector3(cyl.axis.x, cyl.axis.y, cyl.axis.z).normalize();
      const ref = new THREE.Vector3(cyl.axisRef.x, cyl.axisRef.y, cyl.axisRef.z);

      // chamber 위치: TDC 위 (헤드 안), 축선 상
      const chamberPos = ref.clone().add(u.clone().multiplyScalar(0.12));

      // 소수 입자 (5개) — chamber 부근에 산포
      for (let i = 0; i < 5; i++) {
        const mesh = new THREE.Mesh(this.sharedGeo, this.strokeMats.get('intake')!);
        const offset = new THREE.Vector3(
          (Math.random() - 0.5) * 0.03,
          (Math.random() - 0.5) * 0.03,
          (Math.random() - 0.5) * 0.03,
        );
        mesh.position.copy(chamberPos).add(offset);
        g.add(mesh);
      }

      this.particleGroups.set(cyl.number, g);
      this.group.add(g);
    });
  }

  /**
   * 실린더 스톤에 따라 입자 머티리얼 변경.
   * @param stroke 현재 스톤
   * @param cylinderNumber 실린더 번호 (1..8)
   */
  setStroke(stroke: StrokePhase, cylinderNumber: number): void {
    const g = this.particleGroups.get(cylinderNumber);
    if (!g) return;
    const mat = this.strokeMats.get(stroke);
    if (!mat) return;
    g.children.forEach((child) => {
      const mesh = child as THREE.Mesh;
      mesh.material = mat;
    });
  }

  /** 모든 실린더에 스톤 적용 */
  applyAllStates(states: Array<{ cylinder: number; stroke: StrokePhase }>): void {
    states.forEach((s) => this.setStroke(s.stroke, s.cylinder));
  }

  dispose(): void {
    this.sharedGeo.dispose();
    this.strokeMats.forEach((m) => m.dispose());
  }
}