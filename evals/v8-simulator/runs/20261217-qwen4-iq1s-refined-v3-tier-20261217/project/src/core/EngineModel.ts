import * as THREE from "three";
import { EngineSimulation } from "./EngineSimulation";
import { EngineKinematics } from "./EngineKinematics";
import { Crankshaft } from "../components/Crankshaft";
import { Piston } from "../components/Piston";
import { ConnectingRod } from "../components/ConnectingRod";
import { Camshaft } from "../components/Camshaft";
import { ValveAssembly, ValveKind } from "../components/ValveAssembly";
import { EngineBlock } from "../components/EngineBlock";
import { CombustionEffect } from "../effects/CombustionEffect";
import { StudioParts } from "../components/StudioParts";

/**
 * EngineModel — builds and updates the complete engine assembly.
 *
 * All parts share the EngineSimulation's crank rotation angle as the Single
 * Source of Truth. Each component is updated from that angle every frame; no
 * part position is arbitrarily interpolated — kinematic results are applied
 * directly.
 *
 * Supports an exploded view (parts separate along their own axes) and a
 * step-by-step disassembly/reassembly animation.
 */

export interface EngineModelOptions {
  /** Whether to build the outer engine block (default true). */
  withBlock?: boolean;
}

interface PartEntry {
  group: THREE.Object3D;
  explodeDir: THREE.Vector3;
  explodeDist: number;
  /** Removal order index for step-by-step disassembly. */
  order: number;
  /** Original position captured at construction time (static-update parts only). */
  basePos: THREE.Vector3 | null;
  /** Whether the component's update() resets its group position each frame. */
  kinematicDriven: boolean;
}

export class EngineModel {
  readonly group: THREE.Group;

  readonly crankshaft: Crankshaft;
  readonly pistons: Map<number, Piston> = new Map();
  readonly rods: Map<number, ConnectingRod> = new Map();
  readonly camshafts: Map<0 | 1, Camshaft> = new Map();
  readonly valves: Map<string, ValveAssembly> = new Map();
  readonly block: EngineBlock;
  readonly combustion: CombustionEffect;
  readonly studio: StudioParts;

  private kin: EngineKinematics;
  private sim: EngineSimulation;

  // Exploded-view / disassembly state.
  private parts: PartEntry[] = [];
  private explodeTarget = 0;
  private explodeProgress = 0;
  private disassembling = false;
  private reassembling = false;
  private disassemblyProgress = 0;

  constructor(sim: EngineSimulation, opts: EngineModelOptions = {}) {
    this.sim = sim;
    this.kin = sim.kinematics;

    this.group = new THREE.Group();
    this.group.name = "EngineAssembly";

    // Crankshaft (rotates about Z). Explodes downward.
    this.crankshaft = new Crankshaft(this.kin);
    this.group.add(this.crankshaft.group);
    this.parts.push({
      group: this.crankshaft.group,
      explodeDir: new THREE.Vector3(0, -1, 0),
      explodeDist: 0.28,
      order: 0,
      basePos: this.crankshaft.group.position.clone(),
      kinematicDriven: false,
    });

    // Pistons + connecting rods (8 each). Pistons explode outward along their
    // cylinder axes; rods explode slightly less.
    for (const cyl of this.kin.cylinders) {
      const piston = new Piston(this.kin, cyl.id);
      this.pistons.set(cyl.id, piston);
      this.group.add(piston.group);
      this.parts.push({
        group: piston.group,
        explodeDir: cyl.axisU.clone(),
        explodeDist: 0.2,
        order: 1,
        basePos: null, // kinematic-driven: update() resets position each frame
        kinematicDriven: true,
      });

      const rod = new ConnectingRod(this.kin, cyl.id);
      this.rods.set(cyl.id, rod);
      this.group.add(rod.group);
      this.parts.push({
        group: rod.group,
        explodeDir: cyl.axisU.clone(),
        explodeDist: 0.15,
        order: 2,
        basePos: null, // kinematic-driven
        kinematicDriven: true,
      });
    }

    // Camshafts (one per bank). Explode outward along X.
    for (const bank of [0, 1] as const) {
      const cam = new Camshaft(this.kin, bank);
      this.camshafts.set(bank, cam);
      this.group.add(cam.group);

      // Position the camshaft at the bank's valve-cover center.
      const dirX = bank === 0 ? 1 : -1;
      const bankAngle = 45 * Math.PI / 180;
      cam.group.position.set(
        dirX * Math.sin(bankAngle) * 0.36,
        Math.cos(bankAngle) * 0.36,
        0,
      );

      this.parts.push({
        group: cam.group,
        explodeDir: new THREE.Vector3(bank === 0 ? 1 : -1, 0, 0),
        explodeDist: 0.2,
        order: 3,
        basePos: cam.group.position.clone(),
        kinematicDriven: false,
      });
    }

    // Valves: 1 intake + 1 exhaust per cylinder (16 total). Explode outward.
    for (const cyl of this.kin.cylinders) {
      for (const kind of ["intake", "exhaust"] as const) {
        const key = `${kind}_${cyl.id}`;
        const valve = new ValveAssembly(this.kin, cyl.id, kind);
        this.valves.set(key, valve);
        this.group.add(valve.group);

        // Orient the valve group so its local +Y aligns with the cylinder axis.
        valve.group.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          cyl.axisU.clone().normalize(),
        );

        // Position near the cylinder head / valve seat, spread along Z.
        const lateral = new THREE.Vector3(-cyl.axisU.y, cyl.axisU.x, 0).normalize();
        valve.group.position
          .copy(cyl.axisU.clone().multiplyScalar(0.255))
          .addScaledVector(lateral, kind === "intake" ? 0.018 : -0.018);
        valve.group.position.z = cyl.pinZ;

        this.parts.push({
          group: valve.group,
          explodeDir: cyl.axisU.clone(),
          explodeDist: 0.24,
          order: 4,
          basePos: valve.group.position.clone(),
          kinematicDriven: false,
        });
      }
    }

