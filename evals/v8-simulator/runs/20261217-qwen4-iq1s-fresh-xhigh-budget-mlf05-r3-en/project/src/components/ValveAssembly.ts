import * as THREE from 'three';
import { CylinderGeometry, MAX_VALVE_LIFT_M } from '../core/EngineConstants';
import { EngineMaterials } from './Materials';

/**
 * 밸브 assembly 부품 (intake valve, exhaust valve, valve spring, valve lifer/tappet).
 *
 * 각 실린더당 1개 인테이크 + 1개 익조 밸브 (총 16개).
 *
 * 밸브 motion: 캠 로브 -> lifer(tappet) -> valve stem.
 * 밸브 리프트는 FourStrokeCycle의 밸브 타이밍(kinematics)에서 계산.
 *
 * 밸브 geometry: 스템(긴 원통), 헤드(원뿔형/디스크), 스프링(코일), lifer(작은 원통).
 *
 * 그룹 로컬 Y = 밸브 스템 축 (수직, 실린더 헤드에서 아래로).
 * 매 프레임: 밸브 stem position.y = -lift (열릴 때 아래로 내려가... actually 열릴 때 위로).
 *
 * Hmm — let me reconsider: 밸브는 헤드에서 아래로 향함 (연소 chamber 안으로).
 * 밸브가 열릴 때 스템이 위로 올라감 (헤드 above로).
 * lift = 0 (닫힘) -> stem이 헤드에 seating.
 * lift > 0 (열림) -> stem이 위로 올라감.
 */
export class ValveAssembly {
  readonly group: THREE.Group;
  readonly intakeValveGroup: THREE.Group;
  readonly exhaustValveGroup: THREE.Group;

  constructor(
    private readonly cyl: CylinderGeometry,
    private readonly materials: EngineMaterials,
  ) {
    this.group = new THREE.Group();
    this.group.name = `Valves_${cyl.number}`;

    const valveStemR = 0.005; // 스템 반지름
    const valveHeadR = 0.022; // 헤드 반지름 (인테이크/익조)
    const stemLength = 0.12; // 스템 길이

    // --- 인테이크 밸브 (X=-0.06, Y 오프셋) ---
    this.intakeValveGroup = new THREE.Group();
    this.intakeValveGroup.name = `IntakeValve_${cyl.number}`;
    const intakeStemGeo = new THREE.CylinderGeometry(valveStemR, valveStemR, stemLength, 16);
    const intakeStem = new THREE.Mesh(intakeStemGeo, materials.valveSteel);
    intakeStem.position.y = -stemLength / 2; // 스템이 아래로 (헤드에서 chamber으로)
    this.intakeValveGroup.add(intakeStem);

    const intakeHeadGeo = new THREE.ConeGeometry(valveHeadR, 0.015, 24);
    const intakeHead = new THREE.Mesh(intakeHeadGeo, materials.valveSteel);
    intakeHead.position.y = -stemLength; // 헤드 (아래 끝, chamber 방향)
    intakeHead.rotation.x = Math.PI; // 원뿔이 아래로 (헤드 형상)
    this.intakeValveGroup.add(intakeHead);

    // spring (코일, 스템 주위)
    const springGeo = new THREE.TorusKnotGeometry(0.012, 0.003, 64, 8, 2, 5);
    const spring = new THREE.Mesh(springGeo, materials.springSteel);
    spring.position.y = -stemLength * 0.3;
    this.intakeValveGroup.add(spring);

    // lifer/tappet (작은 원통, 스템 위)
    const tappetGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.02, 16);
    const tappet = new THREE.Mesh(tappetGeo, materials.darkSteel);
    tappet.position.y = stemLength * 0.3; // 스템 위 (캠 로브와 접촉)
    this.intakeValveGroup.add(tappet);

    this.group.add(this.intakeValveGroup);

    // --- 익조 밸브 (X=+0.06, Y 오프셋) ---
    this.exhaustValveGroup = new THREE.Group();
    this.exhaustValveGroup.name = `ExhaustValve_${cyl.number}`;
    const exhaustStemGeo = new THREE.CylinderGeometry(valveStemR, valveStemR, stemLength, 16);
    const exhaustStem = new THREE.Mesh(exhaustStemGeo, materials.valveSteel);
    exhaustStem.position.y = -stemLength / 2;
    this.exhaustValveGroup.add(exhaustStem);

    const exhaustHeadGeo = new THREE.ConeGeometry(valveHeadR, 0.015, 24);
    const exhaustHead = new THREE.Mesh(exhaustHeadGeo, materials.valveSteel);
    exhaustHead.position.y = -stemLength;
    exhaustHead.rotation.x = Math.PI;
    this.exhaustValveGroup.add(exhaustHead);

    const spring2Geo = springGeo;
    const spring2 = new THREE.Mesh(spring2Geo, materials.springSteel);
    spring2.position.y = -stemLength * 0.3;
    this.exhaustValveGroup.add(spring2);

    const tappet2Geo = tappetGeo;
    const tappet2 = new THREE.Mesh(tappet2Geo, materials.darkSteel);
    tappet2.position.y = stemLength * 0.3;
    this.exhaustValveGroup.add(tappet2);

    this.group.add(this.exhaustValveGroup);

    // --- 그룹 position: 실린더 헤드 위 (Y 오프셋, X 오프셋) ---
    // 인테이크/익조는 실린더 축에 수직 (X 오프셋).
    const bankX = this.cyl.bank === 'L' ? -0.12 : 0.12;
    const headY = 0.3; // 헤드 위 (밸브는 실린더 헤드에서)
    this.group.position.set(bankX, headY, this.cyl.zCenter);
  }

  /**
   * 밸브 상태 적용: 밸브 리프트에 따라 stem position.y 오프셋.
   * @param intakeLift 인테이크 밸브 리프트 (미터)
   * @param exhaustLift 익조 밸브 리프트 (미터)
   */
  update(intakeLift: number, exhaustLift: number): void {
    // 밸브가 열릴 때 스템이 위로 올라감 (헤드 above로).
    // lift > 0 -> stem position.y += lift (위로).
    this.intakeValveGroup.position.y = intakeLift;
    this.exhaustValveGroup.position.y = exhaustLift;
  }

  getCylinderNumber(): number {
    return this.cyl.number;
  }
}