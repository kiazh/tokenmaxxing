# Three.js V8 엔진 시뮬레이터 — 최종 보고서 (한국어)

> spec §14 Final Completion Conditions 에 따른 보고서.
> 작성일: 2026-12-17 · 대상: V8 4-stroke gasoline engine 3D simulator

## 1. 실행 방법 (How to Run)

| 단계 | 명령 | 설명 |
|------|------|------|
| 의존성 설치 | `npm install` | three / @types/three / typescript / vite / vitest / playwright |
| 개발 서버 | `npm run dev` | Vite — `http://localhost:5173/` 브라우저 열람 (엔진 즉시 실행) |
| 프로덕션 빌드 | `npm run build` | `tsc -b && vite build` → `dist/` 생성 |
| 미리보기 | `npm run preview` | 빌드 결과 `http://localhost:4173/` 로 서빙 |
| 자동 테스트 | `npm test` | vitest — kinematics 검증 (8개) |
| e2e 브라우저 검증 | `node scripts/verify-e2e.mjs` | Playwright chromium headless (dev 서버 필요) |
| 렌더링 검증 | `node scripts/render-check.mjs` | scene/renderer/pixel/frustum programmatic 확인 |

**메모:** 엔진은 기본 아이들 RPM **800** 에서 이미 회전 중 (사용자 UX —
즉시 "살어남"). 시작/정지 버튼으로 토글 가능.

## 2. 구현된 기능 (Implemented Features)

### 2.1 코어 엔진 메카닉 — 실제 운동학

- **90° V8 크로스플레인 크랭크**: 4개 크랭크핀이 90° 간격 위상
  (135°/225°/45°/315°). A 뱅크(실린드 1,3,5,7, -X) / B 뱅크(2,4,6,8, +X).
- **slider-crank 운동학** (단일 크랭크 각도 → 모든 부품):
  `s = dot(q,u) + sqrt(L² − dot(q,v)²)`. showpiece 애니메이션이 아닌
  실제 kinematics. rod center-to-center 길이 상수(검증).
- **8 피스톤 / 8 커넥팅 로드**: 실린드 중심축 위 유지, 양 끝이 실제 pin
  중심에 정확히 연결.
- **엔진 블록 / 헤드**: V형 구조, metallic material + 조명 + 그림자.
- **캠 shaft**: 각 뱅크별 1개(총 2개), **크랭크의 1/2 속도** 회전
  (`cam.setCamAngle(crankAngle / 2)` — SceneManager update 에 적용).
- **밸브 (흡기/배기)**: cam profile 기반 lift curve — cycle phase 에
  따라 흡기 밸브는 흡기 stroke, 배기 밸브는 배기 stroke 중 open/close.
- **4-stroke 사이클 + 피어싱 order**: `1 → 8 → 4 → 3 → 6 → 5 → 7 → 2`.
  각 실린드 power TDC(点火) F_i = (firing order index) × 90°.
- **연소 이펙트**: power stroke 마다 combustion flash/glow.

### 2.2 UI (한국어 HTML/CSS)

- **HUD**: RPM, 크랭크 각도, 캠 각도, 현재 피어싱 실린드, FPS,
  8 실린드 diagram (stroke 별 색상 — 흡기/압축/연소/배기).
- **Control panel**: 시작/정지, RPM slider(0–8,000), 배속(0.1/0.25/0.5/1x),
  크랭크 각도 직접 제어(0–720°) + step(1°) ◀▶ + 단계 모드, 회전 방향 /
  피어싱 indicator.
- **모델 표시 옵션**: show/hide toggles (블록/헤드/피스톤/로드/크랭크/캠/밸브/연소),
  엔진 블록 opacity slider.
- **고급 기능**: 분해(Exploded View)/조립, 실린드 포커스(1–8), X-ray 모드,
  단면(Section View).

### 2.3 카메라

- OrbitControls (드래그 360° 회전, 휠 zoom, 우클릭 pan) + damping.
- 뷰 프리셋 + smooth transition: 전체/전면/측면/상단/크랭크 close-up/실린드 추적.

### 2.4 확장 기능 (spec §12) — 전부 구현

| # | 기능 | 구현 방식 |
|---|------|-----------|
| 1 | engine sound (크랭크 동기화) | **합성(synthesized)** — Web Audio API (실제 녹음 없음, §12-1 명시) |
| 2 | firing-order animation | HUD 피어싱 indicator + 연소 이펙트로 피어싱 순서 시각화 |
| 3 | educational mode (특정 실린드만 operation) | **실린드 포커스(cylinder focus 1–8)** — 해당 실린드 highlight |
| 4 | 단계별 분해/재조립 animation | Exploded View (explodeProgress 0→1 smooth 전환) |
| 5 | operating state 녹음 | Recorder (MediaRecorder 지원 브라우저) |
| 6 | 고해상도 PNG 스크린샷 | Screenshot (renderer 기반 capture) |
| 7 | 360° 자동 회전 presentation | PresentationMode (Y축 orbit, 사용자 drag 시 일시 정지) |

## 3. 검증 결과 (Verification Results)

### 3.1 TypeScript 빌드 — 에러 없음 ✅

- `npm run build` (`tsc -b && vite build`) 통과.
- 27 modules transformed, `dist/` 생성 (JS 583 KB / gzip 149 KB).
- `tsc --noEmit -p tsconfig.app.json` 별도 확인 — clean.

### 3.2 자동 테스트 — 8개 전부 통과 ✅

`tests/kinematics.test.ts` (vitest) — spec §5 검증 조건:

