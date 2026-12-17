import * as THREE from 'three';
import { ENGINE, degToRad } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';
import type { EngineKinematics } from '../core/EngineKinematics.js';

/**
 * Builds the static outer structure of the V8 engine block: crankcase,
 * cylinder banks with bores, heads, oil pan, valve covers, intake and
 * exhaust manifolds. All parts are generated procedurally in code.
 */
export class EngineBlock {
  readonly group = new THREE.Group();

  private bankAGroup = new THREE.Group();
  private bankBGroup = new THREE.Group();
  private headAGroup = new THREE.Group();
  private headBGroup = new THREE.Group();
  private crankcaseGroup = new THREE.Group();
  private oilPanGroup = new THREE.Group();
  private valveCoverAGroup = new THREE.Group();
  private valveCoverBGroup = new THREE.Group();
  private intakeManifoldGroup = new THREE.Group();
  private exhaustManifoldGroup = new THREE.Group();

  /** Materials whose opacity can be changed. */
  private opacityMaterials: THREE.Material[] = [];
  /** Clipping planes used for the section view. */
  private clippingPlanes: THREE.Plane[] = [];

  constructor(
    private materials: MaterialLibrary,
    private kinematics: EngineKinematics,
  ) {
    this.build();
    this.group.add(
      this.crankcaseGroup,
      this.oilPanGroup,
      this.bankAGroup,
      this.bankBGroup,
      this.headAGroup,
      this.headBGroup,
      this.valveCoverAGroup,
      this.valveCoverBGroup,
      this.intakeManifoldGroup,
      this.exhaustManifoldGroup,
    );
  }

  private build(): void {
    this.buildCrankcase();
    this.buildOilPan();
    this.buildBank('A', this.bankAGroup);
    this.buildBank('B', this.bankBGroup);
    this.buildHead('A', this.headAGroup);
    this.buildHead('B', this.headBGroup);
    this.buildValveCovers();
    this.buildIntakeManifold();
    this.buildExhaustManifold();
  }

