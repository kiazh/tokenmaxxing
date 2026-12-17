import * as THREE from "three";
import type { EngineKinematics } from "../core/EngineKinematics";
import { createStudioStand } from "./StudioStand";
import { createStudioTiming } from "./StudioTiming";
import { createStudioIntake } from "./StudioIntake";
import { createStudioExhaust } from "./StudioExhaust";
import { createStudioDrive } from "./StudioDrive";

interface GlowEntry {
  readonly mat: THREE.MeshStandardMaterial;
  readonly base: number;
}

export class StudioParts {
  readonly group: THREE.Group;
  readonly subParts: Map<string, THREE.Object3D>;

  private readonly timingUpdate: (crankAngleRad: number) => void;
  private readonly driveUpdate: (crankAngleRad: number) => void;
  private readonly glow: GlowEntry[] = [];

  constructor(kin: EngineKinematics) {
    this.group = new THREE.Group();
    this.group.name = "StudioParts";
    this.subParts = new Map();

    const stand = createStudioStand();
    const timing = createStudioTiming();
    const intake = createStudioIntake();
    const exhaust = createStudioExhaust();
    const drive = createStudioDrive();

    this.group.add(stand.stand, stand.floor, timing.group, intake, exhaust, drive.group);
    this.subParts.set("stand", stand.stand);
    this.subParts.set("floor", stand.floor);
    this.subParts.set("timing", timing.group);
    this.subParts.set("intake", intake);
    this.subParts.set("exhaust", exhaust);
    this.subParts.set("pulleys", drive.group);

    this.timingUpdate = timing.update;
    this.driveUpdate = drive.update;

    const fastenersGroup = new THREE.Group();
    fastenersGroup.name = "Fasteners";

    const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.020, 6);
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0xe6ebf1,
      metalness: 0.92,
      roughness: 0.20,
    });
    const boltMesh = new THREE.InstancedMesh(boltGeo, boltMat, 44);

    let idx = 0;
    const m = new THREE.Matrix4();

    // 8 valve-cover bolts at (s*0.30, 0.30, z) for s in [-1,1], z in [-0.15,-0.05,0.05,0.15]
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        m.makeTranslation(s * 0.30, 0.30, z);
        boltMesh.setMatrixAt(idx++, m);
      }
    }

    // 16 stand top-rail bolts:
    //   (±0.56, -0.286, z) for z in [-0.40,-0.24,-0.08,0.08,0.24,0.40] both sides (12)
    //   plus (x, -0.286, ±0.44) for x in [-0.30, 0.30] (4)
    for (const s of [-1, 1]) {
      for (const z of [-0.40, -0.24, -0.08, 0.08, 0.24, 0.40]) {
        m.makeTranslation(s * 0.56, -0.286, z);
        boltMesh.setMatrixAt(idx++, m);
      }
    }
    for (const x of [-0.30, 0.30]) {
      for (const z of [-0.44, 0.44]) {
        m.makeTranslation(x, -0.286, z);
        boltMesh.setMatrixAt(idx++, m);
      }
    }

    // 8 front timing-cover bolts at (±0.20, y, -0.365) for y in [-0.14, 0.14] (4)
    //   plus (0.0, y, -0.365) for y in [-0.14, 0.14] (2)
    //   plus (±0.10, 0.20, -0.365) (2)
    for (const x of [-0.20, 0.20]) {
      for (const y of [-0.14, 0.14]) {
        m.makeTranslation(x, y, -0.365);
        boltMesh.setMatrixAt(idx++, m);
      }
    }
    for (const y of [-0.14, 0.14]) {
      m.makeTranslation(0.0, y, -0.365);
      boltMesh.setMatrixAt(idx++, m);
    }
    for (const x of [-0.10, 0.10]) {
      m.makeTranslation(x, 0.20, -0.365);
      boltMesh.setMatrixAt(idx++, m);
    }

    // 8 head-side bolts at (s*0.36, 0.14, z) for s in [-1,1], z in [-0.15,-0.05,0.05,0.15]
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        m.makeTranslation(s * 0.36, 0.14, z);
        boltMesh.setMatrixAt(idx++, m);
      }
    }

    // Remaining count to 44: add along valve covers at (s*0.235, 0.335, z) etc.
    for (const s of [-1, 1]) {
      for (const z of [-0.15, -0.05, 0.05, 0.15]) {
        m.makeTranslation(s * 0.235, 0.335, z);
        boltMesh.setMatrixAt(idx++, m);
      }
    }

    boltMesh.instanceMatrix.needsUpdate = true;
    boltMesh.castShadow = true;
    boltMesh.receiveShadow = true;

    fastenersGroup.add(boltMesh);
    this.group.add(fastenersGroup);
    this.subParts.set("fasteners", fastenersGroup);

    const seenMats = new Set<THREE.MeshStandardMaterial>();
    this.group.traverse((obj) => {
      if (!obj || !(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      const mats: THREE.Material[] = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (seenMats.has(m)) continue;
        seenMats.add(m);
        const hasGlow =
          (m.emissive && m.emissive.getHex() !== 0) ||
          (m.emissiveIntensity !== undefined && m.emissiveIntensity > 0);
        if (hasGlow) {
          this.glow.push({ mat: m, base: m.emissiveIntensity });
        }
      }
    });

    void kin;
  }

  update(crankAngleRad: number, _cycleAngleDeg: number): void {
    this.timingUpdate(crankAngleRad);
    this.driveUpdate(crankAngleRad);
  }

  setVisible(key: string, visible: boolean): void {
    const o = this.subParts.get(key);
    if (o) o.visible = visible;
  }

  setGlow(level: number): void {
    const clamped = Math.max(0, Math.min(2, level));
    for (const entry of this.glow) {
      entry.mat.emissiveIntensity = entry.base * clamped;
    }
  }

  dispose(): void {
    const geoSet = new Set<THREE.BufferGeometry>();
    const matSet = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (!obj || !(obj instanceof THREE.Mesh)) return;

      if (obj.geometry && !geoSet.has(obj.geometry)) {
        geoSet.add(obj.geometry);
        obj.geometry.dispose();
      }

      const mat = obj.material;
      const mats: THREE.Material[] = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (!m || matSet.has(m)) continue;
        matSet.add(m);
        m.dispose();
      }
    });

    this.glow.length = 0;
  }
}