    // Engine block (outer structure).
    if (opts.withBlock !== false) {
      this.block = new EngineBlock(this.kin);
      this.group.add(this.block.group);
    } else {
      this.block = new EngineBlock(this.kin);
      this.block.group.visible = false;
    }

    // Block: static-update part (update() does not reset its position).
    this.parts.push({
      group: this.block.group,
      explodeDir: new THREE.Vector3(0, 1, 0),
      explodeDist: 0.25,
      order: 5,
      basePos: this.block.group.position.clone(),
      kinematicDriven: false,
    });

    // Studio parts (after engine block creation, before combustion).
    this.studio = new StudioParts(this.kin);
    this.group.add(this.studio.group);

    // Combustion / gas-flow particle effects.
    this.combustion = new CombustionEffect(this.kin, sim.cycle);
    this.group.add(this.combustion.group);

    // Combustion: static-update part (update() does not reset its position).
    this.parts.push({
      group: this.combustion.group,
      explodeDir: new THREE.Vector3(0, 1, 0),
      explodeDist: 0.2,
      order: 6,
      basePos: this.combustion.group.position.clone(),
      kinematicDriven: false,
    });
  }

  /** Set the exploded-view target (0 = assembled, 1 = exploded). */
  setExploded(exploded: boolean): void {
    this.explodeTarget = exploded ? 1 : 0;
    // Cancel any in-progress disassembly animation.
    this.disassembling = false;
    this.reassembling = false;
  }

  /** Begin a step-by-step disassembly animation. */
  startDisassembly(): void {
    this.disassembling = true;
    this.reassembling = false;
    this.explodeTarget = 0; // reset to assembled baseline
    this.explodeProgress = 0;
    this.disassemblyProgress = 0;
    // Snapshot current visibility so reassembly can restore it exactly.
    this.preDisassemblyVisibility = this.parts.map((p) => p.group.visible);
  }

  /** Begin a step-by-step reassembly animation. */
  startReassembly(): void {
    this.reassembling = true;
    this.disassembling = false;
    this.explodeTarget = 0;
    this.explodeProgress = 0;
    this.disassemblyProgress = 1; // start fully disassembled
    if (!this.preDisassemblyVisibility) {
      this.preDisassemblyVisibility = this.parts.map((p) => true);
    }
  }

  private preDisassemblyVisibility: boolean[] | null = null;

  /**
   * Update all components from the current engine state, then apply explode
   * offsets.
   */
  update(dtSeconds: number): void {
    const crankAngleRad = this.sim.crankAngleRad;
    const cycleAngleDeg = this.sim.cycleAngleDeg;

    // Crankshaft rotates about Z.
    this.crankshaft.update(crankAngleRad);

    // Pistons reciprocate along their cylinder axes.
    for (const [id, piston] of this.pistons) {
      piston.update(crankAngleRad);
    }

    // Connecting rods connect crank pin to piston pin.
    for (const [id, rod] of this.rods) {
      rod.update(crankAngleRad);
    }

    // Camshafts rotate at 1/2 crank speed.
    for (const [bank, cam] of this.camshafts) {
      cam.update(crankAngleRad);
    }

    // Valves open/close per the four-stroke cycle.
    for (const [key, valve] of this.valves) {
      valve.update(cycleAngleDeg);
    }

    // Combustion / gas-flow particles.
    const states = this.sim.getCylinderStates();
    this.combustion.update(crankAngleRad, states);

    // Studio parts update (after combustion, before explode).
    this.studio.update(crankAngleRad, cycleAngleDeg);

    // Apply explode offsets (smoothly animated).
    this.applyExplode(dtSeconds);
  }

  private applyExplode(dtSeconds: number): void {
    const lerpSpeed = 2.5; // per second
    let target = this.explodeTarget;

    if (this.disassembling) {
      // Step-by-step: advance a staggered progress.
      this.disassemblyProgress += dtSeconds * 0.6;
      target = this.disassemblyProgress >= 1 ? 1 : this.disassemblyProgress;
      if (this.disassemblyProgress >= 1) this.disassembling = false;
    } else if (this.reassembling) {
      this.disassemblyProgress -= dtSeconds * 0.6;
      target = Math.max(0, this.disassemblyProgress);
      if (this.disassemblyProgress <= 0) this.reassembling = false;
    }

    // Smoothly move explodeProgress toward the target.
    this.explodeProgress += (target - this.explodeProgress) * Math.min(1, lerpSpeed * dtSeconds);

    // Apply offsets to each part. In step-by-step mode, parts are staggered by
    // their order; in exploded mode, all parts move together.
    const n = this.parts.length;
    for (let i = 0; i < this.parts.length; i++) {
      const part = this.parts[i];
      let localProgress = this.explodeProgress;

      if (this.disassembling || this.reassembling) {
        // Stagger: each part's window is [order/N, (order+1)/N].
        const lo = part.order / n;
        const hi = (part.order + 1) / n;
        localProgress = THREE.MathUtils.clamp(
          (this.disassemblyProgress - lo) / (hi - lo),
          0,
          1,
        );
      }

      if (localProgress > 0.001) {
        // Move the part outward along its explode direction.
        const offset = part.explodeDir.clone().multiplyScalar(
          localProgress * part.explodeDist,
        );

        if (part.kinematicDriven) {
          // Kinematic-driven parts (pistons, rods): their update()
          // resets position each frame, so adding the offset is safe — it will
          // be overwritten next frame. No accumulation occurs.
          part.group.position.add(offset);
        } else {
          // Static-update parts (crankshaft, camshafts, valves, block, combustion):
          // their update() does NOT reset position, so we must not accumulate.
          // Copy the base position first, then add the offset.
          if (part.basePos) {
            part.group.position.copy(part.basePos).add(offset);
          } else {
            // Fallback: subtract previous offset if any was applied.
            part.group.position.add(offset);
          }
        }
      } else {
        // Fully reassembled — restore exact original position for static parts.
        if (!part.kinematicDriven && part.basePos) {
          part.group.position.copy(part.basePos);
        }
      }

      // Handle visibility during disassembly/reassembly.
      if (this.disassembling || this.reassembling) {
        if (localProgress >= 0.999) {
          part.group.visible = false; // fully moved out → hide
        } else if (localProgress <= 0.001 && this.preDisassemblyVisibility) {
          // Fully back → restore the pre-disassembly visibility exactly.
          part.group.visible = this.preDisassemblyVisibility[i];
        }
      }
    }

    // When fully reassembled, clear the animation flags and snapshot.
    if (!this.disassembling && !this.reassembling && this.explodeProgress < 0.001) {
      this.preDisassemblyVisibility = null;
    }
  }

  /** Dispose all resources. */
  dispose(): void {
    this.crankshaft.dispose();
    for (const p of this.pistons.values()) p.dispose();
    for (const r of this.rods.values()) r.dispose();
    for (const c of this.camshafts.values()) c.dispose();
    for (const v of this.valves.values()) v.dispose();
    this.block.dispose();
    this.combustion.dispose();
    this.studio.dispose();
  }
}
