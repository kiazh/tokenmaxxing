import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EngineKinematics, DEG2RAD } from "../core/EngineKinematics";

/**
 * CameraController — manages the camera and OrbitControls with preset views
 * and smooth animated transitions.
 *
 * Interaction (per spec §7):
 *   - Mouse drag: 360° rotation
 *   - Wheel: zoom in/out
 *   - Right-click drag: pan
 *
 * Preset views: full engine, front, side, top, crankshaft close-up, and
 * cylinder tracking. Transitions are animated smoothly (not snapped).
 */

export type CameraView =
  | "full"
  | "front"
  | "side"
  | "top"
  | "crankshaft"
  | "cylinder";

export interface CameraControllerOptions {
  /** Engine kinematics for cylinder tracking. */
  kin: EngineKinematics;
  /** Transition duration in seconds. */
  transitionDuration?: number;
}

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private kin: EngineKinematics;
  private transitionDuration: number;

  // Current view state for smooth transitions.
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();
  private transitionTime = 0;
  private transitioning = false;

  // Cylinder tracking state.
  private trackedCylinder: number | null = null;

  constructor(
    public renderer: THREE.WebGLRenderer,
    opts: CameraControllerOptions,
  ) {
    this.kin = opts.kin;
    this.transitionDuration = opts.transitionDuration ?? 0.45;

    this.camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.01,
      100,
    );
    this.camera.position.set(0.6, 0.4, 0.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 3.0;
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    // Start at the full engine view.
    this.setView("full", true);
  }

  /** Set a named preset view (optionally snapping instantly). */
  setView(view: CameraView, instant = false): void {
    const pos = new THREE.Vector3();
    const target = new THREE.Vector3();

    switch (view) {
      case "full":
        // Centered 3/4 view that fills the central viewport area.
        // Tightened ~20% closer so the engine occupies more of the frame.
        pos.set(0.62, 0.37, 0.82);
        target.set(-0.02, 0.02, 0.0);
        break;
      case "front":
        // Looking at the engine from the front (−Z side).
        pos.set(0, 0.1, -1.0);
        target.set(0, 0, 0);
        break;
      case "side":
        // Looking from the side (+X).
        pos.set(1.0, 0.1, 0);
        target.set(0, 0, 0);
        break;
      case "top":
        pos.set(0, 1.0, 0.001);
        target.set(0, 0, 0);
        break;
      case "crankshaft":
        // Close-up of the crankshaft / flywheel region.
        pos.set(0.25, 0.1, 0.4);
        target.set(0, 0, 0.25);
        break;
      case "cylinder":
        // Tracking a specific cylinder — handled via trackCylinder().
        return this.trackCylinder(this.trackedCylinder ?? 1);
    }

    if (instant) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.transitioning = false;
      return;
    }

    this.fromPos.copy(this.camera.position);
    this.toPos.copy(pos);
    this.fromTarget.copy(this.controls.target);
    this.toTarget.copy(target);
    this.transitionTime = 0;
    this.transitioning = true;
  }

  /** Track a specific cylinder (camera follows it). */
  trackCylinder(cylinderId: number): void {
    this.trackedCylinder = cylinderId;
    const cyl = this.kin.cylinders.find((c) => c.id === cylinderId)!;
    // Position the camera near the cylinder, looking at its head region.
    const headPos = cyl.axisU.clone().multiplyScalar(0.3);
    headPos.z = cyl.pinZ;
    const camOffset = new THREE.Vector3(0.25, 0.15, 0.2);
    this.fromPos.copy(this.camera.position);
    this.toPos.copy(headPos).add(camOffset);
    this.fromTarget.copy(this.controls.target);
    this.toTarget.copy(headPos);
    this.transitionTime = 0;
    this.transitioning = true;
  }

  /** Update the camera each frame (handles transitions + controls). */
  update(dtSeconds: number): void {
    if (this.transitioning) {
      this.transitionTime += dtSeconds;
      const t = Math.min(1, this.transitionTime / this.transitionDuration);
      // Smoothstep easing for a natural feel.
      const e = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, e);
      if (t >= 1) this.transitioning = false;
    }

    this.controls.update();
  }

  /** Get the currently tracked cylinder id. */
  get trackedCylinderId(): number | null {
    return this.trackedCylinder;
  }

  /** Resize the camera to match a new viewport size. */
  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.controls.dispose();
  }
}
