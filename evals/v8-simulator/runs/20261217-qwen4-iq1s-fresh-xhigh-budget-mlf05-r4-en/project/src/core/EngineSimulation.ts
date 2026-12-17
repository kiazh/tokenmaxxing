import * as THREE from 'three';
import { ENGINE, degToRad, radToDeg, normalizeAngleRad } from './EngineSpec.js';
import { EngineKinematics } from './EngineKinematics.js';
import { FourStrokeCycle } from './FourStrokeCycle.js';
import { MaterialLibrary } from './Materials.js';
import { EngineBlock } from '../components/EngineBlock.js';
import { Piston } from '../components/Piston.js';
import { ConnectingRod } from '../components/ConnectingRod.js';
import { Crankshaft } from '../components/Crankshaft.js';
import { Camshaft } from '../components/Camshaft.js';
import { ValveAssembly } from '../components/ValveAssembly.js';
import { CombustionEffect } from '../effects/CombustionEffect.js';

/** Fixed physics timestep (s) used to decouple engine rotation from render FPS. */
const PHYSICS_DT = 1 / 240;

/** Engine display options that can be toggled by the user. */
export interface DisplayOptions {
  blockVisible: boolean;
  blockOpacity: number;
  headsVisible: boolean;
  pistonsVisible: boolean;
  rodsVisible: boolean;
  crankVisible: boolean;
  camshaftsVisible: boolean;
  valvesVisible: boolean;
  combustionVisible: boolean;
}

/**
 * Central engine simulation orchestrator. Holds all moving parts and drives
 * them from a single crankshaft rotation angle (the single source of truth).
 * Engine rotation uses a fixed-timestep accumulator so that the rotational
 * state stays consistent even when the render frame rate changes.
 */
export class EngineSimulation {
  readonly root = new THREE.Group();

  readonly kinematics = new EngineKinematics();
  readonly cycle: FourStrokeCycle;
  readonly materials: MaterialLibrary;

  readonly block: EngineBlock;
  readonly pistons: Piston[] = [];
  readonly rods: ConnectingRod[] = [];
  readonly crankshaft: Crankshaft;
  readonly camshafts: Camshaft[] = [];
  readonly valveAssemblies: ValveAssembly[] = [];
  readonly combustion: CombustionEffect;

  /** Current crankshaft rotation angle in radians (mod 2PI). */
  private crankAngleRad = 0;
  /** Accumulated physics time for the fixed-timestep accumulator. */
  private accumulator = 0;

  rpm = 800;
  running = false;
  direction = 1;
  timeScale = 1;

  /** Exploded-view separation offset per part group (m). */
  private explodedOffsets = new Map<THREE.Object3D, THREE.Vector3>();
  private explodedActive = false;
  private explodedProgress = 0;

  /** Section-view clipping plane. */
  private sectionPlane: THREE.Plane | null = null;

  constructor() {
    this.cycle = new FourStrokeCycle(this.kinematics);
    this.materials = new MaterialLibrary();

    this.block = new EngineBlock(this.materials, this.kinematics);
    this.crankshaft = new Crankshaft(this.materials);
    this.combustion = new CombustionEffect(this.materials, this.kinematics, this.cycle);

    for (let id = 1; id <= 8; id++) {
      this.pistons.push(new Piston(this.materials, this.kinematics, id));
      this.rods.push(new ConnectingRod(this.materials, this.kinematics, id));
      this.valveAssemblies.push(new ValveAssembly(this.materials, this.kinematics, id));
    }
    for (const bank of ['A', 'B'] as const) {
      this.camshafts.push(new Camshaft(this.materials, bank));
    }

    this.root.add(
      this.block.group,
      this.crankshaft.group,
      this.combustion.group,
    );
    for (const p of this.pistons) this.root.add(p.group);
    for (const r of this.rods) this.root.add(r.group);
    for (const v of this.valveAssemblies) this.root.add(v.group);
    for (const c of this.camshafts) this.root.add(c.group);

    this.recordExplodedOffsets();
  }

