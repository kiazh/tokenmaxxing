# Strict V3 — Reference-Tier Grader Rubric

`strict-grade-v3.mjs` is the third-tier companion grader for the V8 simulator
eval. `grade.mjs` / `rubric.md` / `SPEC.md` remain the **frozen contract** and
are untouched; `strict-grade.mjs` (v2) remains the functional-diagnostics
grader. v3 answers the operator's question after reviewing Run outputs and the
reference-tier result: **"does it look and feel like a professionally produced
interactive V8 simulator, or is a 1.000 only clearing a lenient bar?"**

v3 was calibrated against two artifacts:

1. **Reference implementation** `aydintb/v8-engine@90d8262`
   (`v8-engine-sim/`, MIT-style public repo linked by the operator, built with
   Qwen 4 35B A3B Basalt MXFP8 1M + OpenCode). Its rendered 3D engine, test
   stand, lighting, materials, framing, interaction quality and 37-test suite
   are the **engine-fidelity benchmark**. We built and ran it in the same
   headless Chrome/SwiftShader harness and embedded its measured 1280x720
   statistics as `REF` in `strict-grade-v3.mjs`.
2. **Target-tier screenshot** ("V8 KINEMATIC SIM", operator-provided): full-
   viewport dark studio scene with overlay dark-glass panels, analog RPM dial,
   live valve-lift/piston plots, 3D callout labels, 13+ component checklist,
   display sliders (explosion/bloom/background/environment/shadow), audio, and
   RUNNING default state. Its UI elements are encoded as the **product-tier**
   checks below. Note: the linked `aydintb` repo's actual UI is a simpler
   single left panel, so it passes the engine-fidelity tier but not the
   product-tier UI checks; neither it nor our builds yet reach full reference
   tier.

v3 deliberately layers **much stricter black-box checks**. It drives the app
in headless Chrome, measures pixels, WebGL workload, DOM controls/panels,
features, and paused/running state diffs, and scans comment-stripped source.
Motion diffs use the max of three frames (two intervals) to avoid 720°-cycle
aliasing under SwiftShader's low frame rate + clamped `dt`.

## Usage

```powershell
node evals/v8-simulator/strict-grade-v3.mjs `
  --dir 'C:\v8-eval\run-qwen4-…' `
  --out 'evals/v8-simulator/runs/<run>/strict-v3' `
  --port 4192
