# Three.js V8 엔진 시뮬레이터 — 구현 보고서 (한국어)

## 1. 개요

90° V8 4스토크 가솔린 엔진을 Three.js + TypeScript로 구현한 실시간 3D 시뮬레이터입니다.
크랭크 축 회전, 피스톤 왕복运动(슬라이더-크랭크), 커맨드 로브, 밸브 타이밍, 발화 순서까지
실제 운동학(kinematics)을 재현하며, 한국어 UI로 엔진 정보를 좌측 / 컨트롤을 우측에 배치했습니다.

## 2. 실행 방법

```bash
# 의존성 설치 (이미 설치되어 있음)
npm install

# 개발 서버 실행 (기본 포트 5173)
npm run dev

# 브라우저에서 http://localhost:5173/ 접속
# -> "엔진 시작" 버튼 클릭 시 크랭크 회전 시작

# 자동 테스트 실행
npm test

# 프로덕션 빌드 (타입 체크 + 번들링)
npm run build
```

## 3. 구현된 기능

### 3.1 엔진 운동학 (핵심)

| 항목 | 구현 |
|------|------|
| 크랭크 축 | Z축 기준, 크로스플레인(크레인 플레인) 구조 — 4개 크랭크핀 |
| 피스톤 | 슬라이더-크랭크 공식 `s = dot(q,u) + sqrt(L² − dot(q,v)²)` |
| 커맨드 로브 | 피스톤 핀 ↔ 크랭크핀 중심-중심 길이 L (상수, 전 각도에서 유지) |
| 밸브 타이밍 | 캠 shaft = 크랭크의 1/2 속도, 밸브 리프트는 cam 프로파일(코사인) 기반 |
| 발화 순서 | 1→8→4→3→6→5→7→2 (90° 간격, 720° 사이클) |

**크랭크핀 위상**: 각 실린더의 컴프레션 TDC가 발화 각도와 일치하도록 동적 계산
(`ψ = α_u − C_fire`). 이를 통해 발화 시 피스톤이 정확히 TDC에 도달합니다.

**Z 오프셋 제거**: 크랭크핀 Z 위치를 실린더 Z와 일치시켜 axial 간섭/로브 길이 편차를 제거
(모든 실린더에서 로브 3D 길이 = L, 상수).

### 3.2 시각화 / 뷰

- **Exploded View (분해 뷰)**: 부품별 자기 축 방향으로 smooth animation 분리/조립
- **Cylinder Focus (실린더 포커스)**: 해당 실린더 하이라이트, 나머지 반투명
- **X-ray 모드**: 블록 반투명(0.25), 내부 불투명
- **Section View (단면 뷰)**: clipping plane (X=0 평면) 적용
- **카메라 뷰**: 전체 / 정면 / 측면 / 상단 / 크랭크 shaft 클로즈업 (smooth transition)

### 3.3 컨트롤

- 엔진 시작/정지, RPM slider (0–8,000), 배속(Slow Motion) 0.1/0.25/0.5/1x
- 크랭크 각도 직접 slider (0–720°), 1° Step / 프레임 Step
- 회전 방향 반전 (CW/CCW)
- 모델 표시 옵션: 블록/헤드/피스톤/로브/크랭크/캠/밸브/연소 효과 ON·OFF

### 3.4 확장 기능 (SPEC §12)

| 기능 | 상태 |
|------|------|
| 엔진 사운드 (합성) | ✅ 구현 — Web Audio API, 크랭크 회전/RPM 동기화 |
| 엔진 작동 상태 녹음 | ✅ 구현 — MediaRecorder (캔버스 스트림, webm/vp9) |
| 고해상도 PNG 스크린샷 | ✅ 구현 — `canvas.toDataURL` + 다운로드 |
| 360° 자동 회전 | ✅ 구현 — OrbitControls.autoRotate (~24초/회전) |

**사운드**: 실제 엔진 녹음이 아닌 **합성(synthesized)** 사운드입니다.
V8 4스토크 발화 주파수 = `(RPM/60) × 4` (저음 rumble + 노이즈 texture, lowpass 필터 shaping).

## 4. 검증 결과

