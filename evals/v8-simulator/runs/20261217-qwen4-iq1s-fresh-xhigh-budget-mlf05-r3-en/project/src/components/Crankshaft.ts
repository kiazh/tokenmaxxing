import * as THREE from 'three';
import { CRANK_RADIUS_M, MAIN_JOURNAL_Z, CRANK_PIN_Z } from '../core/EngineConstants';
import { EngineMaterials } from './Materials';

/**
 * 크랭크 shaft 부품 (main journals, crank pins, crank webs, counterweights, flywheel).
 *
 * 크랭크는 Z축(엔진 전장) 주위로 회전. 크로스플레인 구조:
 * - 4개 크랭크핀, 각 핀은 두 실린더(한 뱅크의 좌/우)가 공유.
 * - 핀 위상: 핀 0&2 = 0°, 핀 1&3 = 90° (크로스플레인).
 * - 주저널은 Z축 상에 위치 (핀과 다른 z).
 *
 * 그룹은 원점(크랭크 중심)에 위치, 로컬 Z가 크랭크 축.
 * 매 프레임: 그룹 rotation.z = crankAngle (크랭크 각도).
 * 부품들은 로컬 좌표에 고정 (핀 각도는 크랭크 각도에 따라 회전).
 */
export class Crankshaft {
  readonly group: THREE.Group;

  constructor(private readonly materials: EngineMaterials) {
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    const crankR = CRANK_RADIUS_M; // 0.045
    const pinR = 0.022; // 크랭크핀 반지름
    const journalR = 0.03; // 주저널 반지름
    const webThickness = 0.02;

    // --- Main Journals (Z축 상, 5개) ---
    const journalGeo = new THREE.CylinderGeometry(journalR, journalR, 0.06, 32);
    MAIN_JOURNAL_Z.forEach((z) => {
      const journal = new THREE.Mesh(journalGeo, materials.crankSteel);
      journal.position.z = z;
      journal.rotation.x = Math.PI / 2; // 축을 Z로 (크랭크 축과 정렬)
      journal.castShadow = true;
      this.group.add(journal);
    });

    // --- Crank Pins (4개, 각 핀은 두 실린더가 공유) ---
    const pinGeo = new THREE.CylinderGeometry(pinR, pinR, 0.05, 32);
    CRANK_PIN_Z.forEach((z, idx) => {
      const pin = new THREE.Mesh(pinGeo, materials.crankSteel);
      // 핀은 크랭크 축(Z)에서 crankR 오프셋 (라디언 각도 ψ_k + θ에 따라 회전).
      // 초기 위상: 핀 0&2 = 0°, 핀 1&3 = 90°.
      const phase = idx % 2 === 0 ? 0 : Math.PI / 2;
      pin.position.set(crankR * Math.cos(phase), crankR * Math.sin(phase), z);
      pin.rotation.x = Math.PI / 2; // 축을 Z로
      pin.castShadow = true;
      this.group.add(pin);
    });

    // --- Crank Webs (핀-주저널 사이, 크랭크 축에서 오프셋) ---
    const webGeo = new THREE.BoxGeometry(crankR * 2 + 0.03, crankR * 2 + 0.03, webThickness);
    CRANK_PIN_Z.forEach((z, idx) => {
      const phase = idx % 2 === 0 ? 0 : Math.PI / 2;
      // web은 핀과 주저널을 연결 (핀 위치에서 축으로).
      const web = new THREE.Mesh(webGeo, materials.crankSteel);
      web.position.set(crankR * Math.cos(phase) / 2, crankR * Math.sin(phase) / 2, z);
      web.rotation.x = Math.PI / 2;
      this.group.add(web);
    });

    // --- Counterweights (핀 반대 방향, 균형추) ---
    const cwGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.025, 32, 1, false);
    CRANK_PIN_Z.forEach((z, idx) => {
      const phase = idx % 2 === 0 ? 0 : Math.PI / 2;
      // counterweight는 핀 반대 방향 (phase + π).
      const cw = new THREE.Mesh(cwGeo, materials.flywheelSteel);
      cw.position.set(-crankR * Math.cos(phase) * 1.5, -crankR * Math.sin(phase) * 1.5, z);
      cw.rotation.x = Math.PI / 2;
      cw.castShadow = true;
      this.group.add(cw);
    });

    // --- Flywheel (엔진 후단, Z축 끝) ---
    const flywheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.03, 48);
    const flywheel = new THREE.Mesh(flywheelGeo, materials.flywheelSteel);
    flywheel.position.z = 0.5; // 엔진 후단 (Z=+0.5)
    flywheel.rotation.x = Math.PI / 2;
    flywheel.castShadow = true;
    this.group.add(flywheel);

    // flywheel ring gear (시각적)
    const ringGeo = new THREE.TorusGeometry(0.16, 0.008, 8, 48);
    const ring = new THREE.Mesh(ringGeo, materials.darkSteel);
    ring.position.z = 0.5;
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
  }

  /**
   * 크랭크 상태 적용: 그룹 rotation.z = crankAngle (크랭크 각도, 라디안).
   * 모든 부품은 로컬 좌표에 고정 -> 크랭크 각도에 따라 회전.
   */
  update(crankAngleRad: number): void {
    this.group.rotation.z = crankAngleRad;
  }

  /** 크랭크핀 Z 위치 (인덱스) */
  getCrankPinZ(idx: number): number {
    return CRANK_PIN_Z[idx];
  }
}