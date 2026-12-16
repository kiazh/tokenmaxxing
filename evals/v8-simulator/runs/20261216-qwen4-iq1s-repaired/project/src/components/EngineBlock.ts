/**
 * components/EngineBlock.ts
 *
 * SPEC §4.A: Engine Block — aluminum alloy material, two cylinder banks at 45° V-angle,
 * 8 cylinder bores, cylinder heads, crankcase, oil pan, valve covers,
 * intake manifold, exhaust manifold.
 *
 * Supports transparency control and Cutaway (Section) representation
 * so that internal components are not occluded.
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY, getCylinderAxis } from '../core/EngineKinematics';

export interface EngineBlockOptions {
  /** Whether to show the cylinder heads */
  showHead: boolean;
  /** Block opacity (0~1) */
  opacity: number;
  /** X-ray mode (block semi-transparent, internals opaque) */
  xray: boolean;
  /** Section mode — uses actual geometric clipping */
  section: boolean;
  /** Section plane (Y-Z plane, based on x=0) */
  sectionPlaneX: number;
}

/**
 * Engine Block group creation.
 * All internal components are separated into individual Object3Ds and included in this group.
 */
export class EngineBlock {
  readonly group: THREE.Group;

  private blockMeshes: THREE.Mesh[] = [];
  private headMeshes: THREE.Mesh[] = [];
  private crankcaseMeshes: THREE.Mesh[] = [];
  private oilPanMeshes: THREE.Mesh[] = [];
  private valveCoverMeshes: THREE.Mesh[] = [];
  private intakeManifoldMeshes: THREE.Mesh[] = [];
  private exhaustManifoldMeshes: THREE.Mesh[] = [];

  /** Clipping plane (Three.js clipping planes) */
  private clippingPlane: THREE.Plane;

  /** Shared materials — performance optimization (SPEC §11) */
  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'EngineBlockGroup';

    this.clippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

