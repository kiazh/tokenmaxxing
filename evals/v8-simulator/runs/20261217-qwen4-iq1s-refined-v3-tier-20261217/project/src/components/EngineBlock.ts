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
    this.buildMechanicalDetails();
  }

  /** Apply a global opacity to all block materials (1 = opaque, 0 = hidden). */
  setOpacity(opacity: number): void {
    for (const mat of this.materials) {
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
      mat.depthWrite = opacity >= 0.98;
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

  private buildMechanicalDetails(): void {
    const bankAngle = 45 * DEG2RAD;
    const sinB = Math.sin(bankAngle);
    const cosB = Math.cos(bankAngle);

    // Bright machined-aluminum material for crisp edges.
    const brightAluMat = this.makeAluminumMaterial(0xd4d8e0, 0.25);
    // Dark gunmetal material for contrast.
    const darkGunmetalMat = this.makeAluminumMaterial(0x3a3d45, 0.6);
    // Medium gray for structural parts.
    const mediumGrayMat = this.makeAluminumMaterial(0x8a8f99, 0.5);

    // --- Perimeter Bolts / Nuts ---
    this.addPerimeterBolts(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);

    // --- Cooling Ribs / Fins on Oil Pan and Crankcase ---
    this.addCoolingFins(mediumGrayMat, darkGunmetalMat);

    // --- Raised Ribs / Label Plates on Valve Covers and Timing Cover ---
    this.addValveCoverDetails(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);
    this.addTimingCoverDetails(brightAluMat, darkGunmetalMat);

    // --- Intake Plenum Runners / Throttle Body ---
    this.addIntakePlenumDetails(brightAluMat, darkGunmetalMat);

    // --- Exhaust Manifold Header Pipes with Flanges ---
    this.addExhaustFlanges(brightAluMat, darkGunmetalMat);

    // --- Spark Plug Coils / Ignition Modules ---
    this.addIgnitionComponents(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);

    // --- Fuel Rail / Injector Lines ---
    this.addFuelRailDetails(brightAluMat, darkGunmetalMat);

    // --- Dipstick Tube, Sensors, Connectors, Brackets ---
    this.addSensorAndBracketDetails(brightAluMat, darkGunmetalMat);

    // --- Additional high-contrast mechanical details ---
    this.addGasketSeams(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);
    this.addBankCoolingFins(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);
    this.addAccessoryDrive(brightAluMat, darkGunmetalMat);
    this.addIntakeRunnerDetails(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);
    this.addIgnitionHarness(bankAngle, sinB, cosB, brightAluMat, darkGunmetalMat);
    this.addMountAndFilterDetails(brightAluMat, darkGunmetalMat);
  }

  private addPerimeterBolts(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Use InstancedMesh for efficiency — many small hex bolt heads.
    const boltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
    const boltCount = 120; // across valve covers, timing cover, oil pan rails, intake plenum
    const boltMesh = new THREE.InstancedMesh(boltGeo, brightMat, boltCount);
    boltMesh.name = "PerimeterBolts";
    this.group.add(boltMesh);
    this.subParts.set("PerimeterBolts", boltMesh);

    const dummy = new THREE.Object3D();
    let idx = 0;

    // Valve cover perimeter bolts (2 banks × ~15 each)
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 15; i++) {
        const t = i / 14;
        const z = -0.22 + t * 0.44;
        dummy.position.set(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.035,
          z,
        );
        dummy.rotation.z = -dirX * bankAngle;
        dummy.updateMatrix();
        boltMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }

    // Oil pan rail bolts (front and back)
    for (let i = 0; i < 12; i++) {
      const z = -0.2 + i * 0.036;
      dummy.position.set(0.12, -0.15, z);
      dummy.updateMatrix();
      boltMesh.setMatrixAt(idx++, dummy.matrix);

      dummy.position.set(-0.12, -0.15, z);
      dummy.updateMatrix();
      boltMesh.setMatrixAt(idx++, dummy.matrix);
    }

    // Intake plenum bolts
    for (let i = 0; i < 8; i++) {
      const z = -0.2 + i * 0.05;
      dummy.position.set(0.08, 0.38, z);
      dummy.updateMatrix();
      boltMesh.setMatrixAt(idx++, dummy.matrix);

      dummy.position.set(-0.08, 0.38, z);
      dummy.updateMatrix();
      boltMesh.setMatrixAt(idx++, dummy.matrix);
    }

    // Timing cover bolts (front face)
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const r = 0.06;
      dummy.position.set(
        Math.cos(angle) * r,
        0.15 + Math.sin(angle) * r,
        -0.25,
      );
      dummy.updateMatrix();
      boltMesh.setMatrixAt(idx++, dummy.matrix);
    }

    // Fill remaining slots with dark gunmetal nuts (use a second InstancedMesh)
    const nutGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.01, 6);
    const nutCount = 40;
    const nutMesh = new THREE.InstancedMesh(nutGeo, darkMat, nutCount);
    nutMesh.name = "PerimeterNuts";
    this.group.add(nutMesh);
    this.subParts.set("PerimeterNuts", nutMesh);

    for (let i = 0; i < nutCount; i++) {
      const bank = i < 20 ? 0 : 1;
      const dirX = bank === 0 ? 1 : -1;
      const localIdx = i % 20;
      const t = localIdx / 19;
      const z = -0.2 + t * 0.4;

      dummy.position.set(
        dirX * sinB * 0.36,
        cosB * 0.36 - 0.035,
        z,
      );
      dummy.rotation.z = -dirX * bankAngle;
      dummy.updateMatrix();
      nutMesh.setMatrixAt(i, dummy.matrix);
    }

    boltMesh.instanceMatrix.needsUpdate = true;
    nutMesh.instanceMatrix.needsUpdate = true;
  }

  private addCoolingFins(
    grayMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Oil pan side fins — use merged geometry for efficiency.
    const finGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 20; i++) {
      const z = -0.2 + i * 0.02;
      const finGeo = new THREE.BoxGeometry(0.015, 0.008, 0.01);
      finGeo.translate(0.12, -0.15, z);
      finGeos.push(finGeo);

      const finGeo2 = new THREE.BoxGeometry(0.015, 0.008, 0.01);
      finGeo2.translate(-0.12, -0.15, z);
      finGeos.push(finGeo2);
    }

    // Merge fins into one mesh
    const mergedFinGeo = this.mergeBufferGeometries(finGeos);
    const fins = new THREE.Mesh(mergedFinGeo, grayMat);
    fins.name = "OilPanFins";
    this.group.add(fins);
    this.subParts.set("OilPanFins", fins);

    // Crankcase exterior ribs
    const crankRibGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 15; i++) {
      const z = -0.2 + i * 0.03;
      const ribGeo = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      ribGeo.translate(0.11, -0.1, z);
      crankRibGeos.push(ribGeo);

      const ribGeo2 = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      ribGeo2.translate(-0.11, -0.1, z);
      crankRibGeos.push(ribGeo2);
    }

    const mergedCrankRibGeo = this.mergeBufferGeometries(crankRibGeos);
    const crankRibs = new THREE.Mesh(mergedCrankRibGeo, darkMat);
    crankRibs.name = "CrankcaseRibs";
    this.group.add(crankRibs);
    this.subParts.set("CrankcaseRibs", crankRibs);

    // Clean up individual geometries
    for (const g of finGeos) g.dispose();
    for (const g of crankRibGeos) g.dispose();
  }

  private addValveCoverDetails(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Raised ribs on valve covers — use merged geometry.
    const ribGeos: THREE.BufferGeometry[] = [];

    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 8; i++) {
        const z = -0.2 + i * 0.05;
        const ribGeo = new THREE.BoxGeometry(0.01, 0.005, 0.01);
        ribGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.035,
          z,
        );
        ribGeos.push(ribGeo);
      }
    }

    const mergedRibGeo = this.mergeBufferGeometries(ribGeos);
    const coverRibs = new THREE.Mesh(mergedRibGeo, brightMat);
    coverRibs.name = "ValveCoverRibs";
    this.group.add(coverRibs);
    this.subParts.set("ValveCoverRibs", coverRibs);

    // Label plates on valve covers
    const labelGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      const labelGeo = new THREE.BoxGeometry(0.04, 0.003, 0.02);
      labelGeo.translate(
        dirX * sinB * 0.36,
        cosB * 0.36 + 0.035,
        0,
      );
      labelGeos.push(labelGeo);
    }

    const mergedLabelGeo = this.mergeBufferGeometries(labelGeos);
    const labelPlates = new THREE.Mesh(mergedLabelGeo, darkMat);
    labelPlates.name = "ValveCoverLabels";
    this.group.add(labelPlates);
    this.subParts.set("ValveCoverLabels", labelPlates);

    for (const g of ribGeos) g.dispose();
    for (const g of labelGeos) g.dispose();
  }

  private addTimingCoverDetails(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Timing cover — a disc with crank pulley/damper and bolt circle.
    const coverGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 32);
    coverGeo.rotateX(Math.PI / 2);
    const timingCover = new THREE.Mesh(coverGeo, brightMat);
    timingCover.position.set(0, 0.15, -0.25);
    timingCover.name = "TimingCover";
    this.group.add(timingCover);
    this.subParts.set("TimingCover", timingCover);

    // Crank pulley / damper — a smaller disc with grooves.
    const pulleyGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.015, 32);
    pulleyGeo.rotateX(Math.PI / 2);
    const pulley = new THREE.Mesh(pulleyGeo, darkMat);
    pulley.position.set(0, 0.15, -0.27);
    pulley.name = "CrankPulley";
    this.group.add(pulley);
    this.subParts.set("CrankPulley", pulley);

    // Pulley grooves — thin rings
    const grooveGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.27 + i * 0.005;
      const grooveGeo = new THREE.TorusGeometry(0.05, 0.003, 8, 32);
      grooveGeo.rotateX(Math.PI / 2);
      grooveGeo.translate(0, 0.15, z);
      grooveGeos.push(grooveGeo);
    }

    const mergedGrooveGeo = this.mergeBufferGeometries(grooveGeos);
    const pulleyGrooves = new THREE.Mesh(mergedGrooveGeo, brightMat);
    pulleyGrooves.name = "PulleyGrooves";
    this.group.add(pulleyGrooves);
    this.subParts.set("PulleyGrooves", pulleyGrooves);

    for (const g of grooveGeos) g.dispose();
  }

  private addIntakePlenumDetails(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    const bankAngle = 45 * DEG2RAD;
    const sinB = Math.sin(bankAngle);
    const cosB = Math.cos(bankAngle);

    // Throttle body plate — a disc on the front of the plenum.
    const tbGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.01, 24);
    tbGeo.rotateX(Math.PI / 2);
    const throttleBody = new THREE.Mesh(tbGeo, brightMat);
    throttleBody.position.set(0, 0.34, -0.25);
    throttleBody.name = "ThrottleBody";
    this.group.add(throttleBody);
    this.subParts.set("ThrottleBody", throttleBody);

    // Visible runner tubes from outside — use merged geometry for each bank.
    const runnerGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        // Create a short tube segment visible from outside.
        const start = new THREE.Vector3(
          dirX * sinB * 0.1,
          0.32,
          cyl.pinZ,
        );
        const end = new THREE.Vector3(
          dirX * sinB * 0.2,
          0.28,
          cyl.pinZ,
        );

        const curve = new THREE.CatmullRomCurve3([start, end]);
        const tubeGeo = new THREE.TubeGeometry(curve, 6, 0.015, 12, false);
        runnerGeos.push(tubeGeo);
      }
    }

    const mergedRunnerGeo = this.mergeBufferGeometries(runnerGeos);
    const plenumRunners = new THREE.Mesh(mergedRunnerGeo, brightMat);
    plenumRunners.name = "PlenumRunners";
    this.group.add(plenumRunners);
    this.subParts.set("PlenumRunners", plenumRunners);

    // Dark connector details on runners
    const connGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        const connGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8);
        connGeo.translate(
          dirX * sinB * 0.15,
          0.3,
          cyl.pinZ,
        );
        connGeos.push(connGeo);
      }
    }

    const mergedConnGeo = this.mergeBufferGeometries(connGeos);
    const runnerConnectors = new THREE.Mesh(mergedConnGeo, darkMat);
    runnerConnectors.name = "RunnerConnectors";
    this.group.add(runnerConnectors);
    this.subParts.set("RunnerConnectors", runnerConnectors);

    for (const g of runnerGeos) g.dispose();
    for (const g of connGeos) g.dispose();
  }

  private addExhaustFlanges(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Flanges at each header pipe — use merged geometry.
    const flangeGeos: THREE.BufferGeometry[] = [];

    for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const cyl = this.kin.cylinders.find((c) => c.id === id)!;

      // Flange disc at the cylinder head end.
      const flangeGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.005, 16);
      flangeGeo.rotateX(Math.PI / 2);
      flangeGeo.translate(
        cyl.axisU.x * 0.24,
        cyl.axisU.y * 0.24,
        cyl.pinZ,
      );
      flangeGeos.push(flangeGeo);

      // Bolt circle on flange — small cylinders
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const r = 0.015;
        const boltGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.008, 6);
        boltGeo.rotateX(Math.PI / 2);
        boltGeo.translate(
          cyl.axisU.x * 0.24 + Math.cos(angle) * r,
          cyl.axisU.y * 0.24 + Math.sin(angle) * r,
          cyl.pinZ,
        );
        flangeGeos.push(boltGeo);
      }
    }

    const mergedFlangeGeo = this.mergeBufferGeometries(flangeGeos);
    const exhaustFlanges = new THREE.Mesh(mergedFlangeGeo, brightMat);
    exhaustFlanges.name = "ExhaustFlanges";
    this.group.add(exhaustFlanges);
    this.subParts.set("ExhaustFlanges", exhaustFlanges);

    // Dark collector flange
    const collFlangeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.01, 24);
    collFlangeGeo.rotateX(Math.PI / 2);
    const collFlange = new THREE.Mesh(collFlangeGeo, darkMat);
    collFlange.position.set(0, -0.08, -0.25);
    collFlange.name = "CollectorFlange";
    this.group.add(collFlange);
    this.subParts.set("CollectorFlange", collFlange);

    for (const g of flangeGeos) g.dispose();
  }

  private addIgnitionComponents(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Spark plug coils / ignition modules on top of valve covers.
    const coilGeos: THREE.BufferGeometry[] = [];

    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        // Coil body — a cylinder on top of the valve cover.
        const coilGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.04, 12);
        coilGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.07,
          cyl.pinZ,
        );
        coilGeos.push(coilGeo);

        // Spark plug wire connector — small cylinder
        const wireGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.02, 8);
        wireGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.09,
          cyl.pinZ,
        );
        coilGeos.push(wireGeo);
      }
    }

    const mergedCoilGeo = this.mergeBufferGeometries(coilGeos);
    const ignitionModules = new THREE.Mesh(mergedCoilGeo, brightMat);
    ignitionModules.name = "IgnitionModules";
    this.group.add(ignitionModules);
    this.subParts.set("IgnitionModules", ignitionModules);

    // Dark coil caps
    const capGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        const capGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.01, 8);
        capGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.09,
          cyl.pinZ,
        );
        capGeos.push(capGeo);
      }
    }

    const mergedCapGeo = this.mergeBufferGeometries(capGeos);
    const coilCaps = new THREE.Mesh(mergedCapGeo, darkMat);
    coilCaps.name = "CoilCaps";
    this.group.add(coilCaps);
    this.subParts.set("CoilCaps", coilCaps);

    for (const g of coilGeos) g.dispose();
    for (const g of capGeos) g.dispose();
  }

  private addFuelRailDetails(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    const bankAngle = 45 * DEG2RAD;
    const sinB = Math.sin(bankAngle);
    const cosB = Math.cos(bankAngle);

    // Fuel rail — a tube running along the side of each bank.
    const railGeos: THREE.BufferGeometry[] = [];

    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      const railGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.4, 16);
      railGeo.rotateZ(Math.PI / 2);
      railGeo.translate(
        dirX * sinB * 0.2,
        cosB * 0.2 + 0.05,
        0,
      );
      railGeos.push(railGeo);

      // Injector lines — small tubes from rail to each cylinder.
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        const lineGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.06, 8);
        lineGeo.translate(
          dirX * sinB * 0.2,
          cosB * 0.2 + 0.05,
          cyl.pinZ,
        );
        railGeos.push(lineGeo);
      }
    }

    const mergedRailGeo = this.mergeBufferGeometries(railGeos);
    const fuelRail = new THREE.Mesh(mergedRailGeo, brightMat);
    fuelRail.name = "FuelRail";
    this.group.add(fuelRail);
    this.subParts.set("FuelRail", fuelRail);

    // Dark injector connectors
    const injGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        const injGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.015, 8);
        injGeo.translate(
          dirX * sinB * 0.2,
          cosB * 0.2 + 0.05,
          cyl.pinZ,
        );
        injGeos.push(injGeo);
      }
    }

    const mergedInjGeo = this.mergeBufferGeometries(injGeos);
    const injectorConnectors = new THREE.Mesh(mergedInjGeo, darkMat);
    injectorConnectors.name = "InjectorConnectors";
    this.group.add(injectorConnectors);
    this.subParts.set("InjectorConnectors", injectorConnectors);

    for (const g of railGeos) g.dispose();
    for (const g of injGeos) g.dispose();
  }

  private addSensorAndBracketDetails(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Dipstick tube — a curved tube from oil pan to valve cover.
    const dipstickCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, -0.15, -0.2),
      new THREE.Vector3(0.12, 0.0, -0.2),
      new THREE.Vector3(0.14, 0.2, -0.2),
    ]);
    const dipstickGeo = new THREE.TubeGeometry(dipstickCurve, 12, 0.008, 12, false);
    const dipstickTube = new THREE.Mesh(dipstickGeo, brightMat);
    dipstickTube.name = "DipstickTube";
    this.group.add(dipstickTube);
    this.subParts.set("DipstickTube", dipstickTube);

    // Sensors — small cylinders on the block exterior.
    const sensorGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const z = -0.2 + i * 0.07;
      const sensorGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 8);
      sensorGeo.rotateX(Math.PI / 2);
      sensorGeo.translate(0.11, -0.1, z);
      sensorGeos.push(sensorGeo);

      const sensorGeo2 = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 8);
      sensorGeo2.rotateX(Math.PI / 2);
      sensorGeo2.translate(-0.11, -0.1, z);
      sensorGeos.push(sensorGeo2);
    }

    const mergedSensorGeo = this.mergeBufferGeometries(sensorGeos);
    const sensors = new THREE.Mesh(mergedSensorGeo, darkMat);
    sensors.name = "Sensors";
    this.group.add(sensors);
    this.subParts.set("Sensors", sensors);

    // Brackets — small boxes connecting parts.
    const bracketGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.15 + i * 0.1;
      const bracketGeo = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      bracketGeo.translate(0.1, -0.1, z);
      bracketGeos.push(bracketGeo);

      const bracketGeo2 = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      bracketGeo2.translate(-0.1, -0.1, z);
      bracketGeos.push(bracketGeo2);
    }

    const mergedBracketGeo = this.mergeBufferGeometries(bracketGeos);
    const brackets = new THREE.Mesh(mergedBracketGeo, brightMat);
    brackets.name = "Brackets";
    this.group.add(brackets);
    this.subParts.set("Brackets", brackets);

    // Hose details — thin tubes
    const hoseGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const z = -0.1 + i * 0.1;
      const hoseGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8);
      hoseGeo.rotateX(Math.PI / 2);
      hoseGeo.translate(0.1, -0.1, z);
      hoseGeos.push(hoseGeo);

      const hoseGeo2 = new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8);
      hoseGeo2.rotateX(Math.PI / 2);
      hoseGeo2.translate(-0.1, -0.1, z);
      hoseGeos.push(hoseGeo2);
    }

    const mergedHoseGeo = this.mergeBufferGeometries(hoseGeos);
    const hoses = new THREE.Mesh(mergedHoseGeo, darkMat);
    hoses.name = "Hoses";
    this.group.add(hoses);
    this.subParts.set("Hoses", hoses);

    for (const g of dipstickGeo ? [dipstickGeo] : []) g.dispose();
    for (const g of sensorGeos) g.dispose();
    for (const g of bracketGeos) g.dispose();
    for (const g of hoseGeos) g.dispose();
  }

  // --- New high-contrast detail methods ---

  private addGasketSeams(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Dark gasket seams and thin shadow gaps around major joints.
    const seamGeos: THREE.BufferGeometry[] = [];

    // Valve cover to head joint seams (both banks)
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 12; i++) {
        const z = -0.2 + i * 0.035;
        // Thin dark seam strip along the joint line
        const seamGeo = new THREE.BoxGeometry(0.002, 0.002, 0.04);
        seamGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.001,
          z,
        );
        seamGeos.push(seamGeo);
      }
    }

    // Head to block joint seams (both banks)
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 12; i++) {
        const z = -0.2 + i * 0.035;
        // Dark seam at head/block interface
        const seamGeo = new THREE.BoxGeometry(0.002, 0.002, 0.04);
        seamGeo.translate(
          dirX * sinB * 0.3,
          cosB * 0.3 + 0.001,
          z,
        );
        seamGeos.push(seamGeo);
      }
    }

    // Oil pan rail seams (front and back)
    for (let i = 0; i < 14; i++) {
      const z = -0.2 + i * 0.03;
      // Dark seam along oil pan rail
      const seamGeo = new THREE.BoxGeometry(0.002, 0.002, 0.03);
      seamGeo.translate(0.12, -0.15, z);
      seamGeos.push(seamGeo);

      const seamGeo2 = new THREE.BoxGeometry(0.002, 0.002, 0.03);
      seamGeo2.translate(-0.12, -0.15, z);
      seamGeos.push(seamGeo2);
    }

    // Timing cover seam (front face)
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const r = 0.07;
      // Dark seam ring around timing cover
      const seamGeo = new THREE.TorusGeometry(r, 0.001, 4, 32);
      seamGeo.rotateX(Math.PI / 2);
      seamGeo.translate(
        Math.cos(angle) * r,
        0.15 + Math.sin(angle) * r,
        -0.25,
      );
      seamGeos.push(seamGeo);
    }

    // Intake plenum joint seams
    for (let i = 0; i < 6; i++) {
      const z = -0.2 + i * 0.07;
      // Dark seam at plenum joints
      const seamGeo = new THREE.BoxGeometry(0.002, 0.002, 0.05);
      seamGeo.translate(0.08, 0.34, z);
      seamGeos.push(seamGeo);

      const seamGeo2 = new THREE.BoxGeometry(0.002, 0.002, 0.05);
      seamGeo2.translate(-0.08, 0.34, z);
      seamGeos.push(seamGeo2);
    }

    const mergedSeamGeo = this.mergeBufferGeometries(seamGeos);
    const gasketSeams = new THREE.Mesh(mergedSeamGeo, darkMat);
    gasketSeams.name = "GasketSeams";
    this.group.add(gasketSeams);
    this.subParts.set("GasketSeams", gasketSeams);

    for (const g of seamGeos) g.dispose();
  }

  private addBankCoolingFins(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // More/larger cooling fins and ribs on both banks and pan sides.
    const finGeos: THREE.BufferGeometry[] = [];

    // Bank A cooling fins (larger, alternating light/dark)
    for (let i = 0; i < 16; i++) {
      const z = -0.2 + i * 0.03;
      // Bright fin on bank A
      const finGeo = new THREE.BoxGeometry(0.02, 0.01, 0.015);
      finGeo.translate(
        sinB * 0.18,
        cosB * 0.18 + 0.01,
        z,
      );
      finGeos.push(finGeo);

      // Dark fin on bank A (alternating)
      const finGeo2 = new THREE.BoxGeometry(0.02, 0.01, 0.015);
      finGeo2.translate(
        sinB * 0.18,
        cosB * 0.18 - 0.01,
        z + 0.015,
      );
      finGeos.push(finGeo2);
    }

    // Bank B cooling fins (larger, alternating light/dark)
    for (let i = 0; i < 16; i++) {
      const z = -0.2 + i * 0.03;
      // Bright fin on bank B
      const finGeo = new THREE.BoxGeometry(0.02, 0.01, 0.015);
      finGeo.translate(
        -sinB * 0.18,
        cosB * 0.18 + 0.01,
        z,
      );
      finGeos.push(finGeo);

      // Dark fin on bank B (alternating)
      const finGeo2 = new THREE.BoxGeometry(0.02, 0.01, 0.015);
      finGeo2.translate(
        -sinB * 0.18,
        cosB * 0.18 - 0.01,
        z + 0.015,
      );
      finGeos.push(finGeo2);
    }

    // Oil pan side fins (larger, more visible)
    for (let i = 0; i < 18; i++) {
      const z = -0.2 + i * 0.025;
      // Bright fin on oil pan side
      const finGeo = new THREE.BoxGeometry(0.025, 0.01, 0.02);
      finGeo.translate(0.12, -0.15, z);
      finGeos.push(finGeo);

      // Dark fin on oil pan side (alternating)
      const finGeo2 = new THREE.BoxGeometry(0.025, 0.01, 0.02);
      finGeo2.translate(-0.12, -0.15, z + 0.012);
      finGeos.push(finGeo2);
    }

    const mergedFinGeo = this.mergeBufferGeometries(finGeos);
    const bankFins = new THREE.Mesh(mergedFinGeo, brightMat);
    bankFins.name = "BankCoolingFins";
    this.group.add(bankFins);
    this.subParts.set("BankCoolingFins", bankFins);

    // Dark ribs on banks (structural reinforcement)
    const ribGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 8; i++) {
        const z = -0.2 + i * 0.05;
        // Dark rib on bank exterior
        const ribGeo = new THREE.BoxGeometry(0.01, 0.005, 0.01);
        ribGeo.translate(
          dirX * sinB * 0.18,
          cosB * 0.18 + 0.005,
          z,
        );
        ribGeos.push(ribGeo);
      }
    }

    const mergedRibGeo = this.mergeBufferGeometries(ribGeos);
    const bankRibs = new THREE.Mesh(mergedRibGeo, darkMat);
    bankRibs.name = "BankRibs";
    this.group.add(bankRibs);
    this.subParts.set("BankRibs", bankRibs);

    for (const g of finGeos) g.dispose();
    for (const g of ribGeos) g.dispose();
  }

  private addAccessoryDrive(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Accessory drive on the front: ribbed crank pulley grooves, alternator or starter motor cylinder with bracket, belt loops/tubes, tensioner pulley, small bolts.
    const accessoryGeos: THREE.BufferGeometry[] = [];

    // Alternator cylinder (bright aluminum)
    const altGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.08, 16);
    altGeo.rotateX(Math.PI / 2);
    altGeo.translate(0, 0.15, -0.28);
    accessoryGeos.push(altGeo);

    // Starter motor cylinder (dark gunmetal)
    const starterGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.06, 12);
    starterGeo.rotateX(Math.PI / 2);
    starterGeo.translate(0.05, 0.1, -0.28);
    accessoryGeos.push(starterGeo);

    // Tensioner pulley (bright aluminum)
    const tensionerGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.01, 16);
    tensionerGeo.rotateX(Math.PI / 2);
    tensionerGeo.translate(-0.05, 0.1, -0.28);
    accessoryGeos.push(tensionerGeo);

    // Belt loops/tubes (dark rubber-like material)
    for (let i = 0; i < 3; i++) {
      const z = -0.28 + i * 0.01;
      // Belt tube segments
      const beltGeo = new THREE.TorusGeometry(0.04, 0.002, 6, 32);
      beltGeo.rotateX(Math.PI / 2);
      beltGeo.translate(0, 0.15, z);
      accessoryGeos.push(beltGeo);
    }

    // Small bolts on alternator/starter/tensioner brackets
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const r = 0.03;
      // Bolt on alternator bracket
      const boltGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.008, 6);
      boltGeo.rotateX(Math.PI / 2);
      boltGeo.translate(
        Math.cos(angle) * r,
        0.15 + Math.sin(angle) * r,
        -0.28,
      );
      accessoryGeos.push(boltGeo);
    }

    const mergedAccessoryGeo = this.mergeBufferGeometries(accessoryGeos);
    const accessoryDrive = new THREE.Mesh(mergedAccessoryGeo, brightMat);
    accessoryDrive.name = "AccessoryDrive";
    this.group.add(accessoryDrive);
    this.subParts.set("AccessoryDrive", accessoryDrive);

    // Dark starter motor and tensioner pulley (separate mesh for contrast)
    const darkGeos: THREE.BufferGeometry[] = [];
    
    // Starter motor (dark)
    const starterDarkGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.06, 12);
    starterDarkGeo.rotateX(Math.PI / 2);
    starterDarkGeo.translate(0.05, 0.1, -0.28);
    darkGeos.push(starterDarkGeo);

    // Tensioner pulley (dark)
    const tensionerDarkGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.01, 16);
    tensionerDarkGeo.rotateX(Math.PI / 2);
    tensionerDarkGeo.translate(-0.05, 0.1, -0.28);
    darkGeos.push(tensionerDarkGeo);

    const mergedDarkGeo = this.mergeBufferGeometries(darkGeos);
    const darkComponents = new THREE.Mesh(mergedDarkGeo, darkMat);
    darkComponents.name = "AccessoryDarkComponents";
    this.group.add(darkComponents);
    this.subParts.set("AccessoryDarkComponents", darkComponents);

    for (const g of accessoryGeos) g.dispose();
    for (const g of darkGeos) g.dispose();
  }

  private addIntakeRunnerDetails(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Fuller intake runners (thicker curved tubes per bank), fuel rail with visible injectors, throttle linkage/spring.
    const runnerGeos: THREE.BufferGeometry[] = [];

    // Thicker curved tubes per bank (bright aluminum)
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        // Thicker runner tube (bright aluminum)
        const start = new THREE.Vector3(
          dirX * sinB * 0.1,
          0.32,
          cyl.pinZ,
        );
        const end = new THREE.Vector3(
          dirX * sinB * 0.2,
          0.28,
          cyl.pinZ,
        );

        const curve = new THREE.CatmullRomCurve3([start, end]);
        const tubeGeo = new THREE.TubeGeometry(curve, 8, 0.018, 16, false);
        runnerGeos.push(tubeGeo);
      }
    }

    const mergedRunnerGeo = this.mergeBufferGeometries(runnerGeos);
    const intakeRunners = new THREE.Mesh(mergedRunnerGeo, brightMat);
    intakeRunners.name = "IntakeRunners";
    this.group.add(intakeRunners);
    this.subParts.set("IntakeRunners", intakeRunners);

    // Fuel rail with visible injectors (dark gunmetal)
    const fuelGeos: THREE.BufferGeometry[] = [];
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      // Fuel rail tube (dark)
      const railGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.4, 16);
      railGeo.rotateZ(Math.PI / 2);
      railGeo.translate(
        dirX * sinB * 0.2,
        cosB * 0.2 + 0.05,
        0,
      );
      fuelGeos.push(railGeo);

      // Visible injectors (dark)
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        // Injector body (dark)
        const injGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.015, 8);
        injGeo.translate(
          dirX * sinB * 0.2,
          cosB * 0.2 + 0.05,
          cyl.pinZ,
        );
        fuelGeos.push(injGeo);
      }
    }

    const mergedFuelGeo = this.mergeBufferGeometries(fuelGeos);
    const fuelRailComponents = new THREE.Mesh(mergedFuelGeo, darkMat);
    fuelRailComponents.name = "FuelRailComponents";
    this.group.add(fuelRailComponents);
    this.subParts.set("FuelRailComponents", fuelRailComponents);

    // Throttle linkage/spring (bright aluminum)
    const linkageGeos: THREE.BufferGeometry[] = [];
    // Linkage rod
    const linkageGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.08, 8);
    linkageGeo.rotateX(Math.PI / 2);
    linkageGeo.translate(0, 0.34, -0.25);
    linkageGeos.push(linkageGeo);

    // Spring (bright aluminum)
    const springGeo = new THREE.TorusGeometry(0.01, 0.001, 6, 32);
    springGeo.rotateX(Math.PI / 2);
    springGeo.translate(0, 0.34, -0.25);
    linkageGeos.push(springGeo);

    const mergedLinkageGeo = this.mergeBufferGeometries(linkageGeos);
    const throttleLinkage = new THREE.Mesh(mergedLinkageGeo, brightMat);
    throttleLinkage.name = "ThrottleLinkage";
    this.group.add(throttleLinkage);
    this.subParts.set("ThrottleLinkage", throttleLinkage);

    for (const g of runnerGeos) g.dispose();
    for (const g of fuelGeos) g.dispose();
    for (const g of linkageGeos) g.dispose();
  }

  private addIgnitionHarness(
    bankAngle: number,
    sinB: number,
    cosB: number,
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Spark plug wires/ignition harness tubes (a few contrasting dark cables looping over each valve cover).
    const wireGeos: THREE.BufferGeometry[] = [];

    // Dark cables looping over each valve cover
    for (const bank of [0, 1] as const) {
      const dirX = bank === 0 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const cylId = bank === 0 ? [1, 3, 5, 7][i] : [2, 4, 6, 8][i];
        const cyl = this.kin.cylinders.find((c) => c.id === cylId)!;

        // Wire tube (dark)
        const wireGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.06, 8);
        wireGeo.rotateX(Math.PI / 2);
        wireGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.09,
          cyl.pinZ,
        );
        wireGeos.push(wireGeo);

        // Wire connector (dark)
        const connGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.01, 8);
        connGeo.translate(
          dirX * sinB * 0.36,
          cosB * 0.36 + 0.09,
          cyl.pinZ,
        );
        wireGeos.push(connGeo);
      }
    }

    const mergedWireGeo = this.mergeBufferGeometries(wireGeos);
    const ignitionHarness = new THREE.Mesh(mergedWireGeo, darkMat);
    ignitionHarness.name = "IgnitionHarness";
    this.group.add(ignitionHarness);
    this.subParts.set("IgnitionHarness", ignitionHarness);

    for (const g of wireGeos) g.dispose();
  }

  private addMountAndFilterDetails(
    brightMat: THREE.MeshStandardMaterial,
    darkMat: THREE.MeshStandardMaterial,
  ): void {
    // Engine mount brackets, oil filter canister, coolant hose elbows, sensors/connectors, and a few raised plates with bolt circles.
    const mountGeos: THREE.BufferGeometry[] = [];

    // Engine mount brackets (bright aluminum)
    for (let i = 0; i < 4; i++) {
      const z = -0.15 + i * 0.1;
      // Mount bracket plate
      const bracketGeo = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      bracketGeo.translate(0.1, -0.1, z);
      mountGeos.push(bracketGeo);

      const bracketGeo2 = new THREE.BoxGeometry(0.02, 0.01, 0.01);
      bracketGeo2.translate(-0.1, -0.1, z);
      mountGeos.push(bracketGeo2);
    }

    // Oil filter canister (bright aluminum)
    const filterGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 16);
    filterGeo.rotateX(Math.PI / 2);
    filterGeo.translate(0.1, -0.1, -0.2);
    mountGeos.push(filterGeo);

    // Coolant hose elbows (dark)
    for (let i = 0; i < 3; i++) {
      const z = -0.1 + i * 0.1;
      // Hose elbow tube
      const elbowGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8);
      elbowGeo.rotateX(Math.PI / 2);
      elbowGeo.translate(0.1, -0.1, z);
      mountGeos.push(elbowGeo);

      const elbowGeo2 = new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8);
      elbowGeo2.rotateX(Math.PI / 2);
      elbowGeo2.translate(-0.1, -0.1, z);
      mountGeos.push(elbowGeo2);
    }

    const mergedMountGeo = this.mergeBufferGeometries(mountGeos);
    const mountComponents = new THREE.Mesh(mergedMountGeo, brightMat);
    mountComponents.name = "MountComponents";
    this.group.add(mountComponents);
    this.subParts.set("MountComponents", mountComponents);

    // Dark sensors/connectors (separate mesh for contrast)
    const sensorGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const z = -0.2 + i * 0.07;
      // Sensor body (dark)
      const sensorGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 8);
      sensorGeo.rotateX(Math.PI / 2);
      sensorGeo.translate(0.11, -0.1, z);
      sensorGeos.push(sensorGeo);

      const sensorGeo2 = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 8);
      sensorGeo2.rotateX(Math.PI / 2);
      sensorGeo2.translate(-0.11, -0.1, z);
      sensorGeos.push(sensorGeo2);
    }

    const mergedSensorGeo = this.mergeBufferGeometries(sensorGeos);
    const sensorComponents = new THREE.Mesh(mergedSensorGeo, darkMat);
    sensorComponents.name = "SensorComponents";
    this.group.add(sensorComponents);
    this.subParts.set("SensorComponents", sensorComponents);

    // Raised plates with bolt circles (bright aluminum)
    const plateGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const z = -0.15 + i * 0.15;
      // Raised plate
      const plateGeo = new THREE.BoxGeometry(0.02, 0.003, 0.02);
      plateGeo.translate(0.1, -0.1, z);
      plateGeos.push(plateGeo);

      // Bolt circle on plate
      for (let j = 0; j < 4; j++) {
        const angle = (j / 4) * Math.PI * 2;
        const r = 0.01;
        // Bolt on plate
        const boltGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.008, 6);
        boltGeo.rotateX(Math.PI / 2);
        boltGeo.translate(
          0.1 + Math.cos(angle) * r,
          -0.1 + Math.sin(angle) * r,
          z,
        );
        plateGeos.push(boltGeo);
      }
    }

    const mergedPlateGeo = this.mergeBufferGeometries(plateGeos);
    const raisedPlates = new THREE.Mesh(mergedPlateGeo, brightMat);
    raisedPlates.name = "RaisedPlates";
    this.group.add(raisedPlates);
    this.subParts.set("RaisedPlates", raisedPlates);

    for (const g of mountGeos) g.dispose();
    for (const g of sensorGeos) g.dispose();
    for (const g of plateGeos) g.dispose();
  }

  private mergeBufferGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
    // Simple merge — concatenate position and normal attributes.
    const positions: number[] = [];
    const normals: number[] = [];

    for (const geo of geometries) {
      const posAttr = geo.getAttribute("position");
      const normAttr = geo.getAttribute("normal");

      if (posAttr) {
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < arr.length; i++) {
          positions.push(arr[i]);
        }
      }

      if (normAttr) {
        const arr = normAttr.array as Float32Array;
        for (let i = 0; i < arr.length; i++) {
          normals.push(arr[i]);
        }
      }
    }

    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    mergedGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));

    return mergedGeo;
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry?.dispose();
    });
    for (const mat of this.materials) mat.dispose();
  }
}
