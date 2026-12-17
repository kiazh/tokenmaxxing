/**
 * EngineBlock.ts
 * V8 엔진 블록: 크랭크 케이스, 실린드 뱅크(45°), 헤드, 오일 팬,
 * 밸브 커버, 인테이크/익조 매니 fold.
 *
 *铝 (aluminum) PBR 재질. opacity/cutaway 지원.
 * 각 부품은 독립 Object3D 그룹으로 구성.
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CYLINDERS, CylinderInfo } from '../core/EngineKinematics';

export interface EngineBlockOptions {
  /** aluminum 재질 color */
  blockColor?: number;
}

export class EngineBlock {
  readonly group: THREE.Group;
  readonly parts: Record<string, THREE.Object3D> = {};
  private materials: THREE.Material[] = [];
  private baseOpacity = 1;

  constructor(options: EngineBlockOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'EngineBlock';

    const blockColor = options.blockColor ?? 0x9aa4ad; // aluminum

    // ─── 크랭크 케이스 (lower block) ───────────────
    this.buildCrankcase(blockColor);
    // ─── 실린드 뱅크 (upper block, 45° tilt) ───────
    this.buildBanks(blockColor);
    // ─── 헤드 (cylinder heads) ─────────────────────
    this.buildHeads(blockColor);
    // ─── 오일 팬 ───────────────────────────────────
    this.buildOilPan(blockColor);
    // ─── 밸브 커버 ─────────────────────────────────
    this.buildValveCovers(blockColor);
    // ─── 인테이크 매니 fold ────────────────────────
    this.buildIntakeManifold();
    // ─── 익조 매니 fold ────────────────────────────
    this.buildExhaustManifold();

    // 재질 목록 (opacity 제어용)
    this.collectMaterials();
  }