  /** Record the natural separation direction for each part in exploded view. */
  private recordExplodedOffsets(): void {
    const add = (obj: THREE.Object3D, dir: THREE.Vector3, dist = 0.12) => {
      this.explodedOffsets.set(obj, dir.clone().multiplyScalar(dist));
    };
    for (let id = 1; id <= 8; id++) {
      const cyl = this.kinematics.getCylinder(id);
      add(this.pistons[id - 1].group, cyl.axis);
      add(this.rods[id - 1].group, cyl.axis);
      add(this.valveAssemblies[id - 1].group, cyl.axis);
    }
    add(this.crankshaft.group, new THREE.Vector3(0, 0, 1));
    for (const c of this.camshafts) add(c.group, new THREE.Vector3(0, 1, 0), 0.16);
    add(this.block.group, new THREE.Vector3(0, 1, 0), 0.2);
  }

  /** Advance the engine by real elapsed time using a fixed-timestep accumulator. */
  update(dtSeconds: number): void {
    if (this.running) {
      this.accumulator += dtSeconds * this.timeScale;
      let steps = 0;
      while (this.accumulator >= PHYSICS_DT && steps < 120) {
        this.stepPhysics(PHYSICS_DT);
        this.accumulator -= PHYSICS_DT;
        steps++;
      }
    }
    this.updateExploded(dtSeconds);
    this.applyParts();
  }

  /** One fixed physics step: advance the crank angle. */
  private stepPhysics(dt: number): void {
    const omega = (2 * Math.PI * this.rpm) / 60;
    this.crankAngleRad = normalizeAngleRad(this.crankAngleRad + omega * dt * this.direction);
  }

  /** Apply kinematic results to all moving parts, then exploded offsets. */
  private applyParts(): void {
    const angle = this.crankAngleRad;
    for (const p of this.pistons) p.update(angle);
    for (const r of this.rods) r.update(angle);
    this.crankshaft.update(angle, this.direction);
    for (const c of this.camshafts) c.update(angle, this.direction);
    for (const v of this.valveAssemblies) v.update(angle);
    this.combustion.update(angle);
    this.cycle.update(angle);

    // Add exploded-view separation on top of the kinematic positions.
    if (this.explodedProgress > 0) {
      for (const [obj, offset] of this.explodedOffsets) {
        obj.position.add(offset.clone().multiplyScalar(this.explodedProgress));
      }
    }
  }

  /** Set the crank angle directly (in degrees, 0-720). */
  setCrankAngleDeg(deg: number): void {
    this.crankAngleRad = normalizeAngleRad(degToRad(mod720(deg)));
    this.applyParts();
  }

  /** Step the crank angle by one degree (or a given amount). */
  stepCrankAngleDeg(deg = 1): void {
    this.crankAngleRad = normalizeAngleRad(this.crankAngleRad + degToRad(deg) * this.direction);
    this.applyParts();
  }

  start(): void {
    this.running = true;
  }

  stop(): void {
    this.running = false;
    this.accumulator = 0;
  }

  setRpm(rpm: number): void {
    this.rpm = Math.max(0, Math.min(8000, rpm));
  }

  setTimeScale(ts: number): void {
    this.timeScale = ts;
  }

  setDirection(dir: number): void {
    this.direction = dir >= 0 ? 1 : -1;
  }

  /** Toggle exploded view with smooth animation. */
  setExploded(enabled: boolean): void {
    this.explodedActive = enabled;
  }

  /** Update the exploded-view interpolation (call each frame). */
  updateExploded(dtSeconds: number): void {
    const target = this.explodedActive ? 1 : 0;
    const speed = 2.5;
    this.explodedProgress += (target - this.explodedProgress) * Math.min(1, dtSeconds * speed);
    if (Math.abs(this.explodedProgress - target) < 0.001) {
      this.explodedProgress = target;
    }
  }

