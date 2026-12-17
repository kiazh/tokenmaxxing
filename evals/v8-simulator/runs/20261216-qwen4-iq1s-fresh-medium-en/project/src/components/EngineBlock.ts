/**
 * EngineBlock.ts
 *
 * Builds the engine block structure: cylinder banks, heads, crankcase,
 * oil pan, valve covers, intake/exhaust manifolds.
 *
 * All geometry is procedural (no external 3D models).
 * Supports opacity control and cutaway representation.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

/** Material palette for the engine block assembly */
export interface BlockMaterials {
  aluminum: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  manifold: THREE.MeshStandardMaterial;
}

/**
 * EngineBlock — creates the full outer engine structure as an Object3D group.
 */
export class EngineBlock {
  public group: THREE.Group;
  private materials: BlockMaterials;

  // Sub-parts for visibility toggling
  private blockParts: THREE.Object3D[] = [];
  private headParts: THREE.Object3D[] = [];
  private crankcaseParts: THREE.Object3D[] = [];
  private oilPanParts: THREE.Object3D[] = [];
  private valveCoverParts: THREE.Object3D[] = [];
  private intakeManifoldParts: THREE.Object3D[] = [];
  private exhaustManifoldParts: THREE.Object3D[] = [];

  constructor(materials: BlockMaterials) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'EngineBlock';

