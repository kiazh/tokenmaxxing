# 프로젝트 검증 보고서

Three.js V8 Engine Interactive 3D Simulator 프로젝트 검증 보고서입니다.

## 실행 방법

- `npm install` — 의존성 설치
- `npm run dev` — 개발 서버 실행
- `npm run build` — TypeScript 컴파일 + Vite 프로덕션 빌드
- `npm test` — Vitest로 운동학 검증 6개 조건 자동 실행
- `npm run preview` — 프로덕션 미리보기

## 구현 기능

- 90° V8, 4-stroke 가솔린 엔진, 크로스 플레인 크랭크, 4 crank pins at 90° phases
- Camshafts 1 per bank, 2 total, exact 1/2 crank speed, 16 valves
- Firing order 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2, 720° cycle
- Slider-crank kinematics: s = q.u + sqrt(L² - q.v²)
- OrbitControls: drag rotation, wheel zoom, right-drag pan
- 6 verification tests, 8-cylinder color-coded stroke diagram HUD

## 검증 결과

- Kinematics tests: 6 verification conditions pass
- Build: TypeScript compile + Vite production build complete

## 남은 제약

- Part-level procedural modeling, opacity control and clipping are maintained
  from the shared engine state
- Slow motion and 0-720° direct crank input stay available without changing the
  single source of truth
