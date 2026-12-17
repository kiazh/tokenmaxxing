import * as THREE from 'three';
import { EngineSimulation } from './core/EngineSimulation.js';
import { SceneManager } from './scene/SceneManager.js';
import { CameraController } from './scene/CameraController.js';
import { EngineControls } from './controls/EngineControls.js';
import { EngineHUD } from './ui/EngineHUD.js';
import { EngineSound } from './core/EngineSound.js';

/**
 * Application entry point. Wires together the engine simulation, scene,
 * camera controller, control panel and HUD, and runs the render loop with
 * requestAnimationFrame. Rendering FPS is tracked separately from the
 * physics-calculation time so the engine's rotational state stays consistent.
 */
async function main(): Promise<void> {
  // Root application container.
  let app = document.getElementById('app') as HTMLElement | null;
  if (!app) {
    app = document.createElement('div');
    app.id = 'app';
    document.body.appendChild(app);
  }

  // Create layout containers for the HUD and control panel.
  const hudContainer = document.createElement('div');
  hudContainer.className = 'hud-container';
  const controlContainer = document.createElement('div');
  controlContainer.className = 'control-container';
  app.appendChild(hudContainer);
  app.appendChild(controlContainer);

  // Engine simulation (single source of truth: crank angle).
  const simulation = new EngineSimulation();

  // Scene manager (renderer, scene, lighting, resize handling).
  const sceneManager = new SceneManager(app, simulation);

  // Camera controller with OrbitControls and view presets.
  const cameraController = new CameraController(
    sceneManager.camera,
    simulation,
    sceneManager.renderer.domElement,
  );

  // Engine sound synthesis (Web Audio), synced to the firing order.
  const engineSound = new EngineSound();

  // Control panel with callbacks for extension features.
  const controls = new EngineControls(controlContainer, simulation, {
    onScreenshot: () => takeScreenshot(sceneManager),
    onRecordStart: () => startRecording(engineSound, simulation),
    onRecordStop: () => stopRecording(),
    onAutoRotateToggle: (enabled) => setAutoRotate(enabled, cameraController),
  });

  // HUD for real-time information.
  const hud = new EngineHUD(hudContainer, simulation);

  // Wire the camera view buttons to the controller.
  controls.onSetView = (preset) => cameraController.setView(preset);

  // Render loop state.
  let lastTime = performance.now();
  let fps = 0;
  let fpsSmooth = 0;
  let autoRotate = false;
  let recordingActive = false;
  let recorder: MediaRecorder | null = null;
  let recordedChunks: Blob[] = [];
  let wasRunning = false;

  function animate(): void {
    const now = performance.now();
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    // FPS tracking (smoothed), separate from physics time.
    const instFps = 1 / Math.max(dt, 1e-6);
    fpsSmooth += (instFps - fpsSmooth) * 0.1;
    fps = fpsSmooth;

    // Update engine rotation (fixed-timestep accumulator inside).
    simulation.update(dt);

    // Engine sound: start/stop on running transitions and modulate while running.
    const isRunning = simulation.running;
    if (isRunning && !wasRunning) {
      engineSound.start(simulation.rpm);
    } else if (!isRunning && wasRunning) {
      engineSound.stop();
    }
    wasRunning = isRunning;
    if (isRunning) {
      engineSound.update(
        simulation.getCrankAngleRad(),
        simulation.rpm,
        simulation.getFiringCylinder(),
      );
    }

    // Camera update (damping + preset transitions).
    cameraController.update(dt);

    // Auto-rotate presentation mode.
    if (autoRotate) {
      cameraController.controls.autoRotate = true;
      cameraController.controls.autoRotateSpeed = 1.0;
    } else {
      cameraController.controls.autoRotate = false;
    }

    // Update HUD with real-time values.
    const strokes: number[] = [];
    const pistonPositions: number[] = [];
    const pistonVelocities: number[] = [];
    for (let id = 1; id <= 8; id++) {
      strokes.push(simulation.cycle.getStroke(id));
      const state = simulation.kinematics.getPistonState(simulation.getCrankAngleRad(), id);
      pistonPositions.push(state.strokeM);
      pistonVelocities.push(state.velocityPerRad * simulation.getCrankOmega());
    }

    hud.update({
      rpm: simulation.rpm,
      crankAngleDeg: simulation.getCrankAngleDeg(),
      camAngleDeg: simulation.getCamAngleDeg(),
      firingCylinder: simulation.getFiringCylinder(),
      fps,
      strokes,
      pistonPositions,
      pistonVelocities,
    });

    // Render the frame.
    sceneManager.render();

    requestAnimationFrame(animate);
  }

  function takeScreenshot(sceneManager: SceneManager): void {
    // Render at high resolution for one frame, then capture.
    const canvas = sceneManager.renderer.domElement;
    const prevSize = sceneManager.renderer.getSize(new THREE.Vector2());
    sceneManager.renderer.setSize(3840, 2160, false);
    sceneManager.render();
    const dataUrl = canvas.toDataURL('image/png');
    // Restore normal size.
    sceneManager.renderer.setSize(prevSize.x, prevSize.y, false);
    // Trigger download.
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'v8-engine-screenshot.png';
    link.click();
  }

  function startRecording(engineSound: EngineSound, simulation: EngineSimulation): void {
    recordingActive = true;
    recordedChunks = [];
    if (typeof MediaRecorder !== 'undefined') {
      try {
        recorder = new MediaRecorder(engineSound.getAudioContext() as any);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunks.push(e.data);
        };
        recorder.start();
      } catch {
        recorder = null;
      }
    }
  }

  function stopRecording(): void {
    recordingActive = false;
    if (recorder) {
      recorder.stop();
      recorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'engine-recording.webm';
        link.click();
        URL.revokeObjectURL(url);
        recordedChunks = [];
      };
    }
  }

  function setAutoRotate(enabled: boolean, cameraController: CameraController): void {
    autoRotate = enabled;
  }

  // Start the render loop.
  requestAnimationFrame(animate);

  // Ensure audio context is resumed on user interaction.
  const resumeAudio = () => engineSound.resume();
  document.addEventListener('pointerdown', resumeAudio, { once: true });
}

main().catch((err) => {
  console.error('Failed to start the simulator:', err);
});