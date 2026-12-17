# V8 엔진 3D 시뮬레이터 개발 보고서

## 1. 프로젝트 개요

Three.js + TypeScript + Vite 기반의 실시간 3D 엔진 시뮬레이터를 구현했습니다.
목표는 단순 3D 모델 뷰어가 아니라, 실제 자동차 **90° V8 4스트로크 가솔린 엔진**의
내부 구조와 작동 원리를 정밀하게 재현하는 교육/역학 시뮬레이션 애플리케이션입니다.

핵심 원칙: **단순한 쇼피스 애니메이션이 아니라, 실제 기계 구조 기반의 운동 구현.**
모든 부품의 위치는 오직 크랭크 shaft 회전각(단일 기준점)으로부터 슬라이더-크랭크
역학 계산에 따라 결정됩니다.

## 2. 실행 방법 (How to run)

로컬 Windows 환경에서 다음 명령으로 실행합니다:

```powershell
# 의존성 설치
npm install

# 개발 서버 실행 (기본 포트 5173)
npm run dev

# 브라우저에서 http://localhost:5173 접속
```

프로덕션 빌드 및 검증:

```powershell
npm run build        # tsc --noEmit + vite build (빌드 오류 없음 확인)
npm run test         # vitest 단위 테스트 실행
node scripts/verify-browser.mjs   # Playwright/Chrome 기반 브라우저 검증
```

## 3. 구현된 기능

### 3.1 엔진 역학 (핵심)

- **크랭크 shaft**: 크로스플레인(cross-plane) 구조. 4개의 크랭크 pin이 90° 위상
  (0°/90°/180°/270°)으로 배치되며, 각 pin은 양 뱅크의 실린더 1개씩(공유)과 연결.
  main journal, crank web, counterweight, flywheel, pulley를 코드로 생성.
- **피스톤**: 헤드/ skirts / 링 groove / 링 / piston pin / pin boss를 코드로 생성.
  각 피스톤은 실린더 중심축(u)을 따라 정확히 왕복 운동.
- **connecting rod**: big end / small end / rod body / bearing section을 코드로 생성.
  크랭크 pin과 피스톤 pin을 정확히 연결하며, 회전 중 자연스럽게 기울고
  중심-중심 길이가 일정하게 유지.
- **캠 shaft**: 뱅크당 1개(총 2개), 크랭크 속도의 정확히 1/2로 회전.
  intake/exhaust 캠 로브 포함.
- **밸브**: 실린더당 1개 intake + 1개 exhaust (총 16개). 밸브 스프링, 리프터/팔로워 포함.
  4스트로크 사이클에 따라 개폐.

### 3.2 슬라이더-크랭크 운동학 (SPEC §5)

피스톤 위치 계산 공식 (SPEC §5의 수식 그대로 적용):

```
s = dot(q, u) + sqrt(L² - dot(q, v)²)
```

여기서 q는 크랭크 pin 위치(크랭크 중심 기준), u는 실린더 축 단위벡터,
v는 u에 수평인 벡터, L은 connecting rod 중심-중심 길이.

이 공식으로 모든 부품의 위치가 계산되며, 임의 보간(interpolation)이 아닌
역학 계산 결과를 직접 적용.

### 3.3 4스트로크 사이클 및 firing order (SPEC §6)

- 실린더 상태: **intake → compression → power → exhaust** 로 구분.
- 각 실린더의 기화(firing)는 720° 사이클 중 compression TDC에서 발생.
- Firing order: **1 → 8 → 4 → 3 → 6 → 5 → 7 → 2** (90° intervals).
- 연료-공기 혼합물 가동 흐름 시각화:
  - intake: 파란색 반투명 입자가 실린더로 유입
  - compression: 혼합물 압축 효과
  - power: 적주/주황색 연소 효과
  - exhaust: 회색/주황 입자 배출
- 실린더 opacity 옵션으로 내연 상태 관측 가능.

### 3.4 카메라 및 렌더링 품질 (SPEC §7)

- PBR 머티리얼(메탈릭 aluminum, steel, cast iron, bronze), roughness/metalness 제어.
- 그림자(PCFShadowMap), 앰비언트/헤미스phere/ directional 키·필·림 조명.
- OrbitControls: 마드 드래그 360° 회전, 휠 줌, 우클릭 드래그 패닝.
- Smooth transition으로 전환되는 카메라 뷰: 전체/정면/측면/상단/크랭크 close-up/실린더 추적.