    this.build();
  }

  /**
   * Material caching — only one instance created for identical materials (SPEC §11: Material and Geometry sharing)
   */
  private getMaterial(key: string, params: THREE.MeshStandardMaterialParameters): THREE.Material {
    if (!this.sharedMaterials.has(key)) {
      const mat = new THREE.MeshStandardMaterial(params);
      this.sharedMaterials.set(key, mat);
    }
    return this.sharedMaterials.get(key)!;
  }

  /**
   * Cylinder bore (cylinder) creation — procedural modeling (SPEC §2: no external 3D models)
   */
  private createCylinderBore(radius: number, height: number, segments = 32): THREE.CylinderGeometry {
    return new THREE.CylinderGeometry(radius, radius, height, segments);
  }

  /**
   * Block body — V-type cylinder bank 45° tilt structure.
   * Crank axis is along local X. Bank 0 and Bank 1 are rotated around local X by +45° and +135° respectively.
   */
  private buildBlockBody(): void {
    const boreRadius = ENGINE_GEOMETRY.bore / 2; // 43mm radius
    const blockHeight = 140; // mm — realistic bank block height

    for (let bank = 0; bank < 2; bank++) {
      const bankGroup = new THREE.Group();
      bankGroup.name = `Bank${bank === 0 ? 'Left' : 'Right'}`;

      // Bank block body (BoxGeometry — procedural)
      const bankBody = new THREE.Mesh(
        new THREE.BoxGeometry(240, blockHeight, 100),
        this.getMaterial('blockAluminum', { color: 0xb8bcc4, metalness: 0.9, roughness: 0.35 })
      );
      bankBody.position.set(0, 150, 0); // Centered around local y = 150
      bankGroup.add(bankBody);
      this.blockMeshes.push(bankBody);

      // Cylinder bores (4 per bank — x offset)
      for (let i = 0; i < 4; i++) {
        const cylX = -120 + i * 80; // -120, -40, 40, 120 (mm)
        const bore = new THREE.Mesh(
          this.createCylinderBore(boreRadius, blockHeight + 20),
          this.getMaterial('bore', { color: 0x8a8f98, metalness: 0.85, roughness: 0.3 })
        );
        bore.position.set(cylX, 150, 0); // Centered at same positions
        bankGroup.add(bore);
        this.blockMeshes.push(bore);
      }

      // Bank tilt: V-type — each bank is tilted around the crank axis (local X)
      // Bank 0: +Math.PI/4 (45°), Bank 1: +3*Math.PI/4 (135°)
      bankGroup.rotation.x = bank === 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
      bankGroup.position.set(0, 0, 0); // Crankcase center

      this.group.add(bankGroup);
    }
  }

  /**
   * Cylinder heads — on top of each bank, valve cover structure.
   * Positioned at local y ~= 225 on each bank group.
   */
  private buildHeads(): void {
    for (let bank = 0; bank < 2; bank++) {
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(240, 30, 100),
        this.getMaterial('head', { color: 0xa8acb4, metalness: 0.9, roughness: 0.4 })
      );
      head.position.set(0, 225, 0); // Local y ~= 225 on each bank group
      head.name = `Head${bank}`;
      this.headMeshes.push(head);

      // Add to the bank group so it inherits the bank rotation
      const bankGroup = this.group.children.find(
        (child) => child instanceof THREE.Group && child.name === `Bank${bank === 0 ? 'Left' : 'Right'}`
      ) as THREE.Group;
      if (bankGroup) {
        bankGroup.add(head);
      } else {
        // Fallback: add directly to group if bank group not found
        this.group.add(head);
      }
    }
  }

  /**
   * Crankcase — V8 crankshaft support section
   */
  private buildCrankcase(): void {
    const crankcase = new THREE.Mesh(
      new THREE.BoxGeometry(260, 60, 110),
      this.getMaterial('crankcase', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.4 })
    );
    crankcase.position.set(0, -30, 0);
    crankcase.name = 'Crankcase';
    this.crankcaseMeshes.push(crankcase);
    this.group.add(crankcase);
  }

  /**
   * Oil pan — bottom oil pan
   */
  private buildOilPan(): void {
    const oilPan = new THREE.Mesh(
      new THREE.BoxGeometry(260, 30, 110),
      this.getMaterial('oilpan', { color: 0x8f949c, metalness: 0.85, roughness: 0.45 })
    );
    oilPan.position.set(0, -75, 0);
    oilPan.name = 'OilPan';
    this.oilPanMeshes.push(oilPan);
    this.group.add(oilPan);
  }

  /**
   * Valve covers — on top of each bank (camshaft support section).
   * Positioned at local y ~= 255, also added to bank groups.
   */
  private buildValveCovers(): void {
    for (let bank = 0; bank < 2; bank++) {
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(240, 25, 90),
        this.getMaterial('valveCover', { color: 0xb0b4bc, metalness: 0.85, roughness: 0.4 })
      );
      cover.position.set(0, 255, 0); // Local y ~= 255
      cover.name = `ValveCover${bank}`;
      this.valveCoverMeshes.push(cover);

      // Add to the bank group so it inherits the bank rotation
      const bankGroup = this.group.children.find(
        (child) => child instanceof THREE.Group && child.name === `Bank${bank === 0 ? 'Left' : 'Right'}`
      ) as THREE.Group;
      if (bankGroup) {
        bankGroup.add(cover);
      } else {
        // Fallback: add directly to group if bank group not found
        this.group.add(cover);
      }
    }
  }

  /**
   * Intake manifold — V-type center (SPEC: intake manifold)
   */
  private buildIntakeManifold(): void {
    const plenum = new THREE.Mesh(
      new THREE.BoxGeometry(200, 40, 60),
      this.getMaterial('intake', { color: 0x9ca2aa, metalness: 0.8, roughness: 0.5 })
    );
    plenum.position.set(0, 100, -70);
    plenum.name = 'IntakePlenum';
    this.intakeManifoldMeshes.push(plenum);

    // Runners (4 per bank — procedural tubes)
    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const runner = new THREE.Mesh(
          new THREE.CylinderGeometry(12, 12, 60, 16),
          this.getMaterial('runner', { color: 0x8f949c, metalness: 0.8, roughness: 0.5 })
        );
        runner.position.set(-120 + i * 80, 100, -40);
        runner.rotation.x = Math.PI / 2;
        runner.name = `Runner${bank}-${i}`;
        this.intakeManifoldMeshes.push(runner);
      }
    }

    this.group.add(...this.intakeManifoldMeshes);
  }

  /**
   * Exhaust manifold — V-type center (SPEC: exhaust manifold)
   */
  private buildExhaustManifold(): void {
    const collector = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 120, 24),
      this.getMaterial('exhaust', { color: 0x7f848c, metalness: 0.7, roughness: 0.6 })
    );
    collector.position.set(0, 100, 70);
    collector.rotation.x = Math.PI / 2;
    collector.name = 'ExhaustCollector';
    this.exhaustManifoldMeshes.push(collector);

    // Headers (4 per bank)
    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const header = new THREE.Mesh(
          new THREE.CylinderGeometry(10, 10, 50, 16),
          this.getMaterial('header', { color: 0x7f848c, metalness: 0.7, roughness: 0.6 })
        );
        header.position.set(-120 + i * 80, 100, 45);
        header.rotation.x = Math.PI / 2;
        header.name = `Header${bank}-${i}`;
        this.exhaustManifoldMeshes.push(header);
      }
    }

    this.group.add(...this.exhaustManifoldMeshes);
  }

  /** Full block configuration */
  private build(): void {
    this.buildBlockBody();
    this.buildHeads();
    this.buildCrankcase();
    this.buildOilPan();
    this.buildValveCovers();
    this.buildIntakeManifold();
    this.buildExhaustManifold();

    // Clipping plane initialization (Section View — SPEC §8 advanced feature)
    this.applyClipping(false);
  }

  /**
   * Section clipping application — actual geometric clipping (SPEC §8: "distinguished from simply hiding parts")
   */
  applyClipping(enabled: boolean, planeX = 0): void {
    this.clippingPlane.constant = planeX;
    const planes = enabled ? [this.clippingPlane] : [];
    
    // Include all mesh categories in clipping
    for (const mesh of [
      ...this.blockMeshes,
      ...this.headMeshes,
      ...this.crankcaseMeshes,
      ...this.oilPanMeshes,
      ...this.valveCoverMeshes,
      ...this.intakeManifoldMeshes,
      ...this.exhaustManifoldMeshes
    ]) {
      (mesh.material as THREE.Material).clippingPlanes = planes;
      (mesh.material as THREE.Material).clipShadows = enabled;
    }
  }

  /**
   * Display option updates (SPEC §8: model display options)
   */
  updateOptions(opts: EngineBlockOptions): void {
    // Head visibility — hide/show heads and valve covers
    for (const head of this.headMeshes) head.visible = opts.showHead;
    for (const cover of this.valveCoverMeshes) cover.visible = opts.showHead;

    // Transparency — X-ray mode makes block semi-transparent
    const opacity = opts.xray ? 0.22 : opts.opacity;
    
    // Apply transparency to all outer shell meshes
    for (const mesh of [
      ...this.blockMeshes,
      ...this.headMeshes,
      ...this.crankcaseMeshes,
      ...this.oilPanMeshes,
      ...this.valveCoverMeshes,
      ...this.intakeManifoldMeshes,
      ...this.exhaustManifoldMeshes
    ]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
      mat.depthWrite = !opts.xray && opacity >= 0.99;
    }

    // Section clipping
    this.applyClipping(opts.section, opts.sectionPlaneX);
  }

  /** Material cleanup (Geometry regeneration prohibited — SPEC §11) */
  dispose(): void {
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
  }
}