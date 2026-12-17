import * as THREE from "three";
import { SceneManager } from "./scene/SceneManager";
import { CameraController } from "./scene/CameraController";
import { EngineSimulation } from "./core/EngineSimulation";
import { EngineBlock, type BlockMaterials } from "./components/EngineBlock";
import { Piston, type PistonMaterials } from "./components/Piston";
import { ConnectingRod, type RodMaterials } from "./components/ConnectingRod";
import { Crankshaft, type CrankshaftMaterials } from "./components/Crankshaft";
import { Camshaft, type CamshaftMaterials } from "./components/Camshaft";
import { ValveAssembly, type ValveMaterials } from "./components/ValveAssembly";
import { CombustionEffect } from "./effects/CombustionEffect";
import { EngineControls, type SceneParts } from "./controls/EngineControls";
import { EngineHUD } from "./ui/EngineHUD";

/** Collect all DOM element references by id for wiring */
function collectDom(): Record<string, HTMLElement> {
  const map: Record<string, HTMLElement> = {};
  document.querySelectorAll("[id]").forEach((el) => {
    map[el.id] = el as HTMLElement;
  });
  return map;
}

/** Build shared PBR materials for the engine */
function buildMaterials(): {
  block: BlockMaterials;
  piston: PistonMaterials;
  rod: RodMaterials;
  crank: CrankshaftMaterials;
  cam: CamshaftMaterials;
  valve: ValveMaterials;
} {
  const aluminum = new THREE.MeshStandardMaterial({
    color: 0xb8bcc4,
    metalness: 0.85,
    roughness: 0.35,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa0ab,
    metalness: 0.95,
    roughness: 0.25,
  });
  const castIron = new THREE.MeshStandardMaterial({
    color: 0x6a6f78,
    metalness: 0.6,
    roughness: 0.55,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xc8a060,
    metalness: 0.8,
    roughness: 0.3,
  });

  return {
    block: { aluminum, steel, castIron },
    piston: { head: aluminum, skirt: aluminum, rings: steel, pin: steel },
    rod: { body: steel, bearing: bronze },
    crank: { steel, counterweight: castIron, flywheel: steel },
    cam: { steel, lobe: steel },
    valve: { stem: steel, head: steel, spring: bronze, lifter: steel },
  };
}

/** Main application bootstrap */
function main(): void {
  const dom = collectDom();
  const viewport = dom["viewport"];

  // --- Scene manager (renderer, lights, resize) ---
  const sceneManager = new SceneManager(viewport);

  // --- Engine simulation (single source of truth: crank angle) ---
  const sim = new EngineSimulation({ rpm: 1200, isRunning: true });
  const cyls = sim.cylinders;

  // --- Materials ---
  const mats = buildMaterials();

  // --- Build components ---
  const engineBlock = new EngineBlock(cyls, mats.block);
  sceneManager.scene.add(engineBlock.group);

  const pistons = new Map<number, Piston>();
  for (const cyl of cyls) {
    const piston = new Piston(cyl, mats.piston);
    pistons.set(cyl.index, piston);
    sceneManager.scene.add(piston.group);
  }

  const rods = new Map<number, ConnectingRod>();
  for (const cyl of cyls) {
    const rod = new ConnectingRod(cyl, mats.rod);
    rods.set(cyl.index, rod);
    sceneManager.scene.add(rod.group);
  }

  const crankshaft = new Crankshaft(cyls, mats.crank);
  sceneManager.scene.add(crankshaft.group);

  const camshafts = new Map<string, Camshaft>();
  for (const bank of ["A", "B"] as const) {
    const cam = new Camshaft(cyls, bank, mats.cam);
    camshafts.set(bank, cam);
    sceneManager.scene.add(cam.group);
  }

  const valveAssemblies = new Map<number, ValveAssembly>();
  for (const cyl of cyls) {
    const va = new ValveAssembly(cyl, mats.valve);
    valveAssemblies.set(cyl.index, va);
    sceneManager.scene.add(va.group);
  }

  const combustionEffect = new CombustionEffect(cyls);
  sceneManager.scene.add(combustionEffect.group);

  // --- Camera controller ---
  const camCtrl = new CameraController(cyls, viewport);
  sceneManager.setCamera(camCtrl.camera);

  // --- Controls & HUD ---
  const parts: SceneParts = {
    engineBlock,
    pistons,
    rods,
    crankshaft,
    camshafts,
    valveAssemblies,
    combustionEffect,
  };

  const controls = new EngineControls(sim, camCtrl, parts, dom);
  const hud = new EngineHUD(sim, dom);

  // --- Render loop (requestAnimationFrame) ---
  let lastTime = performance.now();

  function animate(): void {
    const now = performance.now();
    // Real elapsed time for physics (consistent regardless of frame rate)
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Advance engine state from real time
    sim.update(dt);

    // Update all component transforms from the crank angle (kinematics)
    const crankAngleRad = (sim.state.crankAngleDeg * Math.PI) / 180;

    for (const piston of pistons.values()) piston.update(crankAngleRad, sim.state.rpm);
    for (const rod of rods.values()) rod.update(crankAngleRad);
    crankshaft.update(crankAngleRad);
    for (const cam of camshafts.values()) cam.update(crankAngleRad);
    for (const va of valveAssemblies.values()) va.update(crankAngleRad);
    combustionEffect.update(crankAngleRad, dt);

    // Modulate synthesized engine sound by RPM (extension feature)
    controls.updateAudio(sim.state.rpm);

    // Animate exploded view and camera transitions
    controls.updateExploded(dt);
    camCtrl.update(dt);

    // Update HUD (FPS tracked separately)
    hud.update(dt);

    // Render
    sceneManager.render();

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

main();