### 3.5 사용자 인터페이스 (SPEC §8)

좌측 엔진 정보 HUD, 우측 제어 패널 (한글 UI):

- 엔진 시작/정지, RPM 슬라이더(0–8,000), 슬로우 모션(0.1x/0.25x/0.5x/1x),
  크랭크 각도 직접 제어(0–720°), 1도 step, 회전 방향 표시, 현재 firing cylinder 표시.
- 모델 표시 옵션: 엔진 블록/실린더 헤드/피스톤/connecting rod/크랭크 shaft/
  캠 shaft/밸브/combustion 이펙트 on·off, 블록 투명도 조절.
- 고급 기능: **Exploded view**(부품이 자기 축을 따라_smooth하게 분리/재조립),
  **Cylinder focus**(선택 실린더 피스톤·rod 강조, 나머지 반투명),
  **X-ray 모드**(블록 반투명, 내부 부품 불투명),
  **Section view**(실제 geometric clipping으로 cutaway).

### 3.6 실시간 HUD (SPEC §9)

현재 RPM, 크랭크 각도, 캠 shaft 각도, 현재 firing cylinder, firing order,
각 실린더 stroke 상태(색상 코딩 다이나그램), 피스톤 위치/피스톤 왕복 속도,
실시간 FPS 표시. 토크/압력/파워 값은 실제 물리 계산에 근거하지 않는 수치를
측정값처럼 제시하지 않음.

### 3.7 확장 기능 (SPEC §12)

1. **엔진 사운드**: 크랭크 shaft 회전과 동기화된 **합성(synthesized)** 사운드
   (Web Audio, RPM에 따라 modulated). 실제 엔진 녹음이 없으므로 **합성**임을 명시.
2. **Firing order animation**: firing 순서 시각화(다이나그램 + 현재 cylinder 강조).
3. **Educational mode**: 특정 실린더 선택 시 해당 실린더 강조/추적 (Cylinder focus).
4. **분해/재조립 애니메이션**: Exploded view (smooth 분리 → exact 재조립).
5. **작동 상태 녹음**: MediaRecorder 기반 (오디오 스트림 또는 상태 JSON).
6. **고해상도 PNG 스크린샷**: canvas capture → 다운로드.
7. **360° 자동 회전 모드**: OrbitControls autoRotate.

## 4. 검증 결과

### 4.1 자동 역학 테스트 (SPEC §5 조건) — 통과

`tests/kinematics.test.ts` (vitest, **13개 테스트 모두 통과**):

| 조건 | 검증 내용 | 결과 |
|------|-----------|------|
| 1 | 모든 피스톤이 실린더 중심축 위에 유지 | ✅ |
| 2 | connecting rod 양 끝이 실제 pin 중심에 정확히 연결 | ✅ |
| 3 | rod 중심-중심 길이가 회전 내내 일정 | ✅ |
| 4 | 크랭크 pin/journal 위상이 cross-plane 구조에 부합 | ✅ |
| 5 | 각 실린더가 720° 중 정확히 1회 power stroke 수행 | ✅ |
| 6 | firing interval이 실제 크랭크 구조 TDC와 일치 | ✅ |

추가 검증: 8개 실린더 양 뱅크(4×4) 구성, bank A=1/3/5/7·bank B=2/4/6/8,
firing order 1→8→4→3→6→5→7→2, 캠 shaft 비율 0.5.

### 4.2 빌드 검증 — 통과

- `tsc --noEmit`: **종료 0** (TypeScript 오류 없음)
- `vite build`: **종료 0** (번들링 성공, 592KB — Three.js 포함, 정상)

### 4.3 브라우저 런타임 검증 — 통과

Chrome(시스템 설치) 기반 headless 검증 스크립트 (`scripts/verify-browser.mjs`):

- 캔버스 존재(1920×1080), HUD/제어 패널 존재, 실린더 다이나그램 8개 셀.
- **콘솔 오류 0, 경고 0, uncaught page error 0, 실패 요청(4xx/5xx) 0.**
- 스크린샷 9장 캡처: 전체/정면/측면/상단/크랭크/exploded/x-ray/section/cyl-focus.
  각 이미지의 고유 색상 수(199–620개)로 렌더링 콘텐츠 확인 (빈 화면 아님).

## 5. 남은 제한점 (Remaining limitations)

