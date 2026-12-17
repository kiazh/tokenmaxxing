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
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
  private boreMeshes: THREE.Mesh[] = [];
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

  /** Shared geometries for repeated small parts */
  private sharedGeometries: Map<string, THREE.BufferGeometry> = new Map();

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
   * Geometry caching — reuse geometries for small repeated parts
   */
  private getGeometry(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    if (!this.sharedGeometries.has(key)) {
      const geo = factory();
      this.sharedGeometries.set(key, geo);
    }
    return this.sharedGeometries.get(key)!;
  }

  /**
   * Cylinder bore (cylinder) creation — procedural modeling (SPEC §2: no external 3D models)
   */
  private createCylinderBore(radius: number, height: number, segments = 32): THREE.CylinderGeometry {
    return new THREE.CylinderGeometry(radius, radius, height, segments);
  }

  /**
   * Set shadow flags on a mesh
   */
  private setShadow(mesh: THREE.Mesh, cast = true, receive = true): void {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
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

      // Bank block body (RoundedBoxGeometry — beveled edges)
      const bankBody = new THREE.Mesh(
        new RoundedBoxGeometry(240, blockHeight, 100, 4, 6),
        this.getMaterial('blockAluminum', { color: 0x66717d, metalness: 0.85, roughness: 0.42 })
      );
      bankBody.position.set(0, 150, 0); // Centered around local y = 150
      bankBody.name = `BankBody${bank}`;
      this.setShadow(bankBody);
      bankGroup.add(bankBody);
      this.blockMeshes.push(bankBody);

      // Cylinder bores (4 per bank — x offset)
      for (let i = 0; i < 4; i++) {
        const cylX = -120 + i * 80; // -120, -40, 40, 120 (mm)
        const bore = new THREE.Mesh(
          this.createCylinderBore(boreRadius, blockHeight + 20),
          this.getMaterial('bore', { color: 0x2f353c, metalness: 0.8, roughness: 0.35 })
        );
        bore.position.set(cylX, 150, 0); // Centered at same positions
        bore.name = `Bore${bank}-${i}`;
        this.setShadow(bore, false, true);
        bankGroup.add(bore);
        this.boreMeshes.push(bore);
      }

      // Vertical ribs/gussets on outer faces of each bank
      const ribGeo = this.getGeometry('rib', () => new RoundedBoxGeometry(8, 120, 6, 2, 2));
      for (let r = 0; r < 3; r++) {
        const ribX = -80 + r * 80; // Three ribs spaced along X
        const rib = new THREE.Mesh(
          ribGeo,
          this.getMaterial('rib', { color: 0x5a6470, metalness: 0.8, roughness: 0.48 })
        );
        rib.position.set(ribX, 150, -53); // On outer face (negative Z side)
        rib.name = `Rib${bank}-${r}`;
        this.setShadow(rib);
        bankGroup.add(rib);
        this.blockMeshes.push(rib);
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
    // Head bolt geometry (shared)
    const boltGeo = this.getGeometry('headBolt', () => new THREE.CylinderGeometry(4, 4, 10, 8));
    const boltMat = this.getMaterial('bolt', { color: 0x3a424a, metalness: 0.7, roughness: 0.5 });

    for (let bank = 0; bank < 2; bank++) {
      // Rounded head body
      const head = new THREE.Mesh(
        new RoundedBoxGeometry(240, 30, 100, 3, 4),
        this.getMaterial('head', { color: 0x7c8795, metalness: 0.85, roughness: 0.38 })
      );
      head.position.set(0, 225, 0); // Local y ~= 225 on each bank group
      head.name = `Head${bank}`;
      this.setShadow(head);
      this.headMeshes.push(head);

      // Head bolts — small cylinders along the edges (local to parent mesh)
      for (let b = 0; b < 6; b++) {
        const boltX = -100 + b * 40;
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        bolt.position.set(boltX, 14, -44); // Near top outer edge of the head (local coords)
        bolt.name = `HeadBolt${bank}-${b}`;
        this.setShadow(bolt, false, true);
        head.add(bolt);
      }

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
      new RoundedBoxGeometry(260, 60, 110, 3, 5),
      this.getMaterial('crankcase', { color: 0x4a535d, metalness: 0.8, roughness: 0.45 })
    );
    crankcase.position.set(0, -30, 0);
    crankcase.name = 'Crankcase';
    this.setShadow(crankcase);
    this.crankcaseMeshes.push(crankcase);
    this.group.add(crankcase);

    // Crankcase ribs for structural detail
    const ribGeo = this.getGeometry('crankRib', () => new RoundedBoxGeometry(6, 50, 8, 2, 1.5));
    const ribMat = this.getMaterial('crankRib', { color: 0x3e4750, metalness: 0.75, roughness: 0.5 });
    for (let r = 0; r < 4; r++) {
      const ribX = -100 + r * 66;
      const rib = new THREE.Mesh(ribGeo, ribMat);
      rib.position.set(ribX, -30, -58);
      rib.name = `CrankRib${r}`;
      this.setShadow(rib);
      crankcase.add(rib);
    }
  }

  /**
   * Oil pan — bottom oil pan with rounded sump
   */
  private buildOilPan(): void {
    // Main oil pan body
    const oilPan = new THREE.Mesh(
      new RoundedBoxGeometry(260, 30, 110, 3, 4),
      this.getMaterial('oilpan', { color: 0x3a424a, metalness: 0.7, roughness: 0.5 })
    );
    oilPan.position.set(0, -75, 0);
    oilPan.name = 'OilPan';
    this.setShadow(oilPan);
    this.oilPanMeshes.push(oilPan);
    this.group.add(oilPan);

    // Sump extension — deeper section below the pan for oil capacity
    const sump = new THREE.Mesh(
      new RoundedBoxGeometry(120, 25, 80, 3, 4),
      this.getMaterial('oilSump', { color: 0x2e363e, metalness: 0.7, roughness: 0.55 })
    );
    sump.position.set(0, -100, 0);
    sump.name = 'OilSump';
    this.setShadow(sump);
    oilPan.add(sump);
  }

  /**
   * Valve covers — on top of each bank (camshaft support section).
   * Positioned at local y ~= 255, also added to bank groups.
   */
  private buildValveCovers(): void {
    for (let bank = 0; bank < 2; bank++) {
      const cover = new THREE.Mesh(
        new RoundedBoxGeometry(240, 25, 90, 3, 4),
        this.getMaterial('valveCover', { color: 0x4f5964, metalness: 0.8, roughness: 0.45 })
      );
      cover.position.set(0, 255, 0); // Local y ~= 255
      cover.name = `ValveCover${bank}`;
      this.setShadow(cover);
      this.valveCoverMeshes.push(cover);

      // Valve cover bolt pattern — small cylinders on edges (local to parent mesh)
      const boltGeo = this.getGeometry('vcBolt', () => new THREE.CylinderGeometry(3.5, 3.5, 8, 8));
      const boltMat = this.getMaterial('vcBolt', { color: 0x2e363e, metalness: 0.7, roughness: 0.5 });
      for (let b = 0; b < 4; b++) {
        const boltX = -80 + b * 53;
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        bolt.position.set(boltX, 14, -38); // On top/perimeter of the cover (local coords)
        bolt.name = `VCBolt${bank}-${b}`;
        this.setShadow(bolt, false, true);
        cover.add(bolt);
      }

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
    // Central plenum with rounded edges
    const plenum = new THREE.Mesh(
      new RoundedBoxGeometry(200, 40, 60, 3, 5),
      this.getMaterial('intake', { color: 0x75808d, metalness: 0.75, roughness: 0.5 })
    );
    plenum.position.set(0, 100, -70);
    plenum.name = 'IntakePlenum';
    this.setShadow(plenum);
    this.intakeManifoldMeshes.push(plenum);

    // Runners — one per cylinder, cylinders along X toward each bank
    const runnerGeo = this.getGeometry('runner', () => new THREE.CylinderGeometry(12, 12, 60, 16));
    const runnerMat = this.getMaterial('runner', { color: 0x75808d, metalness: 0.75, roughness: 0.5 });

    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const runner = new THREE.Mesh(runnerGeo, runnerMat);
        const cylX = -120 + i * 80;
        // Position runners between plenum and cylinder head area
        runner.position.set(cylX, 100, -40);
        runner.rotation.x = Math.PI / 2; // Align along X (crank axis)
        runner.name = `Runner${bank}-${i}`;
        this.setShadow(runner);
        this.intakeManifoldMeshes.push(runner);
      }
    }

    this.group.add(...this.intakeManifoldMeshes);
  }

  /**
   * Exhaust manifold — V-type center (SPEC: exhaust manifold)
   */
  private buildExhaustManifold(): void {
    // Collector with rounded edges
    const collector = new THREE.Mesh(
      new RoundedBoxGeometry(60, 40, 120, 3, 5),
      this.getMaterial('exhaust', { color: 0x8d735d, metalness: 0.8, roughness: 0.42 })
    );
    collector.position.set(0, 100, 70);
    collector.name = 'ExhaustCollector';
    this.setShadow(collector);
    this.exhaustManifoldMeshes.push(collector);

    // Headers — one per cylinder, cylinders along X toward each bank outer side
    const headerGeo = this.getGeometry('header', () => new THREE.CylinderGeometry(10, 10, 50, 16));
    const headerMat = this.getMaterial('header', { color: 0x8d735d, metalness: 0.8, roughness: 0.42 });

    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const header = new THREE.Mesh(headerGeo, headerMat);
        const cylX = -120 + i * 80;
        // Position headers between collector and cylinder head area
        header.position.set(cylX, 100, 45);
        header.rotation.x = Math.PI / 2; // Align along X (crank axis)
        header.name = `Header${bank}-${i}`;
        this.setShadow(header);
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
      ...this.boreMeshes,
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
    const opacity = opts.opacity;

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
      mat.transparent = opacity < 0.999;
      mat.opacity = opacity;
      mat.depthWrite = opacity >= 0.999;
    }

    // Bore tubes — hide in X-ray so pistons/rods are not occluded by opaque bores
    for (const bore of this.boreMeshes) bore.visible = !opts.xray;

    // Section clipping
    this.applyClipping(opts.section, opts.sectionPlaneX);
  }

  /** Material cleanup (Geometry regeneration prohibited — SPEC §11) */
  dispose(): void {
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();

    for (const geo of this.sharedGeometries.values()) geo.dispose();
    this.sharedGeometries.clear();
  }
}