### 4.1 자동 테스트 (운동학 6개 조건)

```
Test Files  1 passed (1)
     Tests  18 passed (18)
```

검증된 조건:
1. ✅ 모든 피스톤이 실린더 중심축 위에 유지 (전 720° 각도)
2. ✅ 커맨드 로브 양끝이 핀 중심에 정확히 연결
3. ✅ 커맨드 로브 중심-중심 길이 상수 (L)
4. ✅ 크로스플레인 위상 / 핀별 4개 / 실린더 Z와 일치
5. ✅ 각 실린더 720° 동안 1회 파워 stroke (래퍼 처리)
6. ✅ 발화 interval이 실제 TDC와 일치

### 4.2 빌드 / 타입 체크

```
npx tsc --noEmit        -> EXIT=0 (오류 없음)
npm run build           -> EXIT=0 (26 modules, 610 KB 번들)
```

### 4.3 브라우저 런타임 검증 (Playwright chromium)

- ✅ **런타임 오류 없음** (page errors: 0, console errors: 0)
- ✅ Canvas + HUD 정상 렌더링
- ✅ 모든 카메라 각도에서 bright rendering (정면/측면/상단/크랭크)
- ✅ 확장 기능 버튼 4개 모두 동작 (자동 회전/사운드/스크린샷/녹음)
- ✅ 녹음 시작/정지 (MediaRecorder, headless에서도 지원)

### 4.4 렌더링 품질 개선

초기에는 메탈릭 머티리얼(metalness 0.8~0.95)에 환경 맵이 없어 화면이 어두웠음
(밝기 ~3/255, 픽셀 97% 블랙). **RoomEnvironment + PMREMGenerator**로 환경 맵을 추가
하여 IBL reflections를 적용 → 밝기 ~60/255로 개선, 모든 각도에서 엔진 가시성 확보.

## 5. 남은 제한점

- **사운드는 합성(synthesized)** — 실제 엔진 녹음 아님. 브라우저 interaction(클릭) 후 AudioContext 시작 필요.
- **녹음**: `video/webm;codecs=vp9` 지원 브라우저에서만 완전 동작. 미지원 시 graceful fallback.
- **Exploded View**: 부품별 Y 오프셋 분해/조립 (smooth animation). "단계별(step by step)" 순차 분해는 현재 토글 방식.
- **Educational mode**: 실린더 포커스(하이라이트)로 대체 — "해당 실린더만 작동"은 시각적 포커스 수준.

## 6. 프로젝트 구조

```
src/
├── core/
│   ├── EngineConstants.ts    # 기하학 상수 + 크랭크핀 위상 동적 계산
│   ├── EngineKinematics.ts   # 슬라이더-크랭크 / TDC·BDC / 로브 길이
│   ├── FourStrokeCycle.ts    # 스톤/밸브 타이밍/발화 실린더
│   ├── EngineSimulation.ts   # 상태 머신 + snapshot (Single Source of Truth)
│   └── EngineKinematics.test.ts
├── components/               # Piston, ConnectingRod, Crankshaft, Camshaft, ValveAssembly, EngineBlock
├── effects/                  # CombustionEffect
├── scene/                    # SceneManager, CameraController (OrbitControls)
├── controls/                 # EngineControls
├── extensions/               # ExtensionManager (사운드/녹음/스크린샷/자동회전)
├── ui/                       # EngineHUD (한국어 UI, 좌측 정보 + 우측 컨트롤)
└── main.ts                   # 앱 부팅 + 애니메이션 루프 (물리/렌더링 분리)
```

## 7. 결론

90° V8 엔진 시뮬레이터가 SPEC.md 요구사항을 충족하도록 구현·검증 완료되었습니다.
실제 운동학(크랭크 회전, 피스톤 왕복, 로브, 밸브 타이밍, 발화 순서)을 재현하며,
분해 뷰 / 실린더 포커스 / X-ray / 단면 뷰 / 카메라 프리셋 / 확장 기능(사운드·녹음·스크린샷·자동회전)까지
모두 동작합니다. TypeScript 빌드 오류·browser 런타임 오류가 없으며, 자동 테스트 18개 모두 통과했습니다.