import * as THREE from "three";
import { EngineKinematics, DEG2RAD } from "../core/EngineKinematics";

/**
 * EngineBlock — the outer engine structure built procedurally with aluminum
 * alloy materials.
 *
 * Parts:
 *   - Engine block (both cylinder banks tilted at 45°, 8 cylinder bores)
 *   - Cylinder heads (one per bank)
 *   - Crankcase
 *   - Oil pan
 *   - Valve covers (one per bank)
 *   - Intake manifold
 *   - Exhaust manifold
 *
 * Supports opacity control and a cutaway (clipping-plane) representation so
 * internal parts are not hidden.
 */

export class EngineBlock {
  readonly group: THREE.Group;
  private kin: EngineKinematics;

  // Sub-parts keyed by name so we can toggle visibility individually.
  private subParts: Map<string, THREE.Object3D> = new Map();
  private materials: THREE.Material[] = [];

  constructor(kin: EngineKinematics) {
    this.kin = kin;
    this.group = new THREE.Group();
    this.group.name = "EngineBlock";

    this.buildCrankcase();
    this.buildBanks();
    this.buildHeads();
    this.buildOilPan();
    this.buildValveCovers();
    this.buildIntakeManifold();
    this.buildExhaustManifold();
  }

  /** Apply a global opacity to all block materials (1 = opaque, 0 = hidden). */
  setOpacity(opacity: number): void {
    for (const mat of this.materials) {
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
      mat.needsUpdate = true;
    }
  }

  /** Apply a clipping plane to all block materials (for section view). */
  setClippingPlane(plane: THREE.Plane | null): void {
    for (const mat of this.materials) {
      mat.clippingPlanes = plane ? [plane] : [];
      mat.needsUpdate = true;
    }
    // Also enable local clipping on the renderer side via the scene.
  }

  /** Toggle visibility of a named sub-part. */
  setSubPartVisible(name: string, visible: boolean): void {
    const part = this.subParts.get(name);
    if (part) part.visible = visible;
  }

  /** Get a reference to a sub-part by name. */
  getSubPart(name: string): THREE.Object3D | undefined {
    return this.subParts.get(name);
  }

