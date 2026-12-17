import * as THREE from 'three';
import { EngineState } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 밸브 어셈블리 (실린더당 흡기밸브 1 + 배기밸브 1).
 * - 밸브 스템(stem), 밸브 헤드(head), 밸브 스프링(spring), 리테이너(retainer)
 * - 탭페트/팔로워(lifter/follower): 캠 로브-밸브 사이 전달 요소
 * - 밸브 리프트는 4스트로크 사이클 운동학 결과(getCylinderCycleState)를 그대로 적용
 *
 * 로컬 좌표계: +Y = 실린더 축 방향(헤드 쪽). 밸브는 열릴 때 -Y(피스톤 쪽)로 이동.
 */
export class ValveAssembly {
  readonly group: THREE.Group;
  private readonly state: EngineState;
  private readonly mats: MaterialLibrary;
  private readonly geos: GeometryLibrary;
  private readonly cylinderId: number;

  /** 밸브별 이동부 (스프링 리테이너 + 밸브 + 탭페트) */
  private readonly intakeMoving = new THREE.Group();
  private readonly exhaustMoving = new THREE.Group();

  /** 최대 밸브 리프트 (m) */
  private readonly maxLift = 0.012;

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary, cylinderId: number) {
    this.state = state;
    this.mats = mats;
    this.geos = geos;
    this.cylinderId = cylinderId;

    this.group = new THREE.Group();
    this.group.name = `valves-${cylinderId}`;

    this.buildValvePair('intake', +0.022, this.intakeMoving);
    this.buildValvePair('exhaust', -0.022, this.exhaustMoving);

    this.group.add(this.intakeMoving);
    this.group.add(this.exhaustMoving);
  }

  /**
   * 밸브 페어(흡기/배기) 생성.
   * @param side 'intake' | 'exhaust'
   * @param xOffset 로컬 X 방향 오프셋 (흡기/배기 분리)
   * @param movingGroup 이동부 그룹
   */
  private buildValvePair(side: 'intake' | 'exhaust', xOffset: number, movingGroup: THREE.Group): void {
    const g = this.geos.cylinder;
    const stemLen = 0.09;

    // 밸브 스템 (이동부)
    const stem = new THREE.Mesh(g, this.mats.valveStem);
    stem.scale.set(0.004, stemLen, 0.004);
    stem.position.set(xOffset, -stemLen / 2 + 0.01, 0);
    movingGroup.add(stem);

    // 밸브 헤드 (이동부): 원뿔형 + 디스크
    const head = new THREE.Mesh(this.geos.cone, this.mats.valveHead);
    head.scale.set(0.014, 0.012, 0.014);
    head.rotation.x = Math.PI; // 원뿔을 아래로 (헤드가 피스톤 쪽)
    head.position.set(xOffset, -stemLen / 2 + 0.005, 0);
    movingGroup.add(head);

    // 밸브 헤드 디스크 (플랫)
    const disc = new THREE.Mesh(g, this.mats.valveHead);
    disc.scale.set(0.014, 0.003, 0.014);
    disc.position.set(xOffset, -stemLen / 2 + 0.012, 0);
    movingGroup.add(disc);

    // 탭페트/팔로워 (이동부): 캠 로브 아래, 밸브 스템 위
    const tappet = new THREE.Mesh(g, this.mats.steelDark);
    tappet.scale.set(0.008, 0.014, 0.008);
    tappet.position.set(xOffset, stemLen / 2 + 0.005, 0);
    movingGroup.add(tappet);

    // 밸브 스프링 (정적, 압축 시 스케일 조정) — 리테이너는 이동부에 포함
    // 스프링 코일: 헬릭스 TubeGeometry
    const spring = this.createSpring(0.006, 0.05, 8);
    spring.position.set(xOffset, 0.01, 0);
    spring.name = `spring-${side}`;
    this.group.add(spring);

    // 스프링 리테이너 (이동부)
    const retainer = new THREE.Mesh(g, this.mats.steelDark);
    retainer.scale.set(0.01, 0.006, 0.01);
    retainer.position.set(xOffset, stemLen / 2 - 0.01, 0);
    movingGroup.add(retainer);

    // 밸브 가이드 (정적): 헤드 내부
    const guide = new THREE.Mesh(g, this.mats.bearingBronze);
    guide.scale.set(0.006, 0.03, 0.006);
    guide.position.set(xOffset, stemLen / 2 - 0.02, 0);
    this.group.add(guide);
  }

  /** 헬릭스 스프링 생성 (TubeGeometry) */
  private createSpring(radius: number, height: number, coils: number): THREE.Mesh {
    const points: THREE.Vector3[] = [];
    const segments = coils * 12;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * coils * Math.PI * 2;
      points.push(new THREE.Vector3(
        radius * Math.cos(angle),
        t * height,
        radius * Math.sin(angle),
      ));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, segments, 0.0015, 6, false);
    return new THREE.Mesh(tubeGeo, this.mats.spring);
  }

  /** 밸브 어셈블리를 실린더 헤드 내 위치로 배치 */
  positionInEngine(): void {
    const cyl = this.state.getCylinder(this.cylinderId);
    // 실린더 축 방향으로 헤드 위치 (크랭크 중심에서 거리)
    const headDist = 0.16;
    const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
    this.group.position.copy(axis).multiplyScalar(headDist);

    // 실린더 축 방향으로 정렬 (로컬 +Y = u)
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  }

  /** 매 프레임: 4스트로크 사이클에 따른 밸브 리프트 적용 */
  update(): void {
    const cycleState = this.state.getCylinderStates()[this.cylinderId - 1];
    if (!cycleState) return;

    // 흡기밸브: 열릴 때 -Y(피스톤 쪽)로 이동
    this.intakeMoving.position.y = -cycleState.intakeLift * this.maxLift;
    // 배기밸브
    this.exhaustMoving.position.y = -cycleState.exhaustLift * this.maxLift;

    // 스프링 압축 시각화: 리프트가 클수록 짧아짐 (스케일 조정)
    this.group.traverse((obj: THREE.Object3D) => {
      if (obj.name.startsWith('spring-intake')) {
        obj.scale.y = 1 - cycleState.intakeLift * 0.3;
      } else if (obj.name.startsWith('spring-exhaust')) {
        obj.scale.y = 1 - cycleState.exhaustLift * 0.3;
      }
    });
  }

  setHighlight(on: boolean): void {
    this.group.traverse((obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.emissive.setHex(on ? 0x3a2a08 : 0x000000);
        obj.material.emissiveIntensity = on ? 0.7 : 0;
      }
    });
  }

  setOpacity(opacity: number): void {
    this.group.traverse((obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.transparent = opacity < 1;
        obj.material.opacity = opacity;
      }
    });
  }
}