import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY, cylinderAxisUnit } from '../core/EngineParams';

/**
 * 밸브 어셈블리 — 각 실린더별 인테이크/익조 밸브 (총 16개).
 *
 * Spec §4.E — "밸브 motion":
 *   - 인테이크 밸브 / 익조 밸브
 *   - 밸브 스프링 (valve springs)
 *   - 밸브 리프트/팔로워 (valve lifters or followers)
 *
 * 밸브는 4-스트로크 사이클에 따라 열림/닫힘 — 캠 shaft(1/2 크랭크 속도)와
 * 연결됨. 밸브 리프트 = 운동학 계산 결과에 기반 (임의 보간 없음).
 *
 * Geometry approach: 각 밸브는 cylinder axis(u_i) 방향으로 align된
 * valve stem + head + spring + lifter로 build. 밸브 리프트 = u_i direction
 * offset (valve가 열리면 u_i direction으로 move).
 */
export class ValveAssembly {
  readonly group: THREE.Group;

  private stemMaterial: THREE.MeshStandardMaterial;
  private headMaterial: THREE.MeshStandardMaterial;
  private springMaterial: THREE.MeshStandardMaterial;
  private lifterMaterial: THREE.MeshStandardMaterial;

  /** 각 밸브 mesh 참조 (업데이트) */
  private valves: Record<string, THREE.Object3D[]> = {};

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'ValveAssembly';

