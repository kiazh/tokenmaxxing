/**
 * Crankshaft.ts
 * V8 크랭크 shaft: main journals, crank pins(90° 위상), webs,
 * counterweights, flywheel. 크랭크축(Z) вокруг 회전.
 *
 * 크로스플레인(cross-plane) 구조: 대응 실린드 두 뱅크가 동일 크랭크핀 공유.
 * 그룹 로컬 원점 = 크랭크 중심, 회전 = 로컬 Z (크랭크축).
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CYLINDERS, CylinderInfo } from '../core/EngineKinematics';

export interface CrankshaftOptions {
  color?: number;
}

export class Crankshaft {
  readonly group: THREE.Group;
  private materials: THREE.Material[] = [];
  private flywheelGroup: THREE.Group | null = null;

  constructor(options: CrankshaftOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    const color = options.color ?? 0x8d949c; // forged steel crank

    const journalMat = new THREE.MeshStandardMaterial({
      color, metalness: 0.9, roughness: 0.3,
    });
    this.materials.push(journalMat);

    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x7a828a, metalness: 0.9, roughness: 0.35,
    });
    this.materials.push(pinMat);

    const webMat = new THREE.MeshStandardMaterial({
      color: 0x6b727c, metalness: 0.85, roughness: 0.4,
    });
    this.materials.push(webMat);

    const cwMat = new THREE.MeshStandardMaterial({
      color: 0x5a616b, metalness: 0.8, roughness: 0.45,
    });
    this.materials.push(cwMat);

    // ─── 크랭크핀 스테이션 (각 페어별) ─────────────
    // 페어 0..3: 실린드 (1,2), (3,4), (5,6), (7,8) — 각 뱅크가 동일 핀 공유.
    const pinStations = [
      { z: 0.1125, phase: 135 * Math.PI / 180 },
      { z: 0.0375, phase: 225 * Math.PI / 180 },
      { z: -0.0375, phase: 45 * Math.PI / 180 },
      { z: -0.1125, phase: 315 * Math.PI / 180 },
    ];

    // ─── main journals (크랭크 축 사이) ───────────
    // main journal 은 pin station 사이/양쪽에 배치.
    const mainJournalZ = [0.15, 0.075, 0, -0.075, -0.15];
    for (const z of mainJournalZ) {
      const geo = new THREE.CylinderGeometry(
        ENGINE_SPEC.mainJournalRadius, ENGINE_SPEC.mainJournalRadius, 0.03, 24,
      );
      const journal = new THREE.Mesh(geo, journalMat);
      journal.rotation.x = Math.PI / 2; // cylinder along Y → align with Z (crank axis)
      journal.position.set(0, 0, z);
      this.group.add(journal);
    }

    // ─── crank pins (각 페어별, XY 평면 오프셋) ────
    for (const station of pinStations) {
      const phase = station.phase;
      const px = ENGINE_SPEC.crankRadius * Math.cos(phase);
      const py = ENGINE_SPEC.crankRadius * Math.sin(phase);

      // crank pin: cylinder along Z, offset radially
      const pinGeo = new THREE.CylinderGeometry(
        ENGINE_SPEC.crankPinRadius, ENGINE_SPEC.crankPinRadius, 0.05, 24,
      );
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.rotation.x = Math.PI / 2; // align with Z
      pin.position.set(px, py, station.z);
      this.group.add(pin);

      // ─── webs (main journal ↔ pin 연결) ─────────
      // 각 pin 에 대해 두 web (pin 양쪽 z 에)
      const webGeo = new THREE.BoxGeometry(
        ENGINE_SPEC.crankRadius + 0.02, 0.012, ENGINE_SPEC.webThickness,
      );
      // web 은 XY 평면 (수평) — pin 과 main journal 을 연결
      for (const dz of [-0.03, 0.03]) {
        const web = new THREE.Mesh(webGeo, webMat);
        // web 은 origin 에서 pin 방향으로 — pin 중심까지 길이
        web.position.set(
          px / 2, py / 2, station.z + dz,
        );
        // web 을 pin 방향으로 회전 (atan2)
        web.rotation.z = Math.atan2(py, px);
        this.group.add(web);
      }

      // ─── counterweights (pin 반대편, 평형추) ────
      const cwGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24);
      for (const dz of [-0.03, 0.03]) {
        const cw = new THREE.Mesh(cwGeo, cwMat);
        // counterweight 는 pin 반대편 (원점 반대 방향)
        cw.position.set(
          -px * 0.6, -py * 0.6, station.z + dz,
        );
        cw.rotation.x = Math.PI / 2;
        this.group.add(cw);
      }
    }

    // ─── flywheel (후단, Z=-0.18) ─────────────────
    this.buildFlywheel();
  }

  private buildFlywheel(): void {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4a5159, metalness: 0.7, roughness: 0.5,
    });
    this.materials.push(mat);

    const flywheelGroup = new THREE.Group();
    flywheelGroup.name = 'Flywheel';

    // flywheel disc (rounded) — cylinder along Z
    const discGeo = new THREE.CylinderGeometry(
      ENGINE_SPEC.flywheelRadius, ENGINE_SPEC.flywheelRadius, 0.02, 32,
    );
    const disc = new THREE.Mesh(discGeo, mat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0, -0.19);
    flywheelGroup.add(disc);

    // ring gear (시동 링 기어) — torus
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x6b727c, metalness: 0.9, roughness: 0.3,
    });
    this.materials.push(ringMat);
    const ringGeo = new THREE.TorusGeometry(
      ENGINE_SPEC.flywheelRadius * 0.85, 0.004, 8, 32,
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 0, -0.19);
    ring.rotation.x = Math.PI / 2;
    flywheelGroup.add(ring);

    this.flywheelGroup = flywheelGroup;
    this.group.add(flywheelGroup);
  }

  /** 크랭크 각도 회전 적용 (Single Source of Truth) */
  setCrankAngle(angle: number): void {
    this.group.rotation.z = angle;
  }

  getMaterials(): THREE.Material[] {
    return this.materials;
  }

  setOpacity(opacity: number, transparent = true): void {
    for (const mat of this.materials) {
      mat.opacity = opacity;
      mat.transparent = transparent && opacity < 1;
      mat.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mat of this.materials) mat.dispose();
  }
}