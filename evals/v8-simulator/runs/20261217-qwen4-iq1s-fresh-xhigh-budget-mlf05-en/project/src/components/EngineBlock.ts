import * as THREE from "three";
import { ENGINE_SPECS, type CylinderKinematics } from "../core/EngineKinematics";

/** Shared block materials */
export interface BlockMaterials {
  aluminum: THREE.Material;
  steel: THREE.Material;
  castIron: THREE.Material;
}

/** Sub-parts of the engine block that can be toggled independently */
export type BlockSubpart =
  | "block"
  | "cylinderHeads"
  | "crankcase"
  | "oilPan"
  | "valveCovers"
  | "intakeManifold"
  | "exhaustManifold";

/**
 * Procedural V8 engine block.
 * Both banks tilted at 45 degrees, 8 cylinder bores, cylinder heads,
 * crankcase, oil pan, valve covers, intake and exhaust manifolds.
 * Supports opacity control, subpart visibility, and geometric clipping
 * for the section (cutaway) view.
 */
export class EngineBlock {
  readonly group: THREE.Group;
  private subparts: Map<BlockSubpart, THREE.Group> = new Map();
  private clippingPlanes: THREE.Plane[] = [];

  constructor(cyls: CylinderKinematics[], mats: BlockMaterials) {
    this.group = new THREE.Group();
    this.group.name = "engine-block";

    const bankAngleRad = (ENGINE_SPECS.bankAngleDeg * Math.PI) / 180;
    const sinB = Math.sin(bankAngleRad);
    const cosB = Math.cos(bankAngleRad);

    // Bank directions
    const uA = new THREE.Vector3(sinB, cosB, 0); // left bank (+X)
    const uB = new THREE.Vector3(-sinB, cosB, 0); // right bank (-X)

    // --- Engine block body (V-shaped structure) ---
    this.buildBlockBody(uA, uB, mats.aluminum);

    // --- Crankcase (lower part of the block) ---
    this.buildCrankcase(mats.aluminum);

    // --- Oil pan ---
    this.buildOilPan(mats.castIron);

    // --- Cylinder heads (one per bank) ---
    this.buildCylinderHeads(uA, uB, mats.aluminum);

    // --- Valve covers (one per bank) ---
    this.buildValveCovers(uA, uB, mats.aluminum);

    // --- Intake manifold (between the banks, on top) ---
    this.buildIntakeManifold(mats.steel);

    // --- Exhaust manifolds (outside each bank) ---
    this.buildExhaustManifolds(uA, uB, mats.steel);

    // --- Bore liners (8 cylinders representing the bores) ---
    this.buildBoreLiners(cyls, uA, uB, mats.steel);

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private buildBlockBody(uA: THREE.Vector3, uB: THREE.Vector3, mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "block";

    // Central V valley (the space between the banks)
    const valleyGeo = new THREE.BoxGeometry(30, 60, 140);
    const valley = new THREE.Mesh(valleyGeo, mat);
    valley.position.set(0, 30, 0);
    g.add(valley);

    // Bank walls (tilted slabs representing each bank)
    for (const [u, side] of [[uA, 1], [uB, -1]] as const) {
      const bankGeo = new THREE.BoxGeometry(40, 70, 150);
      const bank = new THREE.Mesh(bankGeo, mat);
      // Position the bank along its axis direction
      bank.position.copy(u.clone().multiplyScalar(38));
      bank.position.y += 35;
      // Tilt the bank to align with the cylinder axis
      const tiltQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * (ENGINE_SPECS.bankAngleDeg * Math.PI / 180));
      bank.quaternion.copy(tiltQuat);
      g.add(bank);
    }

    this.subparts.set("block", g);
    this.group.add(g);
  }

  private buildCrankcase(mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "crankcase";

    // Lower crankcase (box below the block)
    const geo = new THREE.BoxGeometry(70, 40, 150);
    const crankcaseMesh = new THREE.Mesh(geo, mat);
    crankcaseMesh.position.set(0, -30, 0);
    g.add(crankcaseMesh);

    this.subparts.set("crankcase", g);
    this.group.add(g);
  }

  private buildOilPan(mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "oil-pan";

    // Oil pan (sump) below the crankcase
    const geo = new THREE.BoxGeometry(60, 25, 140);
    const pan = new THREE.Mesh(geo, mat);
    pan.position.set(0, -60, 0);
    g.add(pan);

    // Oil pan drain plug (visual)
    const plugGeo = new THREE.CylinderGeometry(4, 4, 6, 12);
    const plug = new THREE.Mesh(plugGeo, mat);
    plug.rotation.x = Math.PI / 2;
    plug.position.set(0, -70, 60);
    g.add(plug);

    this.subparts.set("oilPan", g);
    this.group.add(g);
  }

  private buildCylinderHeads(uA: THREE.Vector3, uB: THREE.Vector3, mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "cylinder-heads";

    for (const [u, side] of [[uA, 1], [uB, -1]] as const) {
      const headGeo = new THREE.BoxGeometry(46, 20, 150);
      const head = new THREE.Mesh(headGeo, mat);
      head.position.copy(u.clone().multiplyScalar(40));
      head.position.y += 72;
      const tiltQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * (ENGINE_SPECS.bankAngleDeg * Math.PI / 180));
      head.quaternion.copy(tiltQuat);
      g.add(head);
    }