    this.buildCylinderBanks();
    this.buildCylinderHeads();
    this.buildCrankcase();
    this.buildOilPan();
    this.buildValveCovers();
    this.buildIntakeManifold();
    this.buildExhaustManifold();
  }

  /**
   * Build the two cylinder banks (45° V configuration).
   */
  private buildCylinderBanks(): void {
    const bankAngle = ENGINE_SPEC.BANK_ANGLE;
    const bankGroups: THREE.Group[] = [];

    for (let bank = 0; bank < 2; bank++) {
      const bankGroup = new THREE.Group();
      bankGroup.name = bank === 0 ? 'BankLeft' : 'BankRight';
      const tiltSign = bank === 0 ? 1 : -1;

      // Bank block: a tilted box representing the cylinder bank
      const bankBlock = this.createBankBlock(tiltSign);
      bankGroup.add(bankBlock);

      // Apply bank tilt
      bankGroup.rotation.z = (bankAngle * Math.PI / 180) * tiltSign;
      bankGroups.push(bankGroup);
    }

    this.group.add(...bankGroups);
    this.blockParts = bankGroups;
  }

  /**
   * Create a single cylinder bank block with 4 cylinder bores.
   */
  private createBankBlock(tiltSign: number): THREE.Object3D {
    const bankGroup = new THREE.Group();

    // Main bank body — a rounded box
    const bankBody = this.createRoundedBox(
      0.9, 1.4, 1.2, // width, height, depth
      0.08, // bevel radius
      this.materials.aluminum
    );
    bankGroup.add(bankBody);

    // Cylinder bores — 4 holes represented as recessed cylinders
    const borePositions = [
      new THREE.Vector3(0, 0.3, -0.45),
      new THREE.Vector3(0, 0.3, -0.15),
      new THREE.Vector3(0, 0.3, 0.15),
      new THREE.Vector3(0, 0.3, 0.45),
    ];

    for (const pos of borePositions) {
      const bore = this.createCylinderBore(0.28, 0.6, this.materials.castIron);
      bore.position.copy(pos);
      bankGroup.add(bore);
    }

    return bankGroup;
  }

  /**
   * Create a cylinder bore (recessed hole representation).
   */
  private createCylinderBore(radius: number, height: number, material: THREE.Material): THREE.Object3D {
    const group = new THREE.Group();

    // Outer ring (bore wall)
    const ringGeo = new THREE.CylinderGeometry(radius, radius, height, 24);
    const ring = new THREE.Mesh(ringGeo, material);
    group.add(ring);

    return group;
  }

  /**
   * Build the cylinder heads for both banks.
   */
  private buildCylinderHeads(): void {
    const headGroups: THREE.Group[] = [];

    for (let bank = 0; bank < 2; bank++) {
      const headGroup = new THREE.Group();
      headGroup.name = bank === 0 ? 'HeadLeft' : 'HeadRight';
      const tiltSign = bank === 0 ? 1 : -1;

      // Head body
      const headBody = this.createRoundedBox(
        0.9, 0.5, 1.2,
        0.06,
        this.materials.aluminum
      );
      headGroup.add(headBody);

      // Valve cover on top
      const valveCover = this.createValveCover(this.materials.aluminum);
      valveCover.position.y = 0.3;
      headGroup.add(valveCover);

      headGroup.rotation.z = (ENGINE_SPEC.BANK_ANGLE * Math.PI / 180) * tiltSign;
      headGroups.push(headGroup);
    }

    this.group.add(...headGroups);
    this.headParts = headGroups;
  }

  /**
   * Build the crankcase (lower engine block).
   */
  private buildCrankcase(): void {
    const crankcase = this.createRoundedBox(
      1.0, 0.6, 1.4,
      0.08,
      this.materials.aluminum
    );
    crankcase.position.y = -0.5;
    crankcase.name = 'Crankcase';
    this.group.add(crankcase);
    this.crankcaseParts = [crankcase];
  }

  /**
   * Build the oil pan.
   */
  private buildOilPan(): void {
    const oilPan = this.createRoundedBox(
      0.8, 0.3, 1.2,
      0.06,
      this.materials.steel
    );
    oilPan.position.y = -0.9;
    oilPan.name = 'OilPan';
    this.group.add(oilPan);
    this.oilPanParts = [oilPan];
  }

  /**
   * Build valve covers for both banks.
   */
  private buildValveCovers(): void {
    const coverGroups: THREE.Group[] = [];

    for (let bank = 0; bank < 2; bank++) {
      const coverGroup = new THREE.Group();
      coverGroup.name = bank === 0 ? 'ValveCoverLeft' : 'ValveCoverRight';
      const tiltSign = bank === 0 ? 1 : -1;

      const cover = this.createRoundedBox(
        0.7, 0.25, 1.0,
        0.05,
        this.materials.aluminum
      );
      coverGroup.add(cover);

      coverGroup.rotation.z = (ENGINE_SPEC.BANK_ANGLE * Math.PI / 180) * tiltSign;
      coverGroups.push(coverGroup);
    }

    this.group.add(...coverGroups);
    this.valveCoverParts = coverGroups;
  }

  /**
   * Build the intake manifold (plenum + runners).
   */
  private buildIntakeManifold(): void {
    const manifold = new THREE.Group();
    manifold.name = 'IntakeManifold';

    // Plenum — a curved box on top
    const plenum = this.createRoundedBox(
      0.6, 0.3, 1.4,
      0.08,
      this.materials.manifold
    );
    plenum.position.set(0, 0.9, 0);
    manifold.add(plenum);

    // Runners — tubes connecting plenum to each bank
    for (let bank = 0; bank < 2; bank++) {
      const tiltSign = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const runner = this.createRunnerTube(
          0.12, 0.5,
          this.materials.manifold
        );
        runner.position.set(
          tiltSign * 0.3,
          0.7 + i * 0.05,
          -0.45 + i * 0.3
        );
        runner.rotation.z = (ENGINE_SPEC.BANK_ANGLE * Math.PI / 180) * tiltSign;
        manifold.add(runner);
      }
    }

    this.group.add(manifold);
    this.intakeManifoldParts = [manifold];
  }

  /**
   * Build the exhaust manifold (headers).
   */
  private buildExhaustManifold(): void {
    const manifold = new THREE.Group();
    manifold.name = 'ExhaustManifold';

    // Collectors — pipes from each bank merging into a collector
    for (let bank = 0; bank < 2; bank++) {
      const tiltSign = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const header = this.createHeaderPipe(
          0.1, 0.6,
          this.materials.steel
        );
        header.position.set(
          tiltSign * 0.35,
          -0.2 + i * 0.05,
          -0.45 + i * 0.3
        );
        header.rotation.z = (ENGINE_SPEC.BANK_ANGLE * Math.PI / 180) * tiltSign;
        manifold.add(header);
      }

      // Collector box
      const collector = this.createRoundedBox(
        0.25, 0.3, 1.2,
        0.06,
        this.materials.steel
      );
      collector.position.set(tiltSign * 0.4, -0.3, 0);
      manifold.add(collector);
    }

    this.group.add(manifold);
    this.exhaustManifoldParts = [manifold];
  }

  /* ------------------------------------------------------------------ */
  /* Helper: procedural geometry builders                               */
  /* ------------------------------------------------------------------ */

  /**
   * Create a rounded box using ExtrudeGeometry with bevel.
   */
  private createRoundedBox(
    width: number, height: number, depth: number,
    bevelRadius: number, material: THREE.Material
  ): THREE.Mesh {
    const shape = new THREE.Shape();
    const w = width / 2, h = height / 2;
    const r = Math.min(bevelRadius, w, h);

    // Rounded rectangle shape
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h, w, -h + r);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);

    const extrudeSettings = {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: bevelRadius * 0.5,
      bevelSize: bevelRadius * 0.3,
      bevelSegments: 3,
      steps: 1,
    };

    const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  /**
   * Create a tube/runner geometry.
   */
  private createRunnerTube(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 16);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create a header pipe (exhaust).
   */
  private createHeaderPipe(radius: number, length: number, material: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 12);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Create a valve cover shape.
   */
  private createValveCover(material: THREE.Material): THREE.Mesh {
    return this.createRoundedBox(0.6, 0.2, 0.9, 0.05, material);
  }

  /* ------------------------------------------------------------------ */
  /* Public API: visibility and opacity control                         */
  /* ------------------------------------------------------------------ */

  /** Get all block sub-parts for visibility toggling. */
  getBlockParts(): THREE.Object3D[] { return this.blockParts; }
  getHeadParts(): THREE.Object3D[] { return this.headParts; }
  getCrankcaseParts(): THREE.Object3D[] { return this.crankcaseParts; }
  getOilPanParts(): THREE.Object3D[] { return this.oilPanParts; }
  getValveCoverParts(): THREE.Object3D[] { return this.valveCoverParts; }
  getIntakeManifoldParts(): THREE.Object3D[] { return this.intakeManifoldParts; }
  getExhaustManifoldParts(): THREE.Object3D[] { return this.exhaustManifoldParts; }

  /**
   * Set opacity on all materials in the block.
   * @param opacity - 0..1
   * @param transparent - whether to enable transparency
   */
  setOpacity(opacity: number, transparent: boolean = true): void {
    for (const mat of Object.values(this.materials)) {
      mat.opacity = opacity;
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
  }

  /**
   * Apply a clipping plane to the block for section view.
   * @param plane - THREE.Plane to clip against
   */
  setClippingPlane(plane: THREE.Plane | null): void {
    for (const mat of Object.values(this.materials)) {
      mat.clippingPlanes = plane ? [plane] : [];
      mat.needsUpdate = true;
    }
  }

  /**
   * Toggle visibility of a specific sub-part group.
   */
  setPartVisible(parts: THREE.Object3D[], visible: boolean): void {
    for (const part of parts) {
      part.visible = visible;
    }
  }
}