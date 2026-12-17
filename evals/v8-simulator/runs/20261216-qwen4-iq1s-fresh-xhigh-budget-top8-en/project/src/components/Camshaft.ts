import * as THREE from 'three';
import { EngineState, DEG } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 캠축 (Camshaft) — 뱅크당 1개, 총 2개.
 * - 크랭크축 속도의 정확히 1/2로 회전 (단일 진실의 원천: EngineState.crankAngle / 2)
 * - 캠 로브: 기본 원(base circle) + 노즈(nose)의 이란형 조합
 * - 로브는 각 실린더의 밸브 타이밍 위상에 맞게 배치
 */
export class Camshaft {
  readonly group: THREE.Group;
  private readonly state: EngineState;
  private readonly mats: MaterialLibrary;
  private readonly geos: GeometryLibrary;
  private readonly _bank: 0 | 1;

  get bank(): 0 | 1 { return this._bank; }

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary, bank: 0 | 1) {
    this.state = state;
    this.mats = mats;
    this.geos = geos;
    this._bank = bank;
    this.group = new THREE.Group();
    this.group.name = `camshaft-bank${bank}`;

    this.buildShaft();
    this.buildLobes();
  }

  /** 캠축 본체 (Y축 방향, 크랭크축과 평행) */
  private buildShaft(): void {
    const shaft = new THREE.Mesh(this.geos.cylinder, this.mats.camShaft);
    shaft.scale.set(0.012, 0.36, 0.012);
    shaft.castShadow = true;
    this.group.add(shaft);

    // 캠축 베어링 (양 끝)
    for (const y of [-0.17, 0.17]) {
      const bearing = new THREE.Mesh(this.geos.cylinder, this.mats.bearingBronze);
      bearing.scale.set(0.019, 0.022, 0.019);
      bearing.position.set(0, y, 0);
      this.group.add(bearing);
    }
  }

  /**
   * 캠 로브: 기본 원(base circle) + 오프셋 노즈의 이란형.
   * 각 실린더(흡기/배기)마다 로브를 배치하고 위상을 맞춘다.
   */
  private buildLobes(): void {
    const baseR = 0.013;
    const noseLen = 0.02;

    // 로브 프로파일 지오메트리 (란형: 원 + 노즈)
    const lobeGeo = this.createLobeGeometry(baseR, noseLen);

    // 이 뱅크의 실린더들 (Y 위치는 크랭크핀 위치와 일치)
    const cylinders = this.state.cylinders.filter((c) => c.bank === this.bank);

    for (const cyl of cylinders) {
      // 실린더의 Y 위치 (크랭크핀 쌍 위치 사용)
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];

      // 흡기 로브: 밸브를 열 때 노즈가 피스톤 방향(아래)을 향함
      const intakeLobe = new THREE.Mesh(lobeGeo, this.mats.camShaft);
      intakeLobe.position.set(0, y - 0.02, 0);
      // 위상: 실린더 TDC 각도에 맞춤 (캠 = 크랭크/2)
      intakeLobe.rotation.y = -(cyl.tdcAngle / 2) * DEG;
      this.group.add(intakeLobe);

      // 배기 로브: 약간 다른 Y 위치 + 위상
      const exhaustLobe = new THREE.Mesh(lobeGeo, this.mats.camShaft);
      exhaustLobe.position.set(0, y + 0.02, 0);
      exhaustLobe.rotation.y = -(cyl.tdcAngle / 2) * DEG + Math.PI; // 배기는 흡기와 반대 위상
      this.group.add(exhaustLobe);
    }
  }

  /** 란형 캠 로브 지오메트리 생성 (원 + 노즈, extrude) */
  private createLobeGeometry(baseR: number, noseLen: number): THREE.BufferGeometry {
    // 2D 이란형 프로파일: 기본 원 + 노즈 방향으로 뻗은 타원
    const shape = new THREE.Shape();
    const segments = 32;

    // 기본 원 (0도부터)
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      // 노즈 방향으로의 프로파일 확장: 각도에 따라 반경 변화
      let r = baseR;
      if (a > Math.PI * 0.75 && a < Math.PI * 1.25) {
        // 노즈 방향(90도 부근): 반경 증가
        const t = (a - Math.PI * 0.75) / (Math.PI * 0.5);
        r = baseR + noseLen * Math.sin(t * Math.PI);
      }
      shape.lineTo(r * Math.cos(a), r * Math.sin(a));
    }

    const extrudeSettings = {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
      steps: 1,
    };
    return new THREE.ExtrudeGeometry(shape, extrudeSettings);
  }

  /** 캠축을 엔진 내 위치로 배치 (실린더 헤드 위, 뱅크 ±45° 경사) */
  positionInEngine(): void {
    const dist = 0.13; // 캠축-크랭크 중심 거리
    if (this.bank === 0) this.group.position.set(-dist * Math.sin(45 * DEG), dist * Math.cos(45 * DEG), 0);
    else this.group.position.set(dist * Math.sin(45 * DEG), dist * Math.cos(45 * DEG), 0);
  }

  /** 매 프레임: 크랭크각의 1/2로 회전 */
  update(): void {
    this.group.rotation.y = (this.state.crankAngle / 2) * DEG;
  }
}