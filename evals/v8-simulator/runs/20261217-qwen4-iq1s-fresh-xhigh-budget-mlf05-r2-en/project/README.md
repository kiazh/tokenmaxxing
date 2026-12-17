# Three.js V8 엔진 인터랙티브 3D 시뮬레이터

90° V8 4-stroke gasoline engine을 Three.js + TypeScript + Vite로 구현한
WebGL 기반 GPU 가속 인터랙티브 3D 시뮬레이터입니다. 실제 크랭크 각도
단일 소스(Single Source of Truth)에서 slider-crank 운동학으로 모든 부품을
구동하며, 내부 구조를 자유롭게 Inspect하고 회전 속도를 조정할 수 있습니다.

## 요구 사항

- Node.js ≥ 20 (개발 시 Node v24 사용 확인)
- 모던 브라우저 (WebGL2 지원 — Chrome/Edge/Firefox/Safari)
- GPU 가속 권장 (목표: RTX 5090 에서 60+ FPS)

## 실행 방법

```bash
# 1) 의존성 설치
npm install

# 2) 개발 서버 (http://localhost:5173 — 브라우저에서 열람)
npm run dev

# 3) 프로덕션 빌드 (dist/ 생성, tsc -b && vite build)
npm run build

# 4) 빌드 결과 미리보기 (http://localhost:4173)
npm run preview

# 5) 자동 테스트 (kinematics 검증 — vitest)
npm test

# 6) e2e 브라우저 검증 (dev 서버 떠 있어야 함)
node scripts/verify-e2e.mjs        # 또는 npm run verify:e2e

# 7) 렌더링 programmatic 검증 (dev 서버 필요)
node scripts/render-check.mjs
```

> 참고: `npm run dev` 는 Vite 개발 서버를 띄우며, 브라우저에서
> `http://localhost:5173/` 을 열면 엔진 시뮬레이터가 즉시 실행됩니다
> (엔진은 기본 아이들 RPM 800 에서 이미 회전 중).

## 구현된 기능

### 코어 엔진 메카닉 (실제 운동학)

- **90° V8 크랭크 위상**: 크로스플레인(cross-plane) 크랭크 shaft — 4개의
  크랭크핀이 90° 간격 위상(135°/225°/45°/315°)으로 배치. 각 뱅크는
  실린드 1,3,5,7 (A 뱅크, -X) 과 2,4,6,8 (B 뱅크, +X).
- **slider-crank 운동학**: `s = dot(q,u) + sqrt(L² − dot(q,v)²)` — 단일
  크랭크 각도에서 모든 피스톤/로드 위치 계산. showpiece 애니메이션 아님.
- **8 피스톤 / 8 커넥팅 로드**: 실린드 중심축 위에 유지, rod center-to-center
  길이가 회전 내내 상수(검증).
- **엔진 블록 / 헤드**: V형 구조, metallic material + 조명.
- **캠 shaft**: 각 뱅크별 1개(총 2개), **크랭크의 1/2 속도**로 회전.
- **밸브 (흡기/배기)**: cam profile 기반 lift curve — cycle phase 에 따라
  흡기 밸브는 흡기 stroke 중, 배기 밸브는 배기 stroke 중 open/close.
- **4-stroke 사이클 + 피어싱 order**: `1 → 8 → 4 → 3 → 6 → 5 → 7 → 2`.
  각 실린드별 power TDC(点火) F_i = (firing order index) × 90°.
- **연소 이펙트**: power stroke 마다 combustion flash / glow.

### UI (한국어 HTML/CSS)

- **HUD (좌측)**: RPM, 크랭크 각도, 캠 각도, 현재 피어싱 실린드, FPS,
  8 실린드 diagram (stroke 별 색상).
- **Control panel (우측)**:
  - 엔진 시작/정지 버튼
  - RPM slider (0–8,000)
  - 배속(Slow Motion) 0.1x / 0.25x / 0.5x / 1x
  - 크랭크 각도 직접 제어 (0–720°) + step(1°) ◀▶ + 단계 모드
  - 회전 방향 / 피어싱 cylinder indicator
- **모델 표시 옵션**: show/hide toggles (블록/헤드/피스톤/로드/크랭크/캠/밸브/연소),
  엔진 블록 opacity slider.
- **고급 기능**: 분해(Exploded View) / 조립, 실린드 포커스(1–8), X-ray 모드,
  단면(Section View).

### 카메라

- OrbitControls (드래그 360° 회전, 휠 zoom, 우클릭 pan) + damping.
- 뷰 프리셋 + 부드러운 전환: 전체 / 전면 / 측면 / 상단 / 크랭크 close-up /
  실린드 추적(cylinder focus).

### 확장 기능 (spec §12)

| # | 기능 | 구현 |
|---|------|------|
| 1 | 크랭크 회전과 동기화 engine sound | **합성(synthesized)** — Web Audio API (실제 녹음 없음) |
| 2 | proper firing-order animation | HUD 피어싱 indicator + 연소 이펙트로 피어싱 순서 시각화 |
| 3 | educational mode (특정 실린드만 operation) | **실린드 포커스(cylinder focus 1–8)** — 해당 실린드 piston/rod/valve highlight |
| 4 | 단계별 분해/재조립 animation | Exploded View (explodeProgress 0→1 smooth 전환) |
| 5 | 엔진 operating state 녹음 | Recorder (MediaRecorder 지원 브라우저) |
| 6 | 고해상도 PNG 스크린샷 | Screenshot (renderer 기반 capture) |
| 7 | 360° 자동 회전 presentation mode | PresentationMode (Y축 orbit, 사용자 drag 시 일시 정지) |

## 프로젝트 구조

```
src/
  core/        EngineKinematics, FourStrokeCycle, EngineSimulation, Metrics
  components/  EngineBlock, Piston, ConnectingRod, Crankshaft, Camshaft, ValveAssembly
  effects/     CombustionEffect
  scene/       SceneManager, CameraController
  controls/    EngineControls
  ui/          EngineHUD
  audio/       EngineAudio
  presentation/PresentationMode
  recorder/    Recorder
  screenshot/  Screenshot
  main.ts      엔트리 포인트 (rAF 루프)
tests/         kinematics.test.ts (vitest — §5 검증 조건)
scripts/       verify-e2e.mjs, render-check.mjs (Playwright 검증)
```

## 검증 (요약)

- TypeScript 빌드 에러 없음 (`tsc -b && vite build` 통과).
- 자동 테스트 8개 통과 (§5 kinematics 검증 조건 + 피어싱 order + TDC/BDC 위상).
- e2e: 콘솔 에러 0, WebGL 사용 가능, 엔진 회전(애니메이션) 확인.
- 렌더링: 266 meshes / 47,418 triangles / engine 이 camera frustum 내 가시.
- 다각도 스크린샷 9장 (`screenshots/`) — Playwright chromium headless.

자세한 검증 결과 및 남은 한계는 REPORT.md 에 기술.