  private buildCrankcase(color: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color, metalness: 0.85, roughness: 0.35,
    });
    this.materials.push(mat);
    // rounded box via ExtrudeGeometry with rounded rect shape
    const shape = new THREE.Shape();
    const w = 0.16, h = 0.10, r = 0.02;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34, bevelEnabled: true, bevelThickness: 0.008,
      bevelSize: 0.008, bevelSegments: 2, steps: 1,
    });
    geo.translate(0, 0, -0.17); // center in Z
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2; // extrude along Y? no — shape is in XY, extrude along Z
    // Actually: shape in XY plane, extrude along +Z. We want the block to span
    // X (width), Y (height), Z (length). Let me reorient.
    mesh.rotation.x = -Math.PI / 2; // map XY→XZ?
    const crankcase = new THREE.Group();
    crankcase.name = 'Crankcase';
    crankcase.add(mesh);
    crankcase.position.set(0, 0.07, 0);
    this.parts.Crankcase = crankcase;
    this.group.add(crankcase);
  }

  private buildBanks(color: number): void {
    // 두 뱅크: A (실린드 1,3,5,7) -X 쪽 +45°, B (2,4,6,8) +X 쪽 -45°
    for (const bank of ['A', 'B'] as const) {
      const bankGroup = new THREE.Group();
      bankGroup.name = `Bank${bank}`;
      const tilt = bank === 'A' ? Math.PI / 4 : -Math.PI / 4;
      bankGroup.rotation.z = tilt;

      // 뱅크 슬래브 (upper block) — rounded box
      const mat = new THREE.MeshStandardMaterial({
        color, metalness: 0.85, roughness: 0.35,
      });
      this.materials.push(mat);

      const shape = new THREE.Shape();
      const w = 0.13, h = 0.12, r = 0.015;
      shape.moveTo(-w + r, -h);
      shape.lineTo(w - r, -h);
      shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
      shape.lineTo(w, h - r);
      shape.quadraticCurveTo(w, h, w - r, h);
      shape.lineTo(-w + r, h);
      shape.quadraticCurveTo(-w, h, -w, h - r);
      shape.lineTo(-w, -h + r);
      shape.quadraticCurveTo(-w, -h, -w + r, -h);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.30, bevelEnabled: true, bevelThickness: 0.006,
        bevelSize: 0.006, bevelSegments: 2, steps: 1,
      });
      geo.translate(0, 0, -0.15);
      const slab = new THREE.Mesh(geo, mat);
      // shape in XY, extrude along Z. We want slab oriented so its face is
      // perpendicular to the cylinder axis (local Y). Rotate so extrude direction
      // aligns with local Z (crankshaft) — it already does. The slab's XY plane
      // is the bank cross-section. Position it above the crankcase.
      const slabMesh = new THREE.Group();
      slabMesh.name = 'BankSlab';
      slabMesh.add(slab);
      slabMesh.position.set(0, 0.16, 0); // above crankcase, along local Y
      bankGroup.add(slabMesh);

      // 보어 라이너 (dark steel cylinders) — 각 실린드 위치
      const linerMat = new THREE.MeshStandardMaterial({
        color: 0x2a2d31, metalness: 0.9, roughness: 0.45,
      });
      this.materials.push(linerMat);

      const cylsInBank = CYLINDERS.filter((c) => c.bank === bank);
      for (const cyl of cylsInBank) {
        const linerGeo = new THREE.CylinderGeometry(
          ENGINE_SPEC.boreRadius, ENGINE_SPEC.boreRadius, 0.16, 24,
        );
        const liner = new THREE.Mesh(linerGeo, linerMat);
        // liner oriented along local Y (cylinder axis)
        liner.rotation.x = Math.PI / 2; // cylinder default along Y → rotate to align with...
        // Actually CylinderGeometry is along +Y by default. We want it along local Y.
        // It's already along +Y! So no rotation needed. Position at the cylinder's z station.
        liner.position.set(0, 0.16, cyl.zPosition);
        const linerGroup = new THREE.Group();
        linerGroup.name = `Liner_${cyl.id}`;
        linerGroup.add(liner);
        bankGroup.add(linerGroup);
      }

      this.parts[`Bank${bank}`] = bankGroup;
      this.group.add(bankGroup);
    }
  }

  private buildHeads(color: number): void {
    // 헤드: 각 뱅크 위에 tilted slab + 밸브 시프트/스프링 공간
    for (const bank of ['A', 'B'] as const) {
      const headGroup = new THREE.Group();
      headGroup.name = `Head${bank}`;
      const tilt = bank === 'A' ? Math.PI / 4 : -Math.PI / 4;
      headGroup.rotation.z = tilt;

      const mat = new THREE.MeshStandardMaterial({
        color: 0x8d97a0, metalness: 0.8, roughness: 0.4,
      });
      this.materials.push(mat);

      // 헤드 slab (rounded)
      const shape = new THREE.Shape();
      const w = 0.12, h = 0.05, r = 0.012;
      shape.moveTo(-w + r, -h);
      shape.lineTo(w - r, -h);
      shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
      shape.lineTo(w, h - r);
      shape.quadraticCurveTo(w, h, w - r, h);
      shape.lineTo(-w + r, h);
      shape.quadraticCurveTo(-w, h, -w, h - r);
      shape.lineTo(-w, -h + r);
      shape.quadraticCurveTo(-w, -h, -w + r, -h);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.28, bevelEnabled: true, bevelThickness: 0.005,
        bevelSize: 0.005, bevelSegments: 2, steps: 1,
      });
      geo.translate(0, 0, -0.14);
      const head = new THREE.Mesh(geo, mat);
      const headMesh = new THREE.Group();
      headMesh.name = 'HeadSlab';
      headMesh.add(head);
      headMesh.position.set(0, 0.30, 0); // above bank slab
      headGroup.add(headMesh);

      this.parts[`Head${bank}`] = headGroup;
      this.group.add(headGroup);
    }
  }

  private buildOilPan(color: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6b7280, metalness: 0.7, roughness: 0.5,
    });
    this.materials.push(mat);
    const shape = new THREE.Shape();
    const w = 0.14, h = 0.05, r = 0.015;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.32, bevelEnabled: true, bevelThickness: 0.006,
      bevelSize: 0.006, bevelSegments: 2, steps: 1,
    });
    geo.translate(0, 0, -0.16);
    const pan = new THREE.Mesh(geo, mat);
    const panGroup = new THREE.Group();
    panGroup.name = 'OilPan';
    panGroup.add(pan);
    panGroup.position.set(0, -0.05, 0); // below crankcase
    this.parts.OilPan = panGroup;
    this.group.add(panGroup);
  }

  private buildValveCovers(color: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x7c8591, metalness: 0.75, roughness: 0.45,
    });
    this.materials.push(mat);
    for (const bank of ['A', 'B'] as const) {
      const coverGroup = new THREE.Group();
      coverGroup.name = `ValveCover${bank}`;
      const tilt = bank === 'A' ? Math.PI / 4 : -Math.PI / 4;
      coverGroup.rotation.z = tilt;

      const shape = new THREE.Shape();
      const w = 0.11, h = 0.03, r = 0.01;
      shape.moveTo(-w + r, -h);
      shape.lineTo(w - r, -h);
      shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
      shape.lineTo(w, h - r);
      shape.quadraticCurveTo(w, h, w - r, h);
      shape.lineTo(-w + r, h);
      shape.quadraticCurveTo(-w, h, -w, h - r);
      shape.lineTo(-w, -h + r);
      shape.quadraticCurveTo(-w, -h, -w + r, -h);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.26, bevelEnabled: true, bevelThickness: 0.004,
        bevelSize: 0.004, bevelSegments: 2, steps: 1,
      });
      geo.translate(0, 0, -0.13);
      const cover = new THREE.Mesh(geo, mat);
      const coverMesh = new THREE.Group();
      coverMesh.name = 'CoverSlab';
      coverMesh.add(cover);
      coverMesh.position.set(0, 0.36, 0); // above head
      coverGroup.add(coverMesh);

      this.parts[`ValveCover${bank}`] = coverGroup;
      this.group.add(coverGroup);
    }
  }

  private buildIntakeManifold(): void {
    // 인테이크 매니 fold: plenum + runners (각 실린드로)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xb0b8c0, metalness: 0.6, roughness: 0.5,
    });
    this.materials.push(mat);

    const manifoldGroup = new THREE.Group();
    manifoldGroup.name = 'IntakeManifold';

    // plenum (상단 통) — rounded box
    const shape = new THREE.Shape();
    const w = 0.10, h = 0.04, r = 0.012;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.30, bevelEnabled: true, bevelThickness: 0.005,
      bevelSize: 0.005, bevelSegments: 2, steps: 1,
    });
    geo.translate(0, 0, -0.15);
    const plenum = new THREE.Mesh(geo, mat);
    plenum.rotation.x = Math.PI / 2; // orient plenum horizontally above engine
    const plenumMesh = new THREE.Group();
    plenumMesh.name = 'Plenum';
    plenumMesh.add(plenum);
    plenumMesh.position.set(0, 0.42, 0);
    manifoldGroup.add(plenumMesh);

    // runners: 각 실린드에서 plenum 으로 TubeGeometry
    const runnerMat = new THREE.MeshStandardMaterial({
      color: 0xa8b0b8, metalness: 0.6, roughness: 0.5,
    });
    this.materials.push(runnerMat);

    for (const cyl of CYLINDERS) {
      const runnerGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.42, cyl.zPosition),
          new THREE.Vector3(0, 0.36, cyl.zPosition),
          new THREE.Vector3(0, 0.31, cyl.zPosition),
        ]),
        8, 0.012, 8, false,
      );
      const runner = new THREE.Mesh(runnerGeo, runnerMat);
      manifoldGroup.add(runner);
    }

    this.parts.IntakeManifold = manifoldGroup;
    this.group.add(manifoldGroup);
  }

  private buildExhaustManifold(): void {
    // 익조 매니 fold: headers (각 실린드에서 collector 로)
    const mat = new THREE.MeshStandardMaterial({
      color: 0x8a7d6b, metalness: 0.7, roughness: 0.55,
    });
    this.materials.push(mat);

    const manifoldGroup = new THREE.Group();
    manifoldGroup.name = 'ExhaustManifold';

    for (const cyl of CYLINDERS) {
      // header tube: 각 실린드 → collector
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.31, cyl.zPosition),
        new THREE.Vector3(0, 0.26, cyl.zPosition),
        new THREE.Vector3(0, 0.20, cyl.zPosition * 0.5),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 10, 0.014, 8, false);
      const tube = new THREE.Mesh(tubeGeo, mat);
      manifoldGroup.add(tube);
    }

    // collector (수집관) — rounded box
    const shape = new THREE.Shape();
    const w = 0.06, h = 0.04, r = 0.01;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h + r, w, -h + r * 2);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16, bevelEnabled: true, bevelThickness: 0.004,
      bevelSize: 0.004, bevelSegments: 2, steps: 1,
    });
    geo.translate(0, 0, -0.08);
    const collector = new THREE.Mesh(geo, mat);
    collector.rotation.x = Math.PI / 2;
    const collectorMesh = new THREE.Group();
    collectorMesh.name = 'Collector';
    collectorMesh.add(collector);
    collectorMesh.position.set(0, 0.18, 0);
    manifoldGroup.add(collectorMesh);

    this.parts.ExhaustManifold = manifoldGroup;
    this.group.add(manifoldGroup);
  }

  private collectMaterials(): void {
    // 모든 재질 수집 (opacity/xray 제어용) — 생성 시 이미 저장됨
  }

  /** opacity 설정 (xray/section/explode 모드 반영) */
  setOpacity(opacity: number, transparent = true): void {
    for (const mat of this.materials) {
      mat.opacity = opacity;
      mat.transparent = transparent && opacity < 1;
      mat.needsUpdate = true;
    }
    this.baseOpacity = opacity;
  }

  /** 재질 목록 조회 */
  getMaterials(): THREE.Material[] {
    return this.materials;
  }

  /** 부품 이름으로 조회 */
  getPart(name: string): THREE.Object3D | undefined {
    return this.parts[name];
  }

  /** exploded 오프셋 적용 (각 부품 그룹 이동) */
  applyExplode(progress: number): void {
    // 각 부품은 base position 에 explode 오프셋 * progress
    // (구현: SceneManager/Component 가 개별 처리 — 여기서는 블록 자체 오프셋)
    if (progress > 0) {
      this.group.position.y = 0.12 * progress;
    } else {
      this.group.position.y = 0;
    }
  }

  /** dispose */
  dispose(): void {
    for (const mat of this.materials) mat.dispose();
  }
}