    this.subparts.set("cylinderHeads", g);
    this.group.add(g);
  }

  private buildValveCovers(uA: THREE.Vector3, uB: THREE.Vector3, mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "valve-covers";

    for (const [u, side] of [[uA, 1], [uB, -1]] as const) {
      const coverGeo = new THREE.BoxGeometry(40, 16, 140);
      const cover = new THREE.Mesh(coverGeo, mat);
      cover.position.copy(u.clone().multiplyScalar(42));
      cover.position.y += 84;
      const tiltQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * (ENGINE_SPECS.bankAngleDeg * Math.PI / 180));
      cover.quaternion.copy(tiltQuat);
      g.add(cover);
    }

    this.subparts.set("valveCovers", g);
    this.group.add(g);
  }

  private buildIntakeManifold(mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "intake-manifold";

    // Plenum chamber (between the banks, on top)
    const plenumGeo = new THREE.BoxGeometry(26, 18, 130);
    const plenum = new THREE.Mesh(plenumGeo, mat);
    plenum.position.set(0, 50, 0);
    g.add(plenum);

    // Throttle body (front)
    const tbGeo = new THREE.CylinderGeometry(12, 12, 14, 20);
    const tb = new THREE.Mesh(tbGeo, mat);
    tb.rotation.x = Math.PI / 2;
    tb.position.set(0, 50, -70);
    g.add(tb);

    // Runners (8 tubes from plenum to each bank)
    for (let i = 0; i < 8; i++) {
      const runnerGeo = new THREE.CylinderGeometry(4, 4, 30, 10);
      const runner = new THREE.Mesh(runnerGeo, mat);
      runner.position.set(0, 40, -60 + i * 15);
      g.add(runner);
    }

    this.subparts.set("intakeManifold", g);
    this.group.add(g);
  }

  private buildExhaustManifolds(uA: THREE.Vector3, uB: THREE.Vector3, mat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = "exhaust-manifolds";

    // One collector per bank (outside each bank)
    for (const [u, side] of [[uA, 1], [uB, -1]] as const) {
      const collectorGeo = new THREE.CylinderGeometry(10, 12, 60, 16);
      const collector = new THREE.Mesh(collectorGeo, mat);
      // Position outside the bank
      collector.position.copy(u.clone().multiplyScalar(58));
      collector.position.y += 40;
      collector.rotation.z = side * Math.PI / 2;
      g.add(collector);

      // Header tubes (from each cylinder to the collector)
      for (let i = 0; i < 4; i++) {
        const tubeGeo = new THREE.CylinderGeometry(3.5, 3.5, 26, 8);
        const tube = new THREE.Mesh(tubeGeo, mat);
        tube.position.copy(u.clone().multiplyScalar(46));
        tube.position.y += 30;
        tube.position.z += -45 + i * 30;
        tube.rotation.z = side * Math.PI / 2;
        g.add(tube);
      }
    }

    this.subparts.set("exhaustManifold", g);
    this.group.add(g);
  }

  private buildBoreLiners(cyls: CylinderKinematics[], uA: THREE.Vector3, uB: THREE.Vector3, mat: THREE.Material): void {
    // Bore liners are represented as thin cylinders inside each bank.
    // They are merged into the "block" subpart so they toggle with the block.
    const blockGroup = this.subparts.get("block");
    if (!blockGroup) return;

    for (const cyl of cyls) {
      const linerGeo = new THREE.CylinderGeometry(30, 30, 60, 20);
      const liner = new THREE.Mesh(linerGeo, mat);
      // Position along the cylinder axis
      liner.position.copy(cyl.axis.clone().multiplyScalar(38));
      liner.position.y += 35;
      // Orient the liner along the cylinder axis
      const linerQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cyl.axis);
      liner.quaternion.copy(linerQuat);
      blockGroup.add(liner);
    }
  }

  /** Set opacity for the whole block (or a subpart) */
  setOpacity(opacity: number, subpart?: BlockSubpart): void {
    const targets = subpart ? [this.subparts.get(subpart)] : Array.from(this.subparts.values());
    for (const t of targets) {
      if (!t) continue;
      t.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
          const m = o.material as THREE.Material & { opacity: number; transparent: boolean };
          m.opacity = opacity;
          m.transparent = opacity < 1;
          m.needsUpdate = true;
        }
      });
    }
  }

  /** Toggle visibility of a subpart */
  setSubpartVisible(subpart: BlockSubpart, visible: boolean): void {
    const g = this.subparts.get(subpart);
    if (g) g.visible = visible;
  }

  /** Apply clipping planes for the section view */
  setClipping(planes: THREE.Plane[]): void {
    this.clippingPlanes = planes;
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material & { clippingPlanes: THREE.Plane[] };
        m.clippingPlanes = planes;
        m.clipShadows = true;
        m.needsUpdate = true;
      }
    });
  }

  getSubparts(): Map<BlockSubpart, THREE.Group> {
    return this.subparts;
  }
}