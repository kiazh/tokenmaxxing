import * as THREE from 'three';
import { EngineState, DEG } from '../core/EngineState.js';
import { MaterialLibrary, GeometryLibrary } from './Materials.js';

/**
 * 크랭크축 (크로스플레인 V8 구조).
 * - 주널 5개, 크랭크핀 4개 (90° 위상차), 크랭크웹,.Counterweights, 플라이휠
 * - 크랭크축(Y축)을 따라 회전. 크랭크핀은 축에서 반경 r만큼 오프셋.
 */
export class Crankshaft {
  readonly group: THREE.Group;
  private readonly state: EngineState;
  private readonly mats: MaterialLibrary;
  private readonly geos: GeometryLibrary;

  constructor(state: EngineState, mats: MaterialLibrary, geos: GeometryLibrary) {
    this.state = state;
    this.mats = mats;
    this.geos = geos;
    this.group = new THREE.Group();
    this.group.name = 'crankshaft';

    this.buildShaft();
    this.buildPinsAndWebs();
    this.buildFlywheel();
  }

  /** 크랭크축 본체 (주널 + 축) */
  private buildShaft(): void {
    const g = this.geos.cylinder;
    const m = this.mats.steel;

    // 주널 5개: 핀 사이와 양 끝에 배치
    const journalYs = [-0.18, -0.09, 0, 0.09, 0.18];
    for (const y of journalYs) {
      const journal = new THREE.Mesh(g, m);
      journal.scale.set(this.state.geometry.mainJournalDiameter / 2, 0.05, this.state.geometry.mainJournalDiameter / 2);
      journal.position.set(0, y, 0);
      journal.castShadow = true;
      this.group.add(journal);

      // 주널 베어링 (브론즈)
      const bearing = new THREE.Mesh(g, this.mats.bearingBronze);
      bearing.scale.set(this.state.geometry.mainJournalDiameter / 2 + 0.004, 0.03, this.state.geometry.mainJournalDiameter / 2 + 0.004);
      bearing.position.set(0, y, 0);
      this.group.add(bearing);
    }

    // 크랭크축 중심 축 (주널 사이를 잇는 축)
    const shaft = new THREE.Mesh(g, m);
    shaft.scale.set(this.state.geometry.mainJournalDiameter / 2 - 0.004, this.state.geometry.crankAxisLength, this.state.geometry.mainJournalDiameter / 2 - 0.004);
    shaft.position.set(0, 0, 0);
    this.group.add(shaft);
  }

  /** 크랭크핀 4개 + 웹 + Counterweights (크로스플레인: 핀 간 90° 위상차) */
  private buildPinsAndWebs(): void {
    const g = this.geos.cylinder;
    const box = this.geos.box;
    const pinR = this.state.geometry.crankRadius;

    // 크랭크핀 Y 위치 (핀 쌍: 1&2, 3&4, 5&6, 7&8)
    const pinYs = [-0.135, -0.045, 0.045, 0.135];

    for (let i = 0; i < 4; i++) {
      const phase = i * 90 * DEG; // 크로스플레인 위상: 0°, 90°, 180°, 270°
      const y = pinYs[i];

      // 크랭크핀 (축과 평행, 반경 r 오프셋)
      const pin = new THREE.Mesh(g, this.mats.steel);
      pin.scale.set(this.state.geometry.crankPinDiameter / 2, 0.06, this.state.geometry.crankPinDiameter / 2);
      pin.position.set(pinR * Math.cos(phase), y, pinR * Math.sin(phase));
      pin.castShadow = true;
      this.group.add(pin);

      // 크랭크웹 2개 (핀 양쪽): 축에서 핀까지의 평판
      for (const dy of [-0.045, 0.045]) {
        const web = new THREE.Mesh(box, this.mats.steelDark);
        web.scale.set(pinR + 0.02, this.state.geometry.webThickness, 0.035);
        // 웹은 축에서 핀 방향으로: 중앙에 배치하고 핀 위상 방향으로 회전
        web.position.set(
          (pinR / 2) * Math.cos(phase),
          y + dy,
          (pinR / 2) * Math.sin(phase),
        );
        web.rotation.y = -phase; // 웹의 긴 축(X)을 핀 방향으로 정렬
        this.group.add(web);

        // Counterweight (핀 반대편, 더 두꺼움)
        const cw = new THREE.Mesh(box, this.mats.steelDark);
        cw.scale.set(0.05, this.state.geometry.webThickness + 0.012, 0.06);
        cw.position.set(
          -(pinR + 0.03) * Math.cos(phase),
          y + dy,
          -(pinR + 0.03) * Math.sin(phase),
        );
        cw.rotation.y = -phase;
        this.group.add(cw);

        // Counterweight 끝단 라운드
        const cap = new THREE.Mesh(this.geos.sphere, this.mats.steelDark);
        cap.scale.set(0.025, (this.state.geometry.webThickness + 0.012) / 2, 0.03);
        cap.position.set(
          -(pinR + 0.055) * Math.cos(phase),
          y + dy,
          -(pinR + 0.055) * Math.sin(phase),
        );
        this.group.add(cap);
      }

      // 크랭크핀 베어링 (브론즈)
      const bearing = new THREE.Mesh(g, this.mats.bearingBronze);
      bearing.scale.set(this.state.geometry.crankPinDiameter / 2 + 0.003, 0.05, this.state.geometry.crankPinDiameter / 2 + 0.003);
      bearing.position.set(pinR * Math.cos(phase), y, pinR * Math.sin(phase));
      this.group.add(bearing);
    }
  }

  /** 플라이휠 (크랭크축 후단) */
  private buildFlywheel(): void {
    const g = this.geos.cylinder;
    const flywheel = new THREE.Mesh(g, this.mats.flywheelSteel);
    flywheel.scale.set(0.14, 0.03, 0.14);
    flywheel.position.set(0, 0.225, 0);
    flywheel.castShadow = true;
    this.group.add(flywheel);

    // 플라이휠 링기어 (어두운 원)
    const ring = new THREE.Mesh(g, this.mats.steelDark);
    ring.scale.set(0.125, 0.032, 0.125);
    ring.position.set(0, 0.225, 0);
    this.group.add(ring);

    // 플라이휠 허브
    const hub = new THREE.Mesh(g, this.mats.steel);
    hub.scale.set(0.04, 0.035, 0.04);
    hub.position.set(0, 0.225, 0);
    this.group.add(hub);

    // 볼트 패턴
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(this.geos.sphere, this.mats.bolt);
      bolt.scale.setScalar(0.006);
      bolt.position.set(0.07 * Math.cos(a), 0.24, 0.07 * Math.sin(a));
      this.group.add(bolt);
    }
  }

  /** 매 프레임: 크랭크각 적용 (단일 진실의 원천 = EngineState.crankAngle) */
  update(): void {
    this.group.rotation.y = this.state.crankAngle * DEG;
  }
}