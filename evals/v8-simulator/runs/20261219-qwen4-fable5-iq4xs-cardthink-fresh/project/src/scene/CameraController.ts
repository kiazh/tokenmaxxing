// Smooth camera transitions between named engine views plus the orbit, zoom
// and pan interaction provided by OrbitControls.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type ViewName =
  | "full"
  | "front"
  | "side"
  | "top"
  | "crank-closeup"
  | "cylinder-focus";

export interface ViewPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const VIEW_POSES: Record<ViewName, ViewPose> = {
  full: { position: new THREE.Vector3(6, 5, 7), target: new THREE.Vector3(0, 0.8, 0) },
  front: { position: new THREE.Vector3(0, 3, 9), target: new THREE.Vector3(0, 0.5, 0) },
  side: { position: new THREE.Vector3(9, 3, 0), target: new THREE.Vector3(0, 0.5, 0) },
  top: { position: new THREE.Vector3(0.1, 10, 0), target: new THREE.Vector3(0, 0, 0) },
  "crank-closeup": { position: new THREE.Vector3(2.2, 1.6, 3), target: new THREE.Vector3(0, 0, 0) },
  "cylinder-focus": { position: new THREE.Vector3(3, 3, 4), target: new THREE.Vector3(0, 0.5, 0) },
};

export class CameraController {
  readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private transition: { from: ViewPose; to: ViewPose; t: number; duration: number } | null = null;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxDistance = 30;
    this.controls.minDistance = 1.5;
  }

  flyTo(name: ViewName): void {
    this.transitionTo(VIEW_POSES[name]);
  }

  /** Camera that tracks one cylinder while it runs. */
  focusCylinder(target: THREE.Vector3): void {
    const pose: ViewPose = {
      position: target.clone().add(new THREE.Vector3(2.5, 2, 3)),
      target: target.clone(),
    };
    this.transitionTo(pose);
  }

  private transitionTo(pose: ViewPose): void {
    this.transition = {
      from: { position: this.camera.position.clone(), target: this.controls.target.clone() },
      to: pose,
      t: 0,
      duration: 1.2,
    };
  }

  update(dt: number): void {
    if (this.transition) {
      this.transition.t += dt;
      const p = Math.min(1, this.transition.t / this.transition.duration);
      const ease = p * p * (3 - 2 * p);
      this.camera.position.lerpVectors(
        this.transition.from.position,
        this.transition.to.position,
        ease,
      );
      this.controls.target.lerpVectors(
        this.transition.from.target,
        this.transition.to.target,
        ease,
      );
      if (p >= 1) this.transition = null;
    }
    this.controls.update();
  }
}
