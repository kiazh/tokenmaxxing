/**
 * CameraController.ts
 * ------------------------------------------------------------------
 * Manages the camera: OrbitControls mouse interaction plus smooth
 * animated transitions between preset views.
 *
 * Mouse drag: 360° rotation, wheel: zoom, right-drag: pan.
 * Preset views: full engine, front, side, top, crankshaft close-up, and
 * a cylinder-tracking view. Transitions are eased (not snapped) so the
 * camera moves smoothly between positions.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type CameraPreset =
  | 'full'
  | 'front'
  | 'side'
  | 'top'
  | 'crankshaft'
  | 'cylinder';

export interface CameraControllerOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
}

export class CameraController {
  readonly controls: OrbitControls;

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;

  // Current transition state.
  private transitionActive = false;
  private transitionTime = 0;
  private transitionDuration = 1.2; // seconds
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();

  constructor(options: CameraControllerOptions) {
    this.camera = options.camera;
    this.domElement = options.domElement;

    this.controls = new OrbitControls(this.camera, this.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.2;
    this.controls.maxDistance = 3.0;
    this.controls.target.set(0, 0, 0);

    // Start at the full-engine view (no animation).
    this.goTo('full', false);
  }

  /** Move the camera to a preset view with smooth animation. */
  goTo(preset: CameraPreset, animate = true): void {
    const target = this.presetTransform(preset);

    if (animate) {
      this.fromPos.copy(this.camera.position);
      this.fromTarget.copy(this.controls.target);
      this.toPos.copy(target.position);
      this.toTarget.copy(target.target);
      this.transitionTime = 0;
      this.transitionActive = true;
    } else {
      this.camera.position.copy(target.position);
      this.controls.target.copy(target.target);
      this.camera.lookAt(this.controls.target);
    }
  }

  /** Update called each frame (dt in seconds). */
  update(dtSeconds: number): void {
    if (this.transitionActive) {
      this.transitionTime += dtSeconds;
      const t = Math.min(1, this.transitionTime / this.transitionDuration);
      // Smoothstep easing.
      const e = t * t * (3 - 2 * t);

      this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, e);

      if (t >= 1) this.transitionActive = false;
    }

    this.controls.update();
  }

  /** Compute the camera position/target for a preset. */
  private presetTransform(preset: CameraPreset): {
    position: THREE.Vector3;
    target: THREE.Vector3;
  } {
    const pos = new THREE.Vector3();
    const target = new THREE.Vector3();

    switch (preset) {
      case 'full':
        // Default 3/4 view of the whole engine.
        pos.set(0.6, 0.4, 0.6);
        target.set(0, 0, 0);
        break;
      case 'front':
        // Look at the front of the engine (-Z).
        pos.set(0, 0.1, -0.8);
        target.set(0, 0, -0.1);
        break;
      case 'side':
        // Look from the side (+X or -X).
        pos.set(0.8, 0.1, 0);
        target.set(0, 0, 0);
        break;
      case 'top':
        // Look down from above.
        pos.set(0, 0.9, 0.01);
        target.set(0, 0, 0);
        break;
      case 'crankshaft':
        // Close-up of the crankshaft/flywheel area.
        pos.set(0.25, 0.1, 0.35);
        target.set(0, 0, 0.1);
        break;
      case 'cylinder':
        // Tracking view near a specific cylinder (caller sets the target).
        pos.set(0.3, 0.2, 0.2);
        target.set(0, 0, 0);
        break;
    }

    return { position: pos, target };
  }

  /** Set a cylinder-tracking target (used when a cylinder is focused). */
  setCylinderTarget(cylId: number): void {
    const z = (cylId - 4.5) * 0.082;
    this.controls.target.set(0, 0, z);
  }

  /** Stop any in-progress transition. */
  cancelTransition(): void {
    this.transitionActive = false;
  }

  get isTransitioning(): boolean {
    return this.transitionActive;
  }
}