  /** Apply display options to the model. */
  applyDisplayOptions(opts: DisplayOptions): void {
    this.block.setVisible('crankcase', opts.blockVisible);
    this.block.setVisible('oilPan', opts.blockVisible);
    this.block.setVisible('bankA', opts.blockVisible);
    this.block.setVisible('bankB', opts.blockVisible);
    this.block.setVisible('headA', opts.headsVisible);
    this.block.setVisible('headB', opts.headsVisible);
    this.block.setVisible('valveCoverA', opts.headsVisible);
    this.block.setVisible('valveCoverB', opts.headsVisible);
    this.block.setVisible('intakeManifold', opts.blockVisible);
    this.block.setVisible('exhaustManifold', opts.blockVisible);

    for (const p of this.pistons) p.group.visible = opts.pistonsVisible;
    for (const r of this.rods) r.group.visible = opts.rodsVisible;
    this.crankshaft.group.visible = opts.crankVisible;
    for (const c of this.camshafts) c.group.visible = opts.camshaftsVisible;
    for (const v of this.valveAssemblies) v.group.visible = opts.valvesVisible;
    this.combustion.setVisible(opts.combustionVisible);

    this.block.setOpacity(opts.blockOpacity);
  }

  /** Enable or disable X-ray mode: block semi-transparent, internals opaque. */
  setXray(enabled: boolean): void {
    if (enabled) {
      this.applyDisplayOptions({
        blockVisible: true,
        blockOpacity: 0.2,
        headsVisible: true,
        pistonsVisible: true,
        rodsVisible: true,
        crankVisible: true,
        camshaftsVisible: true,
        valvesVisible: true,
        combustionVisible: true,
      });
    } else {
      this.applyDisplayOptions({
        blockVisible: true,
        blockOpacity: 1,
        headsVisible: true,
        pistonsVisible: true,
        rodsVisible: true,
        crankVisible: true,
        camshaftsVisible: true,
        valvesVisible: true,
        combustionVisible: true,
      });
    }
  }

  /** Enable or disable the geometric section (cutaway) view. */
  setSection(enabled: boolean): void {
    this.sectionPlane = enabled ? new THREE.Plane(new THREE.Vector3(0, 0, -1), 0) : null;
    // Apply clipping to all materials in the scene graph.
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.clippingPlanes = this.sectionPlane ? [this.sectionPlane] : [];
        m.clipShadows = true;
        m.needsUpdate = true;
      }
    });
  }

  /** Highlight a specific cylinder (cylinder focus mode). */
  setCylinderFocus(id: number | null): void {
    this.focusedCylinderId = id;
    for (let i = 1; i <= 8; i++) {
      const focus = id === i;
      this.pistons[i - 1].setHighlight(focus);
      this.rods[i - 1].setHighlight(focus);
      this.combustion.setCylinderHighlight(i, focus);
    }
  }

  /** The currently focused cylinder id (null if none). */
  focusedCylinderId: number | null = null;

  /** Get the current crank angle in degrees (0-720). */
  getCrankAngleDeg(): number {
    return mod720(radToDeg(this.crankAngleRad));
  }

  /** Get the current crank angle in radians (mod 2PI). */
  getCrankAngleRad(): number {
    return this.crankAngleRad;
  }

  /** Get the current firing cylinder. */
  getFiringCylinder(): number {
    return this.cycle.firingCylinder;
  }

  /** Get the crank angular velocity in rad/s. */
  getCrankOmega(): number {
    return (2 * Math.PI * this.rpm) / 60;
  }

  /** Get the camshaft angle in degrees. */
  getCamAngleDeg(): number {
    return mod360(radToDeg(this.crankAngleRad * 0.5));
  }

  dispose(): void {
    this.materials.dispose();
    this.combustion.dispose();
  }
}

/** Normalize a degree angle into [0,720). */
function mod720(d: number): number {
  let x = d % 720;
  if (x < 0) x += 720;
  return x;
}

/** Normalize a degree angle into [0,360). */
function mod360(d: number): number {
  let x = d % 360;
  if (x < 0) x += 360;
  return x;
}