# or grade a running preview without building:
node evals/v8-simulator/strict-grade-v3.mjs --dir <project> --base-url http://127.0.0.1:4190/ --out <dir>
```

Outputs: `strict-grade.json` (full measurements + evidence), `strict-report.md`
(failure-first summary + all checks), `screenshots/` (initial, default frames,
pause/resume, exploded/restored, xray/cutaway, camera full, layout 1080p).
Severity weights: critical 5, major 2, minor 1. Verdict is `FAIL (critical)`
if any critical fails, `FAIL (major)` if any major fails, else
`PASS (minor issues)` / `PASS (reference tier)`.

## Reference measurements (aydintb/v8-engine@90d8262, 1280x720)

Central crop = `x[0.28,0.72] y[0,1]` of initial-load screenshot, area-averaged
to 480x480 (same definitions as v2). Full = whole frame.

| metric | REF central | REF full | v3 rule |
|---|---|---|---|
| edge density | 0.1676 | 0.1567 | central ≥ **85% REF = 0.1425** (critical) |
| coverage (lum>28) | 0.7006 | 0.5457 | central ≥ **80% REF = 0.560** |
| meanLum | 71.42 | 52.33 | central ≥ **85% REF = 60.7** |
| luminance std | 66.89 | 53.65 | central ≥ **80% REF = 53.5** |
| silver metal frac | 0.1452 | 0.0749 | central ≥ **70% REF = 0.1016** |
| bright frac (lum>110) | 0.2319 | 0.1213 | central ≥ **80% REF = 0.1855** |
| saturated color frac | 0.1494 | 0.1418 | central ≥ **70% REF = 0.1046** ("monochrome fails") |
| dark frac (lum<20) | 0.2658 | 0.4019 | central 0.12..0.42; full 0.25..0.62 (studio balance) |
| bright bbox W / H / aspect | 0.996 / 0.965 / 1.032 | — | W≥85%, H≥88%, aspect 0.72..1.45 |
| bright highlight frac (lum>200) | — | 0.0391 | full ≥ 50% REF = 0.0196 |
| midtone frac (40≤lum<110) | — | 0.3215 | full ≥ 73% REF = 0.235 |
| clip frac (lum>245) | 0.0007 | 0.0002 | central ≤ 0.03 |
| WebGL primitives/frame | — | 205,568 | ≥ **150,000** |
| WebGL draw calls/frame | — | 821 | 150..1000 |
| canvas coverage | 1280x720 = 100% x 100% | — | ≥ 92% x 92% at both 720p & 1080p (critical) |
| overlay panel | fixed dark glass `rgba(16,20,26,.88)` + blur, 300px | — | overlay dark-glass panel + side-panel width ≤30% @720p, ≤26% @1080p |

The raw calibration probe is archived at
`runs/reference-aydintb-v8-engine-strict-v3/calibration/ref-probe.json`
alongside `ref-1280.png`; the refined build's equivalent probe is
`calibration/refined-probe.json`.

## Checks (45)

### functional (6)
- `build_ok` (critical), `typecheck_ok` (critical), `serve_ok` (critical),
  `no_runtime_errors` (critical): zero page/console errors.
- `project_tests_pass` (major): model-authored test script exits 0.
- `project_tests_count` (minor): ≥ **20** passing tests (REF has 37; refined 7;
  Run 8 13).

### assembly — comment-stripped source evidence (9)
- `assembly_test_stand` (major): `stand|testStand|dyno|chassis` ≥2 **and**
  floor/grid ≥1 (REF pass; refined 0 → fail).
- `assembly_timing_drive` (major): `chain|sprocket|belt|timingChain` ≥2
  (static `TimingCover` deliberately does **not** count; REF pass, refined 0 →
  fail).
- `assembly_intake_throttle` (major): intake/plenum ≥2 **and** throttle ≥1
  (REF pass; refined throttle 0 → fail).
- `assembly_exhaust_headers` (major): exhaust/header ≥2.
- `assembly_fasteners` (minor): bolt/fastener/screw/stud/nut ≥8.
- `lighting_rig_quality` (major): ≥1 point/spot/hemisphere/rect light, PMREM
  or environment map, ≥6 `castShadow` casters (REF pass; refined 1 local light
  / 2 castShadow → fail).
- `source_pbr_materials` (minor): ≥5 Standard/Physical materials.
- `source_raycast_inspection` (minor): Raycaster usage (REF pass; refined 0).
- `source_post_effects` (minor): bloom/composer/emissiveIntensity tokens.

### visual / presentation (11)
- `canvas_full_bleed` (critical): main canvas ≥92% x 92% of viewport at both
  1280x720 and 1920x1080 (REF 100%; refined 64%/76% width → fail).
- `visual_studio_background` (major): full-frame darkFrac 0.25..0.62, meanLum
  ≤85, midtone ≥0.235, bright200 ≥0.0196 (REF pass; refined darkFrac 0.0009,
  bright200 0.0067 → fail).
- `visual_detail_density` (critical): central edge ≥0.1425 (REF 0.1676 pass;
  refined 0.1063 = 63% → fail; Run 8 0.0697 = 42%).
- `visual_engine_framing` (major): coverage ≥0.560, |cx|≤0.08, |cy|≤0.18.
- `visual_engine_extent` (major): bright bbox W≥0.847, H≥0.849, aspect
  0.72..1.45 (refined H 0.792 → fail).
- `visual_contrast_dynamic_range` (major): stdLum ≥53.5, clipFrac ≤0.03.
- `visual_metal_brightness` (major): meanLum ≥60.7, silver ≥0.1016, bright
  ≥0.1855.
- `visual_color_richness` (major): saturated frac ≥0.1046 (REF 0.1494 pass;
  refined 0.031 = 21% → fail ("grayscale/translucent shell")).
- `visual_dark_balance` (major): central darkFrac 0.12..0.42 (REF 0.266 pass;
  refined 0 → fail; bright page/backdrop).
- `webgl_geometry_workload` (major): ≥150,000 primitives/frame.
- `webgl_draw_call_budget` (minor): 150..1000 draw calls/frame.

### ui — product-tier vs target screenshot (9)
- `ui_dark_glass_overlay_panels` (major): overlay dark-glass panel exists and
  side-panel width ≤30% @720p / ≤26% @1080p (REF pass at 24.5%/16.4%; refined
  static panels + 35.9% → fail).
- `ui_controls_unclipped` (major): zero clipped/offscreen interactive controls
  at 720p and 1080p.
- `ui_component_checklist_12plus` (major): ≥12 component visibility toggles
  detected (target has ~13+; refined 8; REF 0; Run 8 8).
- `ui_display_controls` (major): ≥3 display/post-processing sliders
  (exposure/bloom/environment/background/shadow/ambient/contrast/velocity…)
  found **and** each visibly changes the render when swept (target has
  EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders; refined & REF 0).
- `ui_analog_gauge` (major): ≥1 live analog tach/dial gauge element (circular
  SVG canvas/needle; liveness checked across running frames).
- `ui_live_plots_2plus` (major): ≥2 live plot/graph elements (non-main wide
  canvas/SVG) updating while running.
- `ui_callout_labels_3plus` (major): ≥3 short in-canvas part callout labels
  overlaid on the 3D scene outside side panels (`CYL n`, `TIMING CHAIN`,
  `OIL PAN`, Korean equivalents...).
- `ui_audio_control` (minor): sound/audio control present.
- `ui_part_inspector` (major): clicking the engine canvas opens a visible
  part-info card/text with name/description (REF pass: "Cylinder Head - Right
  Bank"; refined fails: click does nothing).

### behavior (10)
- `behavior_default_autoplay` (critical): engine visibly animates on load
  (max 3-frame diff meanAbs ≥0.3 & changedFrac ≥0.008). Target screenshot shows
  RUNNING; REF actually starts stopped → fails this spec-tier check; refined
  passes (diff 4.08, 11.9% px).
- `behavior_pause_resume` (major): ensure running; Pause/Hold freezes
  (meanAbs ≤0.15, changedFrac ≤0.003) and Resume restores motion (≥0.3 /
  ≥0.008) using three-frame max diffs to avoid phase aliasing. REF passes;
  refined has no Pause/Hold control → fails.
- `behavior_manual_crank` (major): crank slider range 0..720 and manual 90° vs
  270° visibly changes render plus base→90° change.
- `behavior_rpm_range_8000` (major): RPM slider min ≤0, max ≥8000 (SPEC).
- `behavior_slowmo_and_step` (minor): slow-motion reaches 0.1x/10% and a
  1-degree step control exists (REF slow passes, no 1° step → fail; refined
  passes).
- `behavior_exploded_restore` (major): paused exploded effect meanAbs ≥0.8 &
  changedFrac ≥1.5%, restore residual ≤ max(0.8, 14% of effect) after
  settle-polling.
- `behavior_xray_effect` (major): X-ray diff meanAbs ≥0.8 & ≥1.5% px.
- `behavior_cutaway_section` (major): Cutaway/Section diff meanAbs ≥0.6 &
  ≥1.0% px.
- `behavior_camera_presets` (major): ≥5 named view presets; all non-home views
  (up to 5) each visibly change the view (meanAbs ≥0.5 or ≥2% px); returning to
  home/full view leaves central coverage ≥50% and |centerX| ≤0.10.
- `behavior_component_toggles_effect` (major): each detected component toggle
  (up to 16) visibly changes the render (meanAbs ≥0.03 or ≥0.03% px) and
  restores; if none exist → fail.

## Calibration results (2026-12-17)

All three graded by the same `strict-grade-v3.mjs` build under headless
Chrome/SwiftShader, 1280x720 default.

| build | v2 strict (lenient) | **v3 pass** | **v3 weighted** | v3 verdict | main v3 failures |
|---|---|---|---|---|---|
| Reference impl `aydintb/v8-engine@90d8262` | n/a (English UI, different controls) | **35/45** | **0.796** | FAIL (critical) | starts stopped (autoplay), RPM 0..4000 (spec 0..8000), no 1° step, and target-screenshot product tier: no component checklist, no display sliders, no analog gauge, no live plots, no callouts, no audio; no component toggles |
| Our refined model-authored build | 71/71 = 1.000 PASS | **22/45** | **0.524** | FAIL (critical) | full-bleed canvas (64% wide at 720p), white page/no dark studio, edge density 0.106 (63% ref), coverage 54% (<56%), bbox height 79% (<85%), contrast std 53.2 (<53.5), saturated 3.1% (21% ref), dark balance 0, static 35.9%-wide panels, only 8 component toggles, no gauge/plots/callouts/pause/display sliders/part inspector, no stand/timing chain/throttle/strong light rig, 7 tests (<20) |
| Our best fresh one-shot Run 8 | 58/71 = 0.867 FAIL major | **17/45** | **0.476** | FAIL (critical) | additionally brightness/metal (meanLum 31, silver 0.6%), detail 0.070 (42%), coverage 39.6%, 50.3% panel width, 18/9 clipped controls, exploded restore not clean, only 4 camera presets, no slow-mo control, 97k primitives (<150k), no PMREM env, 7 bolts tokens, 13 tests |

**Reading:** v2's 1.000/0.867 were genuine against the frozen checklist but that
checklist is far below the reference tier. Under v3 the refined build scores
0.524 ("shaded schematic in a bright page with wide sidebars") and fresh best
Run 8 scores 0.476; the linked reference implementation scores 0.796, passing
every engine-fidelity, framing, dark-studio, panel, interaction and part-
inspection check but lacking the target screenshot's richer product UI and a
few explicit SPEC behaviors (autoplay default, RPM 0..8000, 1° step). Even the
calibration reference is not a full pass — v3 is deliberately an aspirational
target-tier bar, not a renormalized leaderboard.

## Calibration notes & caveats

- The linked `aydintb/v8-engine` README states **Qwen 4 35B A3B • Basalt
  MXFP8 • 1M** + OpenCode; our eval runs stock **UD-IQ1_S** (1-bit) + SC117 P3
  + MLF 0.5 at 250k ctx. The visual gap is therefore partly weight precision /
  serving and prompt scope, not only one-shot variance.
- The previously pasted "V8 KINEMATIC SIM" target screenshot is not archived
  in this repo; product-tier checks encode its visible features (three-panel
  dark overlay layout, analog dial, live plots, callouts, component checklist,
  display/audio controls) rather than pixel statistics from that image.
- v3 thresholds are diagnostic and should be reported **alongside** the frozen
  `grade.mjs` gate and v2 strict score. Never lower frozen checks or hand-edit
  a fresh-run app to raise them.
