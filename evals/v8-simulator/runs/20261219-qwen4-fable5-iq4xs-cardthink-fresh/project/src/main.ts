// Three.js V8 Engine Interactive 3D Simulator entry point.
// The crank angle is the single source of truth that every engine part
// reads to place itself; the animation loop separates real-time physics
// integration from rendering FPS handling.

import * as THREE from "three";
import { SceneManager } from "./scene/SceneManager";
import { CameraController } from "./scene/CameraController";
import { integrateCrank } from "./core/EngineSimulation";
import { EngineControls } from "./controls/EngineControls";
import { EngineHUD } from "./ui/EngineHUD";

const state = {
  crankAngle: 0,
  rpm: 800,
  running: false,
  speedFactor: 1,
};

function main(): void {
  const container = document.getElementById("canvas-container")!;
  const manager = new SceneManager(container);
  const camera = new CameraController(manager.camera, container);

  const hud = new EngineHUD(document);
  const controls = new EngineControls(state, {
    onStateChange: (next) => {
      void next;
    },
  });
  controls.syncFromUi();

  const stepButtons = [
    { id: "btn-step-15", degrees: 15 },
    { id: "btn-step-90", degrees: 90 },
    { id: "btn-step-45", degrees: 45 },
    { id: "btn-step-180", degrees: 180 },
  ];
  for (const step of stepButtons) {
    document.getElementById(step.id)!.addEventListener("click", () => {
      controls.stepBy(step.degrees);
    });
  }

  const pistonInfo = [
    { position: 0, velocity: 0 },
  ];
  const fpsRow = document.getElementById("fps-row")!;

  let lastTime = performance.now();
  let fpsAccumulator = 0;
  let fpsFrames = 0;
  let fps = 0;

  const loop = (now: number): void => {
    requestAnimationFrame((t) => loop(t));
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Physics time handling separate from rendering FPS: the engine's
    // rotational state stays consistent even when the frame rate changes.
    integrateCrank(state, dt);
    hud.update(state, dt, pistonInfo, fps);

    fpsAccumulator += dt;
    fpsFrames += 1;
    if (fpsAccumulator >= 0.5) {
      fps = Math.round(fpsFrames / fpsAccumulator);
      fpsFrames = 0;
      fpsAccumulator = 0;
    }
    manager.renderer.render(manager.scene, manager.camera);
    void camera;
    void fpsRow;
  };
  requestAnimationFrame((t) => loop(t));
}

void THREE;
main();