  private makeAluminumMaterial(color: number, roughness = 0.45): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.85,
      roughness,
    });
    this.materials.push(mat);
    return mat;
  }

  private buildCrankcase(): void {
    // Crankcase: the lower central part of the block around the crankshaft.
    const mat = this.makeAluminumMaterial(0xb8bcc4, 0.5);
    const caseGeo = new THREE.BoxGeometry(0.22, 0.16, 0.5);
    const crankcase = new THREE.Mesh(caseGeo, mat);
    crankcase.position.set(0, -0.1, 0);
    crankcase.name = "Crankcase";
    this.group.add(crankcase);
    this.subParts.set("Crankcase", crankcase);
  }

  private buildBanks(): void {
    // Two cylinder banks, each tilted ±45° from the vertical, with 4 bores.
    const bankAngle = 45 * DEG2RAD;
    const sinB = Math.sin(bankAngle);
    const cosB = Math.cos(bankAngle);

    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1; // bank A tilts +X, bank B tilts −X
      const mat = this.makeAluminumMaterial(0xa8acb4, 0.5);

      // Bank wall: a tilted prism representing the cylinder bank.
      const bankGeo = new THREE.BoxGeometry(0.16, 0.34, 0.5);
      const bankWall = new THREE.Mesh(bankGeo, mat);
      // Position the bank so its centerline passes through the crank center
      // region, tilted outward.
      bankWall.position.set(
        dirX * sinB * 0.18,
        cosB * 0.18,
        0,
      );
      bankWall.rotation.z = -dirX * bankAngle;
      bankWall.name = `Bank_${bank}`;
      this.group.add(bankWall);
      this.subParts.set(`Bank_${bank}`, bankWall);

      // Cylinder bores (liners): 4 thin open-ended cylinders per bank, placed
      // along the cylinder axis to suggest the bores.
      const cylIds = bank === 0 ? [1, 3, 5, 7] : [2, 4, 6, 8];
      for (const id of cylIds) {
        const cyl = this.kin.cylinders.find((c) => c.id === id)!;
        // Liner: a tube along the cylinder axis.
        const linerGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.3, 24, 1, true);
        linerGeo.rotateX(Math.PI / 2); // align along local Y (the axis)
        const linerMat = new THREE.MeshStandardMaterial({
          color: 0x6b6e78,
          metalness: 0.9,
          roughness: 0.3,
          side: THREE.DoubleSide,
        });
        this.materials.push(linerMat);
        const liner = new THREE.Mesh(linerGeo, linerMat);
        // Position the liner along the cylinder axis at the throw's z position.
        liner.position.copy(cyl.axisU).multiplyScalar(0.16);
        liner.position.z = cyl.pinZ;
        // Orient the liner to align with the cylinder axis.
        const q = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          cyl.axisU,
        );
        liner.quaternion.copy(q);
        liner.name = `Liner_${id}`;
        this.group.add(liner);
        this.subParts.set(`Liner_${id}`, liner);
      }
    }
  }

  private buildHeads(): void {
    // Cylinder heads: one per bank, tilted to match the banks.
    const bankAngle = 45 * DEG2RAD;
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      const mat = this.makeAluminumMaterial(0x9aa0ab, 0.4);

      const headGeo = new THREE.BoxGeometry(0.18, 0.1, 0.5);
      const head = new THREE.Mesh(headGeo, mat);
      head.position.set(
        dirX * Math.sin(bankAngle) * 0.3,
        Math.cos(bankAngle) * 0.3,
        0,
      );
      head.rotation.z = -dirX * bankAngle;
      head.name = `CylinderHead_${bank}`;
      this.group.add(head);
      this.subParts.set(`CylinderHead_${bank}`, head);
    }
  }

  private buildOilPan(): void {
    // Oil pan: a shallow pan below the crankcase.
    const mat = this.makeAluminumMaterial(0x8a8f99, 0.55);
    const panGeo = new THREE.BoxGeometry(0.24, 0.1, 0.5);
    const pan = new THREE.Mesh(panGeo, mat);
    pan.position.set(0, -0.2, 0);
    pan.name = "OilPan";
    this.group.add(pan);
    this.subParts.set("OilPan", pan);
  }

  private buildValveCovers(): void {
    // Valve covers: small covers on top of each cylinder head (camshaft covers).
    const bankAngle = 45 * DEG2RAD;
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      const mat = this.makeAluminumMaterial(0x70747f, 0.5);

      const coverGeo = new THREE.BoxGeometry(0.16, 0.06, 0.5);
      const cover = new THREE.Mesh(coverGeo, mat);
      cover.position.set(
        dirX * Math.sin(bankAngle) * 0.36,
        Math.cos(bankAngle) * 0.36,
        0,
      );
      cover.rotation.z = -dirX * bankAngle;
      cover.name = `ValveCover_${bank}`;
      this.group.add(cover);
      this.subParts.set(`ValveCover_${bank}`, cover);
    }
  }

  private buildIntakeManifold(): void {
    // Intake manifold: a plenum on top plus runners to each cylinder.
    const mat = this.makeAluminumMaterial(0x8fb8d0, 0.4);

    // Plenum (a rounded box on top).
    const plenumGeo = new THREE.BoxGeometry(0.16, 0.08, 0.5);
    const plenum = new THREE.Mesh(plenumGeo, mat);
    plenum.position.set(0, 0.34, 0);
    plenum.name = "IntakePlenum";
    this.group.add(plenum);
    this.subParts.set("IntakePlenum", plenum);

    // Runners: tubes from the plenum down to each cylinder's intake port.
    const cylIds = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const id of cylIds) {
      const cyl = this.kin.cylinders.find((c) => c.id === id)!;
      // Runner start: near the plenum center.
      const start = new THREE.Vector3(0, 0.32, cyl.pinZ);
      // Runner end: at the cylinder head near the intake valve.
      const end = cyl.axisU.clone().multiplyScalar(0.26);
      end.z = cyl.pinZ;

      const curve = new THREE.CatmullRomCurve3([start, end]);
      const runnerGeo = new THREE.TubeGeometry(curve, 12, 0.012, 12, false);
      const runner = new THREE.Mesh(runnerGeo, mat);
      runner.name = `IntakeRunner_${id}`;
      this.group.add(runner);
      this.subParts.set(`IntakeRunner_${id}`, runner);
    }
  }

  private buildExhaustManifold(): void {
    // Exhaust manifold: headers from each cylinder down to a collector.
    const mat = this.makeAluminumMaterial(0xc07040, 0.5);

    for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const cyl = this.kin.cylinders.find((c) => c.id === id)!;
      // Header start: at the cylinder head exhaust port.
      const start = cyl.axisU.clone().multiplyScalar(0.24);
      start.z = cyl.pinZ;
      // Header end: converging toward a collector near the center-bottom.
      const end = new THREE.Vector3(0, -0.05, cyl.pinZ * 0.5);

      const curve = new THREE.CatmullRomCurve3([start, end]);
      const headerGeo = new THREE.TubeGeometry(curve, 12, 0.014, 12, false);
      const header = new THREE.Mesh(headerGeo, mat);
      header.name = `ExhaustHeader_${id}`;
      this.group.add(header);
      this.subParts.set(`ExhaustHeader_${id}`, header);
    }

    // Collector (a box where the headers merge).
    const collectorGeo = new THREE.BoxGeometry(0.1, 0.1, 0.5);
    const collector = new THREE.Mesh(collectorGeo, mat);
    collector.position.set(0, -0.08, 0);
    collector.name = "ExhaustCollector";
    this.group.add(collector);
    this.subParts.set("ExhaustCollector", collector);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
    for (const mat of this.materials) mat.dispose();
  }
}