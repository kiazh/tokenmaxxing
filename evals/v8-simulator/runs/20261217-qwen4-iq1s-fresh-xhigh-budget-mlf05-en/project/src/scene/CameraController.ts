import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { type CylinderKinematics } from "../core/EngineKinematics";

/** Named camera views for smooth transitions */
export type CameraView =
  | "full"
  | "front"
  | "side"
  | "top"
  | "crankshaft"
  | "cylinder";

/**
 * Manages the camera, OrbitControls interaction, and smooth view transitions.
 * Mouse drag rotates, wheel zooms, right-drag pans. Transitions animate
 * camera position and orbit target with easing.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private transition: {
    active: boolean;
    startTime: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;

  private cyls: CylinderKinematics[];
  private trackingCylinder: number | null = null;

  constructor(cyls: CylinderKinematics[], domElement: HTMLElement) {
    this.cyls = cyls;

    // --- Camera ---
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.camera.position.set(180, 140, 220);

    // --- OrbitControls (drag rotate, wheel zoom, right-drag pan) ---
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 40;
    this.controls.maxDistance = 600;
    this.controls.target.set(0, 20, 0);
    this.controls.update();

    // Default to full engine view
    this.transitionTo("full", 1.2);
  }

  /** Smoothly transition the camera to a named view */
  transitionTo(view: CameraView, duration = 1.0): void {
    const target = new THREE.Vector3(0, 20, 0);
    let pos = new THREE.Vector3(180, 140, 220);

    switch (view) {
      case "full":
        pos.set(200, 150, 240);
        target.set(0, 20, 0);
        break;
      case "front":
        pos.set(0, 60, -260);
        target.set(0, 20, 0);
        break;
      case "side":
        pos.set(280, 70, 0);
        target.set(0, 20, 0);
        break;
      case "top":
        pos.set(0, 300, 0);
        target.set(0, 20, 0);
        break;
      case "crankshaft":
        pos.set(120, 40, 120);
        target.set(0, 0, 60);
        break;
      case "cylinder":
        // Handled separately when a cylinder is selected
        break;
    }

    this.startTransition(pos, target, duration);
  }

  /** Transition to a specific cylinder's location */
  transitionToCylinder(cylIndex: number, duration = 1.0): void {
    const cyl = this.cyls.find((c) => c.index === cylIndex);
    if (!cyl) return;

    const target = new THREE.Vector3().copy(cyl.axis).multiplyScalar(40).add(new THREE.Vector3(0, 35, 0));
    const pos = new THREE.Vector3().copy(cyl.axis).multiplyScalar(120).add(new THREE.Vector3(0, 60, 0));

    this.startTransition(pos, target, duration);
    this.trackingCylinder = cylIndex;
  }

  private startTransition(toPos: THREE.Vector3, toTarget: THREE.Vector3, duration: number): void {
    this.transition = {
      active: true,
      startTime: performance.now(),
      duration: duration * 1000,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
    };
  }

  /** Update called each frame: animate transitions and apply controls */
  update(dt: number): void {
    // Animate active transition
    if (this.transition && this.transition.active) {
      const elapsed = performance.now() - this.transition.startTime;
      const t = Math.min(1, elapsed / this.transition.duration);
      // Ease-in-out cubic
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.camera.position.lerpVectors(this.transition.fromPos, this.transition.toPos, eased);
      this.controls.target.lerpVectors(this.transition.fromTarget, this.transition.toTarget, eased);

      if (t >= 1) {
        this.transition.active = false;
        this.transition = null;
      }
    }

    // Track a cylinder if selected (keep target on it)
    if (this.trackingCylinder !== null && !this.transition) {
      const cyl = this.cyls.find((c) => c.index === this.trackingCylinder);
      if (cyl) {
        const target = new THREE.Vector3().copy(cyl.axis).multiplyScalar(40).add(new THREE.Vector3(0, 35, 0));
        this.controls.target.lerp(target, 0.1);
      }
    }

    this.controls.update();
  }

  setTrackingCylinder(index: number | null): void {
    this.trackingCylinder = index;
  }

  getTrackingCylinder(): number | null {
    return this.trackingCylinder;
  }
}