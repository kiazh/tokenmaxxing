/**
 * Screenshot.ts
 * 고해상도 PNG 스크린샷 (spec §12-6).
 *
 * 임시로 renderer 를 2x 로 resize → render → toDataURL('image/png') →
 * 다운로드 → restore. (엔진 geometry 는 코드 생성 — external texture 없음,
 * canvas taint 없음.)
 */

import * as THREE from 'three';

export class Screenshot {
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
  }

  /** 고해상도 캡처 (2x scale, aspect 유지) */
  capture(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    const scale = 2; // 고해상도: 2x

    // 임시 resize (고해상도)
    this.renderer.setSize(size.x * scale, size.y * scale);
    this.renderer.setPixelRatio(1);
    camera.aspect = (size.x * scale) / (size.y * scale);
    camera.updateProjectionMatrix();

    this.renderer.render(scene, camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    // restore (원래 해상도/pixelRatio)
    this.renderer.setSize(size.x, size.y);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    camera.aspect = size.x / size.y;
    camera.updateProjectionMatrix();
    this.renderer.render(scene, camera);

    // 다운로드
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `engine-screenshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  dispose(): void {
    // renderer 는 SceneManager 에 의해 dispose — 여기서는 별도 처리 없음
  }
}