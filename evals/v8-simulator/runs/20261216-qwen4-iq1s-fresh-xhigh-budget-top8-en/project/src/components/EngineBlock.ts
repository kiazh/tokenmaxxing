import * as THREE from 'three';
import { EngineState, DEG } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 엔진 블록 (V8 크로스플레인).
 * - 알루미늄 합금 머티리얼
 * - 좌우 뱅크 ±45° 경사, 8개 실린더 보어(라이너)
 * - 실린더 헤드 2개, 크랭크 케이스, 오일 팬, 밸브 커버 2개
 * - 흡기 매니폴드, 배기 매니폴드
 * - 불투명도 제어 및 컷어웨이(클리핑) 지원
 *
 * 좌표계: Y = 크랭크축(종축), X = 좌우(뱅크 방향), Z = 전후.
 */
export class EngineBlock {
  readonly group: THREE.Group;
  /** 실린더 헤드 + 밸브 커버 서브그룹 (개별 가시성 제어용) */
  readonly headGroup: THREE.Group;
  readonly blockMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly state: EngineState;
  private readonly mats: MaterialLibrary;
  private readonly geos: GeometryLibrary;

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary) {
    this.state = state;
    this.mats = mats;
    this.geos = geos;

    this.group = new THREE.Group();
    this.group.name = 'engine-block';
    this.headGroup = new THREE.Group();
    this.headGroup.name = 'cylinder-heads';
    this.group.add(this.headGroup);

    this.buildCrankcase();
    this.buildBankWalls();
    this.buildCylinderLiners();
    this.buildCylinderHeads();
    this.buildValveCovers();
    this.buildOilPan();
    this.buildIntakeManifold();
    this.buildExhaustManifold();

    // 블록 머티리얼 목록 (투명도 제어용)
    this.blockMaterials.push(this.mats.blockAluminum);
    this.blockMaterials.push(this.mats.blockAluminumDark);
    this.blockMaterials.push(this.mats.oilPan);
    this.blockMaterials.push(this.mats.valveCover);
    this.blockMaterials.push(this.mats.manifoldIron);
    this.blockMaterials.push(this.mats.exhaustManifold);
  }

  /** 크랭크 케이스 (하단 블록 본체) */
  private buildCrankcase(): void {
    const box = this.geos.box;
    const caseMesh = new THREE.Mesh(box, this.mats.blockAluminum);
    caseMesh.scale.set(0.22, 0.38, 0.16);
    caseMesh.position.set(0, 0, 0);
    caseMesh.castShadow = true;
    caseMesh.receiveShadow = true;
    this.group.add(caseMesh);

    // 크랭크 케이스 하단 (오일 팬과 연결)
    const lower = new THREE.Mesh(box, this.mats.blockAluminumDark);
    lower.scale.set(0.24, 0.04, 0.18);
    lower.position.set(0, -0.21, 0);
    this.group.add(lower);

    // 메인 베어링 캡 (크랭크 케이스 상단)
    for (const y of [-0.18, -0.09, 0, 0.09, 0.18]) {
      const cap = new THREE.Mesh(box, this.mats.blockAluminumDark);
      cap.scale.set(0.06, 0.03, 0.14);
      cap.position.set(0, y, 0);
      this.group.add(cap);

      // 캡 볼트
      for (const dx of [-0.02, 0.02]) {
        const bolt = new THREE.Mesh(this.geos.sphere, this.mats.bolt);
        bolt.scale.setScalar(0.005);
        bolt.position.set(dx, y + 0.018, 0.05);
        this.group.add(bolt);
      }
    }
  }

  /** 뱅크 벽 (V 형상 좌우 경사면) */
  private buildBankWalls(): void {
    const box = this.geos.box;
    for (const bank of [0, 1] as const) {
      const s = Math.sin(45 * DEG);
      const c = Math.cos(45 * DEG);
      const sign = bank === 0 ? -1 : 1;

      // 뱅크 외벽: 실린더 축 방향으로 경사진 평판
      const wall = new THREE.Mesh(box, this.mats.blockAluminum);
      wall.scale.set(0.03, 0.34, 0.15);
      wall.position.set(sign * 0.13 * s, 0.13 * c, 0);
      wall.rotation.z = sign * -45 * DEG;
      wall.castShadow = true;
      this.group.add(wall);

      // 뱅크 상단 플랜지 (헤드와 연결)
      const flange = new THREE.Mesh(box, this.mats.blockAluminumDark);
      flange.scale.set(0.1, 0.02, 0.15);
      flange.position.set(sign * 0.13 * s, 0.16 * c + 0.01, 0);
      flange.rotation.z = sign * -45 * DEG;
      this.group.add(flange);
    }
  }

  /** 실린더 라이너 8개 (보어 표현: 어두운 개구부 원통) */
  private buildCylinderLiners(): void {
    const g = this.geos.cylinder;
    const R = this.state.geometry.boreDiameter / 2;

    for (const cyl of this.state.cylinders) {
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      // 실린더 Y 위치 (크랭크핀 쌍 위치)
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];

      // 라이너: 보어 범위 [s=0.10, s=0.23] along axis
      const liner = new THREE.Mesh(g, this.mats.cylinderLiner);
      liner.scale.set(R, 0.14, R);
      liner.position.set(0, y, 0).add(axis.clone().multiplyScalar(0.165));
      liner.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      this.group.add(liner);

      // 보어 상단 링 (헤드 개구부)
      const ring = new THREE.Mesh(this.geos.torus, this.mats.blockAluminumDark);
      ring.scale.set(R + 0.004, R + 0.004, 0.006);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, y, 0).add(axis.clone().multiplyScalar(0.235));
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      this.group.add(ring);
    }
  }

  /** 실린더 헤드 2개 (뱅크당 1개) — headGroup에 추가 */
  private buildCylinderHeads(): void {
    const box = this.geos.box;
    for (const bank of [0, 1] as const) {
      const s = Math.sin(45 * DEG);
      const c = Math.cos(45 * DEG);
      const sign = bank === 0 ? -1 : 1;

      // 헤드: 실린더 축 방향으로 경사진 평판 (보어 상단)
      const head = new THREE.Mesh(box, this.mats.blockAluminum);
      head.scale.set(0.12, 0.06, 0.15);
      head.position.set(sign * 0.13 * s + sign * 0.03 * s, 0.19 * c, 0);
      head.rotation.z = sign * -45 * DEG;
      head.castShadow = true;
      this.headGroup.add(head);

      // 헤드 볼트
      for (let i = 0; i < 6; i++) {
        const bolt = new THREE.Mesh(this.geos.sphere, this.mats.bolt);
        bolt.scale.setScalar(0.005);
        bolt.position.set(
          sign * 0.13 * s + (i % 2 === 0 ? -0.04 : 0.04) * s,
          0.19 * c + 0.035 * c,
          (i < 3 ? -0.05 : 0.05),
        );
        this.headGroup.add(bolt);
      }
    }
  }

  /** 밸브 커버 2개 (헤드 위) — headGroup에 추가 */
  private buildValveCovers(): void {
    const box = this.geos.box;
    for (const bank of [0, 1] as const) {
      const s = Math.sin(45 * DEG);
      const c = Math.cos(45 * DEG);
      const sign = bank === 0 ? -1 : 1;

      const cover = new THREE.Mesh(box, this.mats.valveCover);
      cover.scale.set(0.1, 0.04, 0.13);
      cover.position.set(sign * 0.16 * s, 0.23 * c, 0);
      cover.rotation.z = sign * -45 * DEG;
      cover.castShadow = true;
      this.headGroup.add(cover);

      // 커버 볼트
      for (let i = 0; i < 4; i++) {
        const bolt = new THREE.Mesh(this.geos.sphere, this.mats.bolt);
        bolt.scale.setScalar(0.004);
        bolt.position.set(
          sign * 0.16 * s + (i % 2 === 0 ? -0.03 : 0.03) * s,
          0.25 * c,
          (i < 2 ? -0.04 : 0.04),
        );
        this.headGroup.add(bolt);
      }
    }
  }

  /** 오일 팬 */
  private buildOilPan(): void {
    const box = this.geos.box;
    const pan = new THREE.Mesh(box, this.mats.oilPan);
    pan.scale.set(0.24, 0.07, 0.18);
    pan.position.set(0, -0.26, 0);
    pan.castShadow = true;
    this.group.add(pan);

    // 오일 팬 드레인 플러그
    const plug = new THREE.Mesh(this.geos.cylinder, this.mats.bolt);
    plug.scale.set(0.008, 0.012, 0.008);
    plug.position.set(0.08, -0.3, 0.06);
    this.group.add(plug);

    // 오일 팬 볼트 패턴
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bolt = new THREE.Mesh(this.geos.sphere, this.mats.bolt);
      bolt.scale.setScalar(0.004);
      bolt.position.set(0.11 * Math.cos(a), -0.225, 0.08 * Math.sin(a));
      this.group.add(bolt);
    }
  }

  /** 흡기 매니폴드 (플럼 + 8개 러너) */
  private buildIntakeManifold(): void {
    const box = this.geos.box;
    const g = this.geos.cylinder;

    // 흡기 플럼 (상단 중앙, 실린더 헤드 사이)
    const plenum = new THREE.Mesh(box, this.mats.manifoldIron);
    plenum.scale.set(0.14, 0.05, 0.1);
    plenum.position.set(0, 0.28, 0.06);
    plenum.castShadow = true;
    this.group.add(plenum);

    // 러너: 플럼에서 각 실린더 흡기 포트까지 곡선 관
    for (const cyl of this.state.cylinders) {
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];
      const sign = cyl.bank === 0 ? -1 : 1;

      // 러너 시작점 (플럼 아래)
      const start = new THREE.Vector3(0, 0.26, 0.04);
      // 러너 끝점 (실린더 흡기 포트: 헤드 위, axis 방향으로)
      const end = new THREE.Vector3(0, y, 0).add(axis.clone().multiplyScalar(0.2)).add(new THREE.Vector3(sign * 0.02, 0, 0));

      // 곡선 관 (CatmullRom + TubeGeometry)
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.03, 0));
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.012, 8, false);
      const runner = new THREE.Mesh(tubeGeo, this.mats.manifoldIron);
      runner.castShadow = true;
      this.group.add(runner);
    }

    // 스로틀 바디 (플럼 앞단)
    const throttle = new THREE.Mesh(g, this.mats.steelDark);
    throttle.scale.set(0.03, 0.04, 0.03);
    throttle.position.set(0, 0.28, 0.12);
    this.group.add(throttle);
  }

  /** 배기 매니폴드 (헤더: 각 실린더에서 컬렉터로 합류) */
  private buildExhaustManifold(): void {
    const g = this.geos.cylinder;

    // 헤더 관: 각 실린더 배기 포트에서 후방 컬렉터로
    for (const cyl of this.state.cylinders) {
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];
      const sign = cyl.bank === 0 ? -1 : 1;

      // 배기 포트 시작점 (헤드 아래, axis 방향)
      const start = new THREE.Vector3(0, y, 0).add(axis.clone().multiplyScalar(0.18)).add(new THREE.Vector3(sign * 0.03, -0.02, 0));
      // 컬렉터 끝점 (엔진 후단 아래)
      const end = new THREE.Vector3(sign * 0.06, -0.1, -0.1);

      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.02, sign * 0.02));
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.014, 8, false);
      const header = new THREE.Mesh(tubeGeo, this.mats.exhaustManifold);
      header.castShadow = true;
      this.group.add(header);
    }

    // 컬렉터 (후단 배기 통)
    const collector = new THREE.Mesh(g, this.mats.exhaustManifold);
    collector.scale.set(0.04, 0.1, 0.04);
    collector.position.set(0, -0.12, -0.1);
    collector.rotation.x = Math.PI / 2;
    this.group.add(collector);

    // 배기 파이프 (컬렉터에서 후방으로)
    const pipe = new THREE.Mesh(g, this.mats.exhaustManifold);
    pipe.scale.set(0.03, 0.16, 0.03);
    pipe.position.set(0, -0.14, -0.18);
    pipe.rotation.x = Math.PI / 2;
    this.group.add(pipe);
  }

  /** 컷어웨이(클리핑 평면) 적용: z > 0 영역 절단 */
  applyClipping(plane: THREE.Plane | null): void {
    for (const m of this.blockMaterials) {
      m.clippingPlanes = plane ? [plane] : [];
      m.clipShadows = true;
      m.needsUpdate = true;
    }
  }

  /** 블록 투명도 설정 */
  setOpacity(opacity: number): void {
    for (const m of this.blockMaterials) {
      m.transparent = opacity < 1;
      m.opacity = opacity;
      m.depthWrite = opacity >= 0.95;
      m.needsUpdate = true;
    }
  }

  /** X-ray 모드: 블록 반투명 */
  setXray(on: boolean): void {
    this.setOpacity(on ? 0.25 : 1);
  }
}