    // 재질 — steel ( metallic PBR )
    this.stemMaterial = new THREE.MeshStandardMaterial({
      color: 0x9aa0ac, metalness: 0.9, roughness: 0.3,
    });
    this.headMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8f99, metalness: 0.85, roughness: 0.4,
    });
    this.springMaterial = new THREE.MeshStandardMaterial({
      color: 0x70747c, metalness: 0.8, roughness: 0.5,
    });
    this.lifterMaterial = new THREE.MeshStandardMaterial({
      color: 0x6a6e76, metalness: 0.85, roughness: 0.4,
    });

    this.buildValves(geometry);
  }

  /** 밸브 geometry build — 각 실린더별 인테이크/익조 */
  private buildValves(g: EngineGeometry): void {
    const stemDiameter = g.valveStemDiameter; // 0.008 m
    const headDiameter = g.valveHeadDiameter; // 0.03 m

    for (let cyl = 1; cyl <= 8; cyl++) {
      const idx = cyl - 1; // 0-7
      const axis = cylinderAxisUnit(g, idx); // cylinder axis u_i
      const z = [-1.5, -0.5, 0.5, 1.5][Math.floor(idx / 2)] * g.cylinderSpacing;

      // 밸브 위치 — cylinder head area (deck height 상단)
      const valveBase = new THREE.Vector3().copy(axis).multiplyScalar(0.18 + 0.055); // deck + head

      // 인테이크 밸브 (intake) — 뱅크 A side (+X) 또는 뱅크 B side (-X)
      const intakeValveGroup = new THREE.Group();
      intakeValveGroup.name = `IntakeValve_${cyl}`;

      // 밸브 stem — cylinder axis(u_i) direction
      const stemGeo = new THREE.CylinderGeometry(stemDiameter / 2, stemDiameter / 2, 0.06, 16);
      const stemMesh = new THREE.Mesh(stemGeo, this.stemMaterial);
      stemMesh.position.set(0, 0.03, 0); // stem (위쪽)
      stemMesh.castShadow = true;
      intakeValveGroup.add(stemMesh);

      // 밸브 head — stem 하단 (연료/공기 mixture를 통과)
      const headGeo = new THREE.CylinderGeometry(headDiameter / 2, headDiameter / 2, 0.008, 24);
      const headMesh = new THREE.Mesh(headGeo, this.headMaterial);
      headMesh.position.set(0, -0.004, 0); // head (아래쪽)
      headMesh.castShadow = true;
      intakeValveGroup.add(headMesh);

      // 밸브 spring — stem 주위 (coils)
      const springGeo = new THREE.TorusKnotGeometry(0.006, 0.0015, 64, 8, 2, 3);
      const springMesh = new THREE.Mesh(springGeo, this.springMaterial);
      springMesh.position.set(0, 0.02, 0); // spring (stem 주위)
      springMesh.rotation.x = Math.PI / 2;
      springMesh.castShadow = true;
      intakeValveGroup.add(springMesh);

      // 밸브 lifter/follower — stem 하단 (cam에서 motion 전달)
      const lifterGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.02, 16);
      const lifterMesh = new THREE.Mesh(lifterGeo, this.lifterMaterial);
      lifterMesh.position.set(0, -0.02, 0); // lifter (아래쪽)
      lifterMesh.castShadow = true;
      intakeValveGroup.add(lifterMesh);

      // 밸브 group을 cylinder axis(u_i) 방향으로 orient + position
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      intakeValveGroup.quaternion.copy(quat);
      intakeValveGroup.position.copy(valveBase).add(new THREE.Vector3(0.02, 0, z)); // lateral 오프셋

      this.valves[`intake_${cyl}`] = [intakeValveGroup];
      this.group.add(intakeValveGroup);

      // 익조 밸브 (exhaust) — 다른 side
      const exhaustValveGroup = new THREE.Group();
      exhaustValveGroup.name = `ExhaustValve_${cyl}`;

      const eStemGeo = new THREE.CylinderGeometry(stemDiameter / 2, stemDiameter / 2, 0.06, 16);
      const eStemMesh = new THREE.Mesh(eStemGeo, this.stemMaterial);
      eStemMesh.position.set(0, 0.03, 0);
      eStemMesh.castShadow = true;
      exhaustValveGroup.add(eStemMesh);

      const eHeadGeo = new THREE.CylinderGeometry(headDiameter / 2, headDiameter / 2, 0.008, 24);
      const eHeadMesh = new THREE.Mesh(eHeadGeo, this.headMaterial);
      eHeadMesh.position.set(0, -0.004, 0);
      eHeadMesh.castShadow = true;
      exhaustValveGroup.add(eHeadMesh);

      const eSpringGeo = new THREE.TorusKnotGeometry(0.006, 0.0015, 64, 8, 2, 3);
      const eSpringMesh = new THREE.Mesh(eSpringGeo, this.springMaterial);
      eSpringMesh.position.set(0, 0.02, 0);
      eSpringMesh.rotation.x = Math.PI / 2;
      eSpringMesh.castShadow = true;
      exhaustValveGroup.add(eSpringMesh);

      const eLifterGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.02, 16);
      const eLifterMesh = new THREE.Mesh(eLifterGeo, this.lifterMaterial);
      eLifterMesh.position.set(0, -0.02, 0);
      eLifterMesh.castShadow = true;
      exhaustValveGroup.add(eLifterMesh);

      const eQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      exhaustValveGroup.quaternion.copy(eQuat);
      exhaustValveGroup.position.copy(valveBase).add(new THREE.Vector3(-0.02, 0, z)); // 다른 side

      this.valves[`exhaust_${cyl}`] = [exhaustValveGroup];
      this.group.add(exhaustValveGroup);
    }
  }

  /**
   * 밸브 리프트 업데이트 — 운동학 결과(valve lift)에 기반.
   * @param valveLiftFn (cylinderNumber, valveType) => lift (m)
   */
  updateLift(valveLiftFn: (cylinderNumber: number, valveType: 'intake' | 'exhaust') => number): void {
    for (let cyl = 1; cyl <= 8; cyl++) {
      // 인테이크 밸브 리프트
      const intakeLift = valveLiftFn(cyl, 'intake');
      const intakeValve = this.valves[`intake_${cyl}`]?.[0];
      if (intakeValve) {
        // 밸브가 열리면 u_i direction으로 move — lift = u_i direction offset
        // (밸브 group은 cylinder axis(u_i) 방향으로 orient되어 있으므로,
        //  local -Y direction이 "아래쪽" — 밸브 열림 = local -Y move)
        intakeValve.position.y -= intakeLift; // 밸브 리프트 (열림 = 아래로 move)
      }

      // 익조 밸브 리프트
      const exhaustLift = valveLiftFn(cyl, 'exhaust');
      const exhaustValve = this.valves[`exhaust_${cyl}`]?.[0];
      if (exhaustValve) {
        exhaustValve.position.y -= exhaustLift;
      }
    }
  }

  /**
   * visibility toggle.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * 하이라이트 (cylinder focus 시).
   */
  setHighlight(highlight: boolean): void {
    for (const mat of [this.stemMaterial, this.headMaterial, this.springMaterial, this.lifterMaterial]) {
      mat.emissive.set(highlight ? 0x4fc3f7 : 0x000000);
      mat.emissiveIntensity = highlight ? 0.5 : 0;
    }
  }

  /**
   * 반투명 (cylinder focus 시).
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.stemMaterial, this.headMaterial, this.springMaterial, this.lifterMaterial]) {
      mat.transparent = opacity < 1;
      mat.opacity = Math.min(1, Math.max(0, opacity));
      mat.depthWrite = opacity >= 0.99;
    }
  }

  /**
   * dispose.
   */
  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.stemMaterial.dispose();
    this.headMaterial.dispose();
    this.springMaterial.dispose();
    this.lifterMaterial.dispose();
  }
}