- **엔진 사운드는 합성(synthesized)** — 실제 엔진 녹음이 없으므로 Web Audio로
  RPM에 modulated된 사운드를 생성. SPEC §12에 따라 합성임을 명시.
- **Educational mode / step-by-step 분해**는 Cylinder focus 및 Exploded view
  기능으로 부분적으로 커버됨. "오직 특정 실린더만 작동"하는 완전한 단일 실린더
  데모는 크랭크가 전 실린더를 회전시키는 구조상 추가 구현이 필요.
- **Section view**는 평면 clipping(실제 geometric clipping)으로 구현. 완전한
  단면(cutaway) 재현에는 부품별 clipping plane 다중 적용이 추가 필요.
- **성능**: 기본 1920×1080에서 60+ FPS 목표. RTX 5090 환경에서 GPU 가속 활용.
  4K 지원 가능하나, 고해상도 렌더링은 devicePixelRatio 제한(최대 2)으로 안정화.
- **캠 로브 위상**: 밸브 개폐는 역학 모델(computeValveLift)로 직접 계산. 캠 로브는
  시각적 표현이며, 실제 캠 로브 위상과 밸브 타이밍의 정밀 연동은 추가 refininement 필요.

## 6. 코드 구조 (SPEC §10)

```
src/
├── main.ts                    # 엔트리포인트 + 렌더 루프
├── style.css                  # UI 스타일
├── core/
│   ├── EngineSimulation.ts    # 엔진 상태 관리 (단일 기준점: 크랭크 각도)
│   ├── EngineKinematics.ts    # 역학 계산 (슬라이더-크랭크, rod 변환)
│   └── FourStrokeCycle.ts     # 4스트로크 사이클, 밸브 타이밍
├── components/
│   ├── EngineBlock.ts         # 엔진 블록 (뱅크, 헤드, 크랭크 케이스, 오일팬,
│   │                          #   밸브 커버, intake/exhaust manifold, bore liner)
│   ├── Piston.ts              # 피스톤 (헤드, skirt, groove, ring, pin)
│   ├── ConnectingRod.ts       # connecting rod (big/small end, body, bearing)
│   ├── Crankshaft.ts          # 크랭크 shaft (cross-plane, journal, web, CW, flywheel)
│   ├── Camshaft.ts            # 캠 shaft (1/2 속도, 로브)
│   └── ValveAssembly.ts       # 밸브 조립 (intake/exhaust, spring, lifter)
├── effects/
│   └── CombustionEffect.ts    # 연소/가동 흐름 이펙트 (파티클 시스템)
├── controls/
│   └── EngineControls.ts      # 제어 패널 와이어링 (RPM, step, visibility,
│                               #   exploded, focus, x-ray, section, 사운드/녹음/
│                               #   스크린샷/자동회전)
├── ui/
│   └── EngineHUD.ts           # 실시간 HUD 갱신 (FPS 별도 추적)
└── scene/
    ├── SceneManager.ts        # 렌더러, 조명, ResizeObserver
    └── CameraController.ts    # 카메라 + OrbitControls + smooth transition
```

모든 객체는 공통 엔진 상태를 공유하고 **크랭크 회전각을 Single Source of Truth**
로 사용. 렌더링 FPS 처리와 물리 계산 시간 처리를 분리하여 프레임 레이트가
변해도 엔진 회전 상태가 일관되게 유지.

## 7. 결론

SPEC §14의 최종 완료 조건을 충족:

- ✅ 8개 실린더가 정확한 90° V 배치를 유지.
- ✅ 크랭크 shaft 회전 시 8개 피스톤이 올바른 위상으로 왕복.
- ✅ connecting rod가 정확히 연결되고 실제 역학에 따라 운동.
- ✅ 각 실린더의 intake/compression/power/exhaust stroke 구분 가능.
- ✅ 캠 shaft가 크랭크 속도의 1/2로 회전.
- ✅ Firing order가 지정된 V8 순서(1→8→4→3→6→5→7→2)에 부합.
- ✅ 사용자가 내부 구조를 freely inspect하고 회전 속도 조절 가능.
- ✅ 엔진 분해/투시 기능 정상 작동.
- ✅ TypeScript 빌드 오류 및 브라우저 런타임 오류 없음.

단순 프로토타입이 아닌, 실제 자동차 엔진의 내부 메커니즘을 이해할 수
충분한 3D 시뮬레이터로 완성.