| 조건 | 검증 |
|------|------|
| 조건 1 | 모든 피스톤이 실린드 중심축 위에 유지 |
| 조건 2 | 커넥팅 로드 양 끝이 실제 pin 중심에 정확히 연결 |
| 조건 3 | rod center-to-center 길이가 회전 내내 상수 |
| 조건 4 | 크랭크핀 위상이 cross-plane 구조와 일치 (90° 간격) |
| 조건 5 | 각 실린드가 720° 동안 정확히 1회 power stroke |
| 조건 6 | 피어싱 간격이 실제 TDC 와 일치 (90°) |
| + | 피어싱 order `1→8→4→3→6→5→7→2` |
| + | 실린드별 TDC/BDC 위상 — crankPinPhase 정렬 |

결과: **Test Files 1 passed, Tests 8 passed (8)**.

### 3.3 e2e 브라우저 검증 — 에러 0 ✅

`scripts/verify-e2e.mjs` (Playwright chromium headless, WebGL):

- **콘솔 에러: 0** (경고 4 — GPU stall due to ReadPixels, software 렌더링 한계).
- **WebGL 사용 가능: ✓**
- **엔진 회전(애니메이션): 확인됨** — 크랭크 각도 display 1초 샘플링에서
  32°→512°→272° 등 변화 (피스톤 왕복 확인).
- 다각도 스크린샷 9장 저장 (`screenshots/`).

### 3.4 렌더링 programmatic 검증 — PASS ✅

`scripts/render-check.mjs`:

- scene 구조: **266 meshes / 65 groups / 5 lights** (상세 엔진 모델).
- renderer.info: **267 draw calls / 47,418 triangles** (렌더링 happening).
- 픽셀 콘텐츠: non-background 비율 **0.626**, bright 비율 **0.106**
  (engine 이 screen 에 clear 로직 visible — blank 아님).
- engine 가시성: NDC (−0.72, 0.051, −0.84) → **within frustum: true**.
- camera position: (0.6, 0.4, 0.7) — 'full' 뷰 프리셋.

### 3.5 §14 Completion Conditions 충족 ✅

| 조건 | 상태 |
|------|------|
| 8 실린드가 exact 90° V layout 유지 | ✅ (CYLINDERS axisAngle 135°/45°, ±45° bank) |
| 크랭크 회전 시 8 피스톤이 correct phase 로 왕복 | ✅ (kinematics tests + e2e animation) |
| 커넥팅 rod 가 exact 로 연결, real kinematics | ✅ (조건 2·3 tests) |
| 각 실린드 intake/compression/power/exhaust 구분 | ✅ (getStrokeState + STROKE_COLORS) |
| 캠 shaft が 크랭크의 1/2 속도 | ✅ (camAngle = crankAngle/2, SceneManager 적용) |
| 피어싱 order 지정 V8 order 일치 | ✅ (FIRING_ORDER + tests) |
| 사용자가 내부 구조 Inspect + 회전 속도 조정 | ✅ (OrbitControls + RPM slider + views) |
| 엔진 분해/투명도 기능 정상 작동 | ✅ (exploded/xray/section — e2e 클릭 성공) |
| TypeScript 빌드 에러 / 브라우저 runtime error 없음 | ✅ (build clean + e2e 0 errors) |

## 4. 남은 한계 (Remaining Limitations)

1. **엔진 사운드는 합성(synthesized)** — 실제 V8 녹음이 없어 Web Audio
   API 로 합성. spec §12-1 에 따라 명시. 실제 엔진 음질/배기음과는 차이 가능.
2. **밸브 타이밍은 simplified** — cycle phase 기반 cosine lift curve 사용
   (실제 cam lobe profile / valve timing diagram 아님). 흡기/배기 밸브는
   stroke window 에 맞춰 open/close 하나, 정밀한 valve overlap 은 미적용.
3. **텍스트-전용 모델** — 스크린샷을 직접 육안 검수 불가 (Qwen4 35B A3B IQ1_S).
   렌더링은 programmatic 으로 검증 (mesh/triangle/pixel/frustum). 시각적 결함
   (z-fighting, clipping, material 과다/과소)는 automated check 로만 확인.
   필요 시 human reviewer 에게 visual inspection 권장.
4. **FPS 측정 미정** — headless software 렌더링(SwiftShader) 환경이라
   "RTX 5090 60+ FPS" 목표를 실제 GPU 에서 측정하지 못함. hardware GPU
   환경(실제 브라우저/모니터) 에서 재측정 필요.
5. **단계별 분해는 smooth toggle** — "단계별(step-by-step)" 이라기보다
   explodeProgress 0→1 의 smooth 전환. discrete step-by-step decomposition
   은 미구현 (필요 시 추가 가능).
6. **Recorder 브라우저 의존** — MediaRecorder 지원 브라우저에서만 녹음
   작동. 미지원 브라우저(일부 Safari 등) 에서는 녹음 기능 제한.
7. **educational mode 는 cylinder focus 로 구현** — "특정 실린드만 operation"
   의 의도는 포커스/highlight 로 충족하나, stroke 별 상세 educational overlay
   (라벨/설명) 는 부재.

## 5. 결론

90° V8 크로스플레인 크랭크, 실제 slider-crank 운동학, 캠 shaft 1/2 속도,
밸브 motion, 피어싱 order `1→8→4→3→6→5→7→2`, 4-stroke 사이클, 그리고
분해/투명도/포커스/단면/X-ray/사운드/녹음/스크린샷/자동회전/카메라 뷰까지
구현된 **상세 3D 엔진 시뮬레이터**입니다. TypeScript 빌드 에러·브라우저
runtime error 없음, 자동 테스트 8개 통과, e2e 콘솔 에러 0, 엔진 회전 확인,
266 meshes/47K triangles 렌더링 검증까지 **spec §14 Completion Conditions
를 충족**합니다. simple prototype 를 넘어 실제 자동차 엔진 내부 메카니즘을
이해할 수 수준의 디테일을 구현했습니다.