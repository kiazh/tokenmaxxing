import * as THREE from 'three';
import { EngineState } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 피스톤.
 * - 피스톤 헤드(크라운), 스커트, 링 그루브, 피스톤 링, 피스톤 핀
 * - 실린더 축(u) 방향으로만 왕복 운동 (슬라이더-크랭크 운동학 결과 적용)
 *
 * 로컬 좌표계: +Y = 실린더 축 방향(헤드 쪽), 피스톤 핀은 로컬 X축(크랭크축과 평행).
 * 머티리얼 클론으로 실린더별 개별 투명도/하이라이트 제어.
 */
export class Piston {
  readonly group: THREE.Group;
  private readonly state: EngineState;
  private readonly geos: GeometryLibrary;
  private readonly cylinderId: number;

  private readonly matAluminum: THREE.MeshStandardMaterial;
  private readonly matRing: THREE.MeshStandardMaterial;
  private readonly matPin: THREE.MeshStandardMaterial;

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary, cylinderId: number) {
    this.state = state;
    this.geos = geos;
    this.cylinderId = cylinderId;

    this.matAluminum = mats.pistonAluminum.clone();
    this.matRing = mats.pistonRing.clone();
    this.matPin = mats.steel.clone();

    this.group = new THREE.Group();
    this.group.name = `piston-${cylinderId}`;
    this.buildPiston();
  }

  private buildPiston(): void {
    const g = this.geos.cylinder;
    const torus = this.geos.torus;
    const H = this.state.geometry.pistonHeight;
    const R = this.state.geometry.boreDiameter / 2 - 0.0015; // 보어 대비 약간 작게

    // 피스톤 헤드 (크라운): 상단 반구형
    const crown = new THREE.Mesh(g, this.matAluminum);
    crown.scale.set(R, H * 0.3, R);
    crown.position.set(0, H - H * 0.15, 0);
    crown.castShadow = true;
    this.group.add(crown);

    // 헤드 상단 라운드 (구)
    const dome = new THREE.Mesh(this.geos.sphere, this.matAluminum);
    dome.scale.set(R, H * 0.12, R);
    dome.position.set(0, H - H * 0.05, 0);
    this.group.add(dome);

    // 피스톤 스커트: 헤드 아래 실린더 몸체
    const skirt = new THREE.Mesh(g, this.matAluminum);
    skirt.scale.set(R, H * 0.7, R);
    skirt.position.set(0, H * 0.35, 0);
    skirt.castShadow = true;
    this.group.add(skirt);

    // 링 그루브 3개 (어두운 홈) + 피스톤 링 3개
    const grooveYs = [H * 0.72, H * 0.62, H * 0.52];
    for (const gy of grooveYs) {
      // 그루브 (아래로 파인 홈 근사: 어두운 링)
      const groove = new THREE.Mesh(torus, this.matRing);
      groove.scale.set(R + 0.001, R + 0.001, 0.004);
      groove.rotation.x = Math.PI / 2;
      groove.position.set(0, gy, 0);
      this.group.add(groove);

      // 피스톤 링 (금속 링)
      const ring = new THREE.Mesh(torus, this.matRing);
      ring.scale.set(R + 0.0015, R + 0.0015, 0.003);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, gy + 0.004, 0);
      this.group.add(ring);
    }

    // 피스톤 핀 (로컬 X축, 크랭크축과 평행)
    const pin = new THREE.Mesh(g, this.matPin);
    pin.scale.set(this.state.geometry.pinDiameter / 2, R * 1.6, this.state.geometry.pinDiameter / 2);
    pin.rotation.z = Math.PI / 2; // X축 방향으로
    pin.position.set(0, H * 0.45, 0);
    this.group.add(pin);

    // 핀 하우징 (양쪽 끝)
    for (const dx of [-R * 0.8, R * 0.8]) {
      const housing = new THREE.Mesh(g, this.matAluminum);
      housing.scale.set(0.012, 0.02, 0.012);
      housing.rotation.z = Math.PI / 2;
      housing.position.set(dx, H * 0.45, 0);
      this.group.add(housing);
    }
  }

  /** 매 프레임: 실린더 축 방향으로만 위치 갱신 (피스톤 핀 위치 = 슬라이더-크랭크 결과) */
  update(): void {
    const cyl = this.state.getCylinder(this.cylinderId);
    this.state.getPistonPinPosition(this.cylinderId, this.group.position);

    // 실린더 축 방향으로 정렬: 로컬 +Y = u (헤드 방향)
    this.state.getCylinderAxis(cyl.bank, this._axis);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this._axis);
  }

  private readonly _axis = new THREE.Vector3();

  setHighlight(on: boolean): void {
    for (const m of [this.matAluminum, this.matRing, this.matPin]) {
      m.emissive.setHex(on ? 0x3a2a08 : 0x000000);
      m.emissiveIntensity = on ? 0.7 : 0;
    }
  }

  setOpacity(opacity: number): void {
    for (const m of [this.matAluminum, this.matRing, this.matPin]) {
      m.transparent = opacity < 1;
      m.opacity = opacity;
    }
  }

  dispose(): void {
    this.matAluminum.dispose();
    this.matRing.dispose();
    this.matPin.dispose();
  }
}