  /** Create a beveled box using ExtrudeGeometry for curved-surface detail. */
  private beveledBox(w: number, h: number, d: number, bevel = 0.01): THREE.Mesh {
    const shape = new THREE.Shape();
    const hw = w / 2, hh = h / 2;
    shape.moveTo(-hw + bevel, -hh);
    shape.lineTo(hw - bevel, -hh);
    shape.quadraticCurveTo(hw, -hh + bevel, hw, -hh + bevel);
    shape.lineTo(hw, hh - bevel);
    shape.quadraticCurveTo(hw, hh - bevel, hw - bevel, hh);
    shape.lineTo(-hw + bevel, hh);
    shape.quadraticCurveTo(-hw, hh - bevel, -hw, hh - bevel);
    shape.lineTo(-hw, -hh + bevel);
    shape.quadraticCurveTo(-hw, -hh + bevel, -hw + bevel, -hh);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: d, bevelEnabled: true, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 3, curveSegments: 8,
    });
    geo.translate(0, 0, -d / 2);
    const mesh = new THREE.Mesh(geo, this.materials.castAluminum);
    return mesh;
  }

  private buildCrankcase(): void {
    // Lower block containing the crankshaft. ExtrudeGeometry extrudes along
    // +Z, so width=X, height=Y, depth=Z already gives the desired orientation.
    const caseMesh = this.beveledBox(0.44, 0.26, 0.7, 0.02);
    caseMesh.position.set(0, -0.13, 0);
    this.crankcaseGroup.add(caseMesh);

    // Main bearing caps and bolt bosses for detail.
    const capGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16);
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.16;
      const cap = new THREE.Mesh(capGeo, this.materials.darkSteel);
      cap.position.set(0, 0.02, z);
      cap.rotation.x = Math.PI / 2;
      this.crankcaseGroup.add(cap);
    }
  }

  private buildOilPan(): void {
    const pan = this.beveledBox(0.4, 0.16, 0.66, 0.03);
    pan.position.set(0, -0.28, 0);
    this.oilPanGroup.add(pan);
    // Drain plug detail.
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 12), this.materials.copper);
    plug.position.set(0.18, -0.36, 0.2);
    plug.rotation.z = Math.PI / 2;
    this.oilPanGroup.add(plug);
  }

  private buildBank(bank: 'A' | 'B', group: THREE.Group): void {
    const halfBank = degToRad(ENGINE.halfBankAngleDeg);
    // Rotate the bank group so its local +Y aligns with the cylinder axis.
    group.rotation.z = bank === 'A' ? halfBank : -halfBank;

    // Bank block (aluminum) rising from the crankcase to the head deck.
    const bankH = 0.34;
    const bankMesh = this.beveledBox(0.2, bankH, 0.68, 0.02);
    bankMesh.position.set(0, bankH / 2, 0);
    group.add(bankMesh);

    // Cylinder liners (bores) inside the bank. Their axis is local +Y which
    // already aligns with the cylinder axis after the group rotation.
    const linerGeo = new THREE.CylinderGeometry(
      ENGINE.boreDiameterM / 2 + 0.002,
      ENGINE.boreDiameterM / 2 + 0.002,
      0.14, 24, 1, true,
    );
    const linerMat = this.materials.darkSteel;
    for (let i = 0; i < 4; i++) {
      const slot = i; // 0..3 within the bank
      const z = (slot - 1.5) * ENGINE.cylinderPitchM;
      const liner = new THREE.Mesh(linerGeo, linerMat);
      liner.position.set(0, ENGINE.rodLengthM, z);
      group.add(liner);
    }
  }

  private buildHead(bank: 'A' | 'B', group: THREE.Group): void {
    const halfBank = degToRad(ENGINE.halfBankAngleDeg);
    group.rotation.z = bank === 'A' ? halfBank : -halfBank;
    // Head sits on top of the bank.
    const headMesh = this.beveledBox(0.2, 0.1, 0.68, 0.02);
    headMesh.position.set(0, 0.05, 0);
    group.add(headMesh);
  }

  private buildValveCovers(): void {
    // Valve covers sit on top of each head (where the camshafts live).
    for (const [bank, g] of [['A', this.valveCoverAGroup], ['B', this.valveCoverBGroup]] as const) {
      const halfBank = degToRad(ENGINE.halfBankAngleDeg);
      g.rotation.z = bank === 'A' ? halfBank : -halfBank;
      const cover = this.beveledBox(0.18, 0.06, 0.6, 0.02);
      cover.position.set(0, 0.13, 0);
      g.add(cover);
    }
  }

  private buildIntakeManifold(): void {
    // Plenum and runners on the intake side (right bank outer surface).
    const plenum = this.beveledBox(0.14, 0.1, 0.6, 0.03);
    plenum.position.set(0.28, 0.16, 0);
    this.intakeManifoldGroup.add(plenum);

    // Runners connecting the plenum to each cylinder's intake port.
    const runnerGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.2, 12);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * ENGINE.cylinderPitchM;
      const runner = new THREE.Mesh(runnerGeo, this.materials.aluminum);
      runner.position.set(0.2, 0.1, z);
      runner.rotation.z = Math.PI / 6;
      this.intakeManifoldGroup.add(runner);
    }
  }

  private buildExhaustManifold(): void {
    // Headers collecting from the exhaust ports into a collector.
    const headerGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.25, 12);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * ENGINE.cylinderPitchM;
      const header = new THREE.Mesh(headerGeo, this.materials.darkSteel);
      header.position.set(-0.2, 0.1, z);
      header.rotation.z = -Math.PI / 6;
      this.exhaustManifoldGroup.add(header);
    }
    // Collector merging the headers.
    const collector = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.3, 16),
      this.materials.darkSteel,
    );
    collector.position.set(-0.28, 0.05, 0);
    collector.rotation.x = Math.PI / 2;
    this.exhaustManifoldGroup.add(collector);
  }

  /** Set the opacity of all block materials. */
  setOpacity(value: number): void {
    for (const m of this.opacityMaterials) {
      m.transparent = value < 1;
      m.opacity = value;
    }
  }

  /** Enable or disable a geometric cutaway using clipping planes. */
  setCutaway(enabled: boolean): void {
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    this.clippingPlanes = enabled ? [plane] : [];
    for (const m of this.opacityMaterials) {
      m.clippingPlanes = this.clippingPlanes;
      m.clipShadows = true;
    }
  }

  /** Toggle visibility of a sub-structure by name. */
  setVisible(name: string, visible: boolean): void {
    const map: Record<string, THREE.Group> = {
      crankcase: this.crankcaseGroup,
      oilPan: this.oilPanGroup,
      bankA: this.bankAGroup,
      bankB: this.bankBGroup,
      headA: this.headAGroup,
      headB: this.headBGroup,
      valveCoverA: this.valveCoverAGroup,
      valveCoverB: this.valveCoverBGroup,
      intakeManifold: this.intakeManifoldGroup,
      exhaustManifold: this.exhaustManifoldGroup,
    };
    const g = map[name];
    if (g) g.visible = visible;
  }

  dispose(): void {
    // Geometry is shared where possible; materials come from the library.
  }
}