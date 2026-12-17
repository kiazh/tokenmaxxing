// FILE CameraController.ts

/**
 * scene/CameraController.ts
 *
 * SPEC §7: Camera — mouse drag 360° rotation, wheel zoom, right-click pan.
 * Engine full view / front / side / top / crankshaft zoom / specific cylinder tracking.
 * Camera transitions are smooth animations (SPEC §7).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getCylinderAxis } from '../core/EngineKinematics';

/** Camera view names (English) */
export type CameraViewName =
  | 'full'      // Engine full view
  | 'front'     // Front view
  | 'side'      // Side view
  | 'top'       // Top view
  | 'crank'     // Crankshaft zoom
  | 'cylinder'; // Specific cylinder tracking

export interface CameraTransition {
  targetPosition: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  durationMs: number;
}

/**
 * CameraController — camera transitions and cylinder tracking.
 * Linked with OrbitControls, smooth animation (SPEC §7).
 */
export class CameraController {
  private controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;

  /** Current transition state */
  private transition: CameraTransition | null = null;
  private transitionStart = 0;

  /** Cylinder tracking target (SPEC §7: specific cylinder tracking camera) */
  private trackedCylinder: number = -1;

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;
  }

  /**
   * View transition — smooth animation (SPEC §7).
   * @param viewName Camera view
   * @param cylinderId For specific cylinder tracking (viewName='cylinder')
   */
  setView(viewName: CameraViewName, cylinderId = -1): void {
    // Corrected V8 geometry: engine spans x [-150,150], y [-200,200], z [-80,320]
    // Crank axis is X, cylinders are tilted in the Y-Z plane.

    let targetPos: THREE.Vector3;
    let targetLookAt = new THREE.Vector3(0, 50, 110); // Engine center default

    switch (viewName) {
      case 'full':
        // Engine full view — default offset
        targetPos = new THREE.Vector3(520, 320, 560);
        targetLookAt = new THREE.Vector3(0, 50, 110);
        break;

      case 'front':
        // Front view — looking along X axis from positive side
        targetPos = new THREE.Vector3(650, 150, 220);
        targetLookAt = new THREE.Vector3(0, 40, 100);
        break;

      case 'side':
        // Side view — looking along Z axis from positive side
        targetPos = new THREE.Vector3(0, 180, 650);
        targetLookAt = new THREE.Vector3(0, 60, 130);
        break;

      case 'top':
        // Top view — looking down Y axis
        targetPos = new THREE.Vector3(0, 700, 120);
        targetLookAt = new THREE.Vector3(0, 0, 100);
        break;

      case 'crank':
        // Crankshaft zoom — close-up on crank axis area
        targetPos = new THREE.Vector3(240, 60, 180);
        targetLookAt = new THREE.Vector3(0, 0, 60); // Crank center
        break;

      case 'cylinder':
        // Specific cylinder tracking — based on cylinder axis (SPEC §7)
        if (cylinderId >= 1 && cylinderId <= 8) {
          const axis = getCylinderAxis(cylinderId);

          // Bank order: odd cylinders (1,3,5,7) and even cylinders (2,4,6,8)
          // x offsets for bank order: [-120, -40, 40, 120]
          const bankOffsets = [-120, -40, 40, 120];

          // Determine which bank and position within bank
          const isOdd = cylinderId % 2 === 1; // 1,3,5,7 are odd
          const bankIndex = Math.floor((cylinderId - 1) / 2); // 0-3 for each bank

          // Calculate target position: xOffset * X + axis * 140 + small offset
          const xOffset = isOdd ? bankOffsets[bankIndex] : bankOffsets[bankIndex];
          const cylinderCenter = new THREE.Vector3(
            xOffset,
            60,
            100
          );

          // Position camera along the cylinder axis direction
          targetPos = axis.clone().multiplyScalar(200)
            .add(cylinderCenter)
            .add(new THREE.Vector3(0, 80, 0)); // Small upward offset for better viewing angle

          // Look at the cylinder center
          targetLookAt = cylinderCenter.clone();
        } else {
          // Invalid cylinder — fallback to full view
          targetPos = new THREE.Vector3(520, 320, 560);
          targetLookAt = new THREE.Vector3(0, 50, 110);
        }
        break;

      default:
        targetPos = new THREE.Vector3(520, 320, 560);
        targetLookAt = new THREE.Vector3(0, 50, 110);
    }

    this.transition = {
      targetPosition: targetPos,
      targetLookAt,
      durationMs: 1500, // Smooth transition (SPEC §7)
    };
    this.transitionStart = performance.now();
    this.trackedCylinder = viewName === 'cylinder' ? cylinderId : -1;
  }

  /**
   * Per-frame update — transition interpolation.
   * @param nowMs Current time (ms)
   */
  update(nowMs: number): void {
    if (!this.transition) return;

    const elapsed = nowMs - this.transitionStart;
    const progress = Math.min(1, elapsed / this.transition.durationMs);

    // easeInOutCubic — smooth animation (SPEC §7)
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-progress + 2, 3) / 2;

    // Camera position interpolation
    const startPos = this.camera.position.clone();
    const endPos = this.transition.targetPosition;
    this.camera.position.lerpVectors(startPos, endPos, eased);

    // LookAt interpolation — OrbitControls target
    const startTarget = this.controls.target.clone();
    const endTarget = this.transition.targetLookAt;
    this.controls.target.lerpVectors(startTarget, endTarget, eased);

    if (progress >= 1) {
      this.transition = null;
    }
  }

  /** Cylinder tracking state */
  getTrackedCylinder(): number {
    return this.trackedCylinder;
  }

  /** Cancel transition (when user manually operates) */
  cancelTransition(): void {
    this.transition = null;
  }
}