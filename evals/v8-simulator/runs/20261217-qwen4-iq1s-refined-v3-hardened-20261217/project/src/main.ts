import { EngineSimulation } from "./core/EngineSimulation";
import { SceneManager } from "./scene/SceneManager";
import { EngineControls } from "./controls/EngineControls";
import { EngineHUD } from "./ui/EngineHUD";

/**
 * main.ts — application entry point.
 *
 * Creates the engine simulation (Single Source of Truth), the scene manager
 * (renderer / lights / camera / engine model), wires the control panel and
 * HUD, and runs the requestAnimationFrame loop. Render FPS handling is kept
 * separate from the engine's physical rotation time so the rotational state
 * stays consistent even when the frame rate changes.
 */

function getEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

async function bootstrap(): Promise<void> {
  // 1) Engine simulation — the Single Source of Truth for crank rotation.
  const sim = new EngineSimulation({
    crankRadius: 0.045, // 45 mm crank radius (stroke radius)
    rodLength: 0.16, // 160 mm center-to-center rod length
    bankAngleDeg: 45, // 90° V bank angle
    pinSpacingZ: 0.10, // 0.10 m spacing between crank throws along Z axis
  });

  // 2) Scene manager — renderer, scene, lighting, camera, engine model.
  const sceneManager = new SceneManager(sim, {
    maxPixelRatio: 2,
    shadows: true,
  });
  sceneManager.mount(getEl("canvas-container"));

  // 3) HUD — real-time engine information.
  const hud = new EngineHUD(sim, {
    hudLive: getEl("hud-live"),
    cylDiagram: getEl("cyl-diagram"),
    cylLegend: getEl("cyl-legend"),
    firingOrder: getEl("firing-order"),
    fpsBadge: getEl("fps-badge"),
  });

  // 4) Controls — wire the control panel.
  const controls = new EngineControls({ sim, sceneManager, hud });

  // 5) Animation loop.
  let lastTime = performance.now();

  function tick(): void {
    const now = performance.now();
    const dtSeconds = (now - lastTime) / 1000;
    lastTime = now;

    try {
      // Engine pipeline: physics → components → camera → render.
      sceneManager.update(dtSeconds);

      // UI updates.
      controls.update(dtSeconds);
      hud.update();
      hud.setFps(sceneManager.fps > 0 ? sceneManager.fps : Math.round(1 / dtSeconds));
    } catch (err) {
      console.error("Simulation error:", err);
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  // Keyboard shortcuts (convenience).
  window.addEventListener("keydown", (e) => {
    switch (e.code) {
      case "Space":
        // Toggle start/stop.
        document.getElementById("btn-start-stop")?.click();
        e.preventDefault();
        break;
      case "ArrowLeft":
        document.getElementById("btn-step-back")?.click();
        break;
      case "ArrowRight":
        document.getElementById("btn-step-fwd")?.click();
        break;
    }
  });
}

bootstrap().catch((err) => {
  console.error("Failed to bootstrap:", err);
  const container = document.getElementById("canvas-container");
  if (container) {
    container.innerHTML = `<div style="color:#f87171;padding:20px;font-family:monospace">오류: ${err}</div>`;
  }
});
