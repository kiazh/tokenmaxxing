import * as THREE from 'three';
import { EngineState } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 연결봉 (Connecting Rod).
 * - 대엔드(big end): 크랭크핀에 결합, 베어링 포함
 * - 피스톤핀에 결합하는 스몰엔드(small end)
 * - 봉체(rod body): I-비임 형상 근사
 * - 매 프레임 크랭크핀 ↔ 피스톤핀을 정확히 연결 (길이 불변)
 *
 * 머티리얼은 클론하여 실린더별 개별 투명도/하이라이트 제어 가능.
 */
export class ConnectingRod {
  readonly group: THREE.Group;
  private readonly state: EngineState;
  private readonly geos: GeometryLibrary;
  private readonly cylinderId: number;

  /** 클론된 머티리얼 (개별 제어용) */
  private readonly matSteel: THREE.MeshStandardMaterial;
  private readonly matDark: THREE.MeshStandardMaterial;
  private readonly matBolt: THREE.MeshStandardMaterial;
  private readonly matBronze: THREE.MeshStandardMaterial;

  private readonly _q = new THREE.Vector3();
  private readonly _p = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary, cylinderId: number) {
    this.state = state;
    this.geos = geos;
    this.cylinderId = cylinderId;

    this.matSteel = mats.steel.clone();
    this.matDark = mats.steelDark.clone();
    this.matBolt = mats.bolt.clone();
    this.matBronze = mats.bearingBronze.clone();

    this.group = new THREE.Group();
    this.group.name = `conrod-${cylinderId}`;

    this.buildRod();
  }

  private buildRod(): void {
    const L = this.state.geometry.rodLength;
    const g = this.geos.cylinder;
    const box = this.geos.box;

    // 대엔드 링 (크랭크핀 베어링) — 핀(Y축)을 감싼다
    const bigEnd = new THREE.Mesh(this.geos.torus, this.matSteel);
    bigEnd.scale.set(0.022, 0.022, 0.014);
    bigEnd.rotation.x = Math.PI / 2;
    this.group.add(bigEnd);

    // 대엔드 캡
    const cap = new THREE.Mesh(box, this.matDark);
    cap.scale.set(0.05, 0.012, 0.03);
    cap.position.set(0, -0.028, 0);
    this.group.add(cap);

    // 대엔드 볼트 2개
    for (const dx of [-0.018, 0.018]) {
      const bolt = new THREE.Mesh(g, this.matBolt);
      bolt.scale.set(0.004, 0.03, 0.004);
      bolt.position.set(dx, -0.02, 0);
      this.group.add(bolt);
    }

    // 봉체 (I-비임 근사)
    const body = new THREE.Mesh(box, this.matSteel);
    body.scale.set(0.016, L - 0.05, 0.024);
    body.position.set(0, L / 2, 0);
    body.castShadow = true;
    this.group.add(body);

    // 봉체 측면 리브
    for (const dz of [-0.013, 0.013]) {
      const rib = new THREE.Mesh(box, this.matDark);
      rib.scale.set(0.004, L - 0.06, 0.006);
      rib.position.set(0, L / 2, dz);
      this.group.add(rib);
    }

    // 스몰엔드 링 (피스톤핀) — 핀(Y축)을 감싼다
    const smallEnd = new THREE.Mesh(this.geos.torus, this.matSteel);
    smallEnd.scale.set(0.013, 0.013, 0.01);
    smallEnd.rotation.x = Math.PI / 2;
    smallEnd.position.set(0, L, 0);
    this.group.add(smallEnd);

    // 스몰엔드 베어링
    const bearing = new THREE.Mesh(g, this.matBronze);
    bearing.scale.set(0.011, 0.024, 0.011);
    bearing.rotation.z = Math.PI / 2;
    bearing.position.set(0, L, 0);
    this.group.add(bearing);
  }

  /** 매 프레임: 크랭크핀 ↔ 피스톤핀 정확히 연결 */
  update(): void {
    const cyl = this.state.getCylinder(this.cylinderId);
    this.state.getCrankPinPosition(cyl.crankPinIndex, this._q);
    this.state.getPistonPinPosition(this.cylinderId, this._p);

    this.group.position.copy(this._q);
    this._dir.subVectors(this._p, this._q).normalize();
    this.group.quaternion.setFromUnitVectors(this._up, this._dir);
  }

  /** 실린더 포커스 하이라이트 (클론 머티리얼이므로 개별 적용 가능) */
  setHighlight(on: boolean): void {
    for (const m of [this.matSteel, this.matDark, this.matBolt, this.matBronze]) {
      m.emissive.setHex(on ? 0x3a2a08 : 0x000000);
      m.emissiveIntensity = on ? 0.7 : 0;
    }
  }

  /** 개별 투명도 제어 (실린더 포커스: 비포커스 반투명) */
  setOpacity(opacity: number): void {
    for (const m of [this.matSteel, this.matDark, this.matBolt, this.matBronze]) {
      m.transparent = opacity < 1;
      m.opacity = opacity;
    }
  }

  dispose(): void {
    this.matSteel.dispose();
    this.matDark.dispose();
    this.matBolt.dispose();
    this.matBronze.dispose();
  }
}