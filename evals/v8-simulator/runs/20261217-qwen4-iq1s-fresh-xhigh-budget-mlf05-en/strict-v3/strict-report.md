# Strict V3 (reference-tier) report

- project: `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-20261217`
- reference: aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)
- verdict: **FAIL (critical)** — 17/45 checks pass, weighted **0.476**
- severity: critical pass 6/fail 1; major pass 8/fail 22; minor pass 3/fail 5
- categories: functional 5/6, assembly 2/9, behavior 6/10, visual 3/11, ui 1/9

## Failed checks

- **MINOR project_tests_count** (functional): 13 passing tests (reference-tier bar >=20; aydintb ref has 37)
- **MAJOR assembly_test_stand** (assembly): code evidence for test stand / dyno / chassis: stand=0, floor/grid=8 (non-comment source tokens)
- **MAJOR assembly_timing_drive** (assembly): code evidence for timing chain / sprockets / belt: 0 tokens
- **MAJOR assembly_intake_throttle** (assembly): intake/plenum tokens=21, throttle-body tokens=0
- **MINOR assembly_fasteners** (assembly): bolt/fastener/stud/nut tokens=7
- **MAJOR lighting_rig_quality** (assembly): point/spot/hemi/rect lights=1, directional=3, castShadow=7, PMREM/env=0 (needs local/hemi light + IBL env + >=6 shadow casters)
- **MINOR source_raycast_inspection** (assembly): THREE.Raycaster usage tokens=0
- **MINOR source_post_effects** (assembly): bloom/composer/emissiveIntensity tokens=0
- **MAJOR visual_studio_background** (visual): studio dark balance: darkFrac 0.5926 (ref 0.4019, target 0.25..0.62), meanLum 31.48 (<=85), midtone share 0.1455 (ref 0.3215), bright highlights 0.0062 (ref 0.0391)
- **CRITICAL visual_detail_density** (visual): central-crop edge density 0.0697 vs ref 0.1676 (42%; bar 85%) — sparse geometry/detail
- **MAJOR visual_engine_framing** (visual): central engine coverage 39.6% vs ref 70.1% (bar 80%); centerOffset -0.002/0.09
- **MAJOR visual_contrast_dynamic_range** (visual): luminance std 32.33 vs ref 66.89 (bar 80%); clipFrac 0.0001 (<=0.03)
- **MAJOR visual_metal_brightness** (visual): meanLum 31.08 vs ref 71.42 (bar 85%); silverFrac 0.0058 vs ref 0.1452 (bar 70%); brightFrac 0.0413 vs ref 0.2319 (bar 80%)
- **MAJOR visual_color_richness** (visual): saturated accent/color fraction 0.0239 vs ref 0.1494 (16%; bar 70%) — monochrome/grayscale scenes fail
- **MAJOR visual_dark_balance** (visual): central-crop dark pixel fraction 0.583 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails
- **MAJOR webgl_geometry_workload** (visual): ~97074 primitives/frame across ~583 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 4.6 rAF fps)
- **MAJOR ui_dark_glass_overlay_panels** (ui): overlay dark-glass panel=true; side-panel width 50.3% at 720p (<=30%) / 33.5% at 1080p (<=26%) (ref 23.4% single overlay @720p)
- **MAJOR ui_controls_unclipped** (ui): clipped/offscreen interactive controls: 18 at 720p, 9 at 1080p (e.g. checkbox, checkbox, checkbox, checkbox)
- **MAJOR ui_component_checklist_12plus** (ui): 8 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): chk-block | 엔진 블록, chk-heads | 실린더 헤드, chk-pistons | 피스톤, chk-rods | connect, chk-crank | 크랭크 sh, chk-cam | 캠 shaft
- **MAJOR ui_analog_gauge** (ui): no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial
- **MAJOR ui_live_plots_2plus** (ui): 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2
- **MAJOR ui_callout_labels_3plus** (ui): 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...)
- **MAJOR behavior_pause_resume** (behavior): no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE
- **MINOR behavior_slowmo_and_step** (behavior): slow-motion control not found; 1-degree step control found
- **MAJOR behavior_exploded_restore** (behavior): Exploded View effect diff 23.156 (49.41% px); restore residual 3.748 (7.20% px) vs effect 23.156 — not clean
- **MAJOR behavior_camera_presets** (behavior): 4 view preset buttons found (need >=5), 4/4 non-home views visibly change the view (need >=4); home/full view coverage 50.8% (need >=50%), |centerX| -0.002
- **MAJOR ui_display_controls** (ui): 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders)
- **MAJOR ui_part_inspector** (ui): clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect)

## All checks

| check | category | severity | result | detail |
| --- | --- | --- | --- | --- |
| build_ok | functional | critical | PASS | build passed |
| typecheck_ok | functional | critical | PASS | typecheck passed |
| project_tests_pass | functional | major | PASS | model-authored tests passed (13 tests) (not independent verification) |
| project_tests_count | functional | minor | FAIL | 13 passing tests (reference-tier bar >=20; aydintb ref has 37) |
| serve_ok | functional | critical | PASS | served at http://127.0.0.1:4194/ |
| assembly_test_stand | assembly | major | FAIL | code evidence for test stand / dyno / chassis: stand=0, floor/grid=8 (non-comment source tokens) |
| assembly_timing_drive | assembly | major | FAIL | code evidence for timing chain / sprockets / belt: 0 tokens |
| assembly_intake_throttle | assembly | major | FAIL | intake/plenum tokens=21, throttle-body tokens=0 |
| assembly_exhaust_headers | assembly | major | PASS | exhaust/header tokens=15 |
| assembly_fasteners | assembly | minor | FAIL | bolt/fastener/stud/nut tokens=7 |
| lighting_rig_quality | assembly | major | FAIL | point/spot/hemi/rect lights=1, directional=3, castShadow=7, PMREM/env=0 (needs local/hemi light + IBL env + >=6 shadow casters) |
| source_pbr_materials | assembly | minor | PASS | MeshStandard/Physical PBR material constructors=5 |
| source_raycast_inspection | assembly | minor | FAIL | THREE.Raycaster usage tokens=0 |
| source_post_effects | assembly | minor | FAIL | bloom/composer/emissiveIntensity tokens=0 |
| behavior_default_autoplay | behavior | critical | PASS | page visibly animates on load: diff 2.324 (5.05% px in engine crop) |
| canvas_full_bleed | visual | critical | PASS | main WebGL canvas covers 100% x 100% at 720p, 100% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels) |
| visual_studio_background | visual | major | FAIL | studio dark balance: darkFrac 0.5926 (ref 0.4019, target 0.25..0.62), meanLum 31.48 (<=85), midtone share 0.1455 (ref 0.3215), bright highlights 0.0062 (ref 0.0391) |
| visual_detail_density | visual | critical | FAIL | central-crop edge density 0.0697 vs ref 0.1676 (42%; bar 85%) — sparse geometry/detail |
| visual_engine_framing | visual | major | FAIL | central engine coverage 39.6% vs ref 70.1% (bar 80%); centerOffset -0.002/0.09 |
| visual_engine_extent | visual | major | PASS | bright engine bbox 99.6% x 87.9% aspect 1.133 vs ref 99.6% x 96.5% aspect 1.032 |
| visual_contrast_dynamic_range | visual | major | FAIL | luminance std 32.33 vs ref 66.89 (bar 80%); clipFrac 0.0001 (<=0.03) |
| visual_metal_brightness | visual | major | FAIL | meanLum 31.08 vs ref 71.42 (bar 85%); silverFrac 0.0058 vs ref 0.1452 (bar 70%); brightFrac 0.0413 vs ref 0.2319 (bar 80%) |
| visual_color_richness | visual | major | FAIL | saturated accent/color fraction 0.0239 vs ref 0.1494 (16%; bar 70%) — monochrome/grayscale scenes fail |
| visual_dark_balance | visual | major | FAIL | central-crop dark pixel fraction 0.583 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails |
| webgl_geometry_workload | visual | major | FAIL | ~97074 primitives/frame across ~583 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 4.6 rAF fps) |
| webgl_draw_call_budget | visual | minor | PASS | ~583 draw calls/frame (target 150..1000; ref 821) |
| ui_dark_glass_overlay_panels | ui | major | FAIL | overlay dark-glass panel=true; side-panel width 50.3% at 720p (<=30%) / 33.5% at 1080p (<=26%) (ref 23.4% single overlay @720p) |
| ui_controls_unclipped | ui | major | FAIL | clipped/offscreen interactive controls: 18 at 720p, 9 at 1080p (e.g. checkbox, checkbox, checkbox, checkbox) |
| ui_component_checklist_12plus | ui | major | FAIL | 8 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): chk-block / 엔진 블록, chk-heads / 실린더 헤드, chk-pistons / 피스톤, chk-rods / connect, chk-crank / 크랭크 sh, chk-cam / 캠 shaft |
| ui_audio_control | ui | minor | PASS | audio/sound control found (엔진 사운드 켜기/끄기) |
| ui_analog_gauge | ui | major | FAIL | no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial |
| ui_live_plots_2plus | ui | major | FAIL | 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2 |
| ui_callout_labels_3plus | ui | major | FAIL | 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...) |
| behavior_pause_resume | behavior | major | FAIL | no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE |
| behavior_manual_crank | behavior | major | PASS | crank slider range 0..720 (needs 0..720); manual 90 vs 270 diff 0.392 (1.09% px), base->90 diff 0.958 (1.98% px) |
| behavior_rpm_range_8000 | behavior | major | PASS | RPM slider range 0..8000 (SPEC requires 0..8000) |
| behavior_slowmo_and_step | behavior | minor | FAIL | slow-motion control not found; 1-degree step control found |
| behavior_exploded_restore | behavior | major | FAIL | Exploded View effect diff 23.156 (49.41% px); restore residual 3.748 (7.20% px) vs effect 23.156 — not clean |
| behavior_xray_effect | behavior | major | PASS | X-ray effect diff 16.876 (49.42% px; needs meanAbs>=0.8 & >=1.5% px) |
| behavior_cutaway_section | behavior | major | PASS | section-button effect diff 1.848 (2.37% px; needs meanAbs>=0.6 & >=1.0% px) |
| behavior_camera_presets | behavior | major | FAIL | 4 view preset buttons found (need >=5), 4/4 non-home views visibly change the view (need >=4); home/full view coverage 50.8% (need >=50%), /centerX/ -0.002 |
| behavior_component_toggles_effect | behavior | major | PASS | 8/8 component toggles visibly change the engine render |
| ui_display_controls | ui | major | FAIL | 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders) |
| ui_part_inspector | ui | major | FAIL | clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect) |
| no_runtime_errors | functional | critical | PASS | zero page/console errors |

## Measured visual metrics (initial 1280x720)

```json
{
  "ours": {
    "central": {
      "meanLum": 31.08,
      "stdLum": 32.33,
      "brightFrac": 0.0413,
      "darkFrac": 0.583,
      "midFrac": 0.1828,
      "bright200Frac": 0.0017,
      "coverage": 0.3964,
      "brightCoverage": 0.2099,
      "silverFrac": 0.0058,
      "saturatedFrac": 0.0239,
      "edgeDensity": 0.0697,
      "clipFrac": 0.0001,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.879,
      "bboxAspect": 1.133,
      "brightBboxWidthFrac": 0.996,
      "brightBboxHeightFrac": 0.879,
      "brightBboxAspect": 1.133,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.09
    },
    "full": {
      "meanLum": 31.48,
      "stdLum": 32.67,
      "brightFrac": 0.0426,
      "darkFrac": 0.5926,
      "midFrac": 0.1455,
      "bright200Frac": 0.0062,
      "coverage": 0.3334,
      "brightCoverage": 0.1727,
      "silverFrac": 0.0118,
      "saturatedFrac": 0.0636,
      "edgeDensity": 0.1126,
      "clipFrac": 0.0001,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.969,
      "bboxAspect": 1.028,
      "brightBboxWidthFrac": 0.977,
      "brightBboxHeightFrac": 0.942,
      "brightBboxAspect": 1.038,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0
    }
  },
  "reference": {
    "source": "aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)",
    "central": {
      "meanLum": 71.42,
      "stdLum": 66.89,
      "brightFrac": 0.2319,
      "darkFrac": 0.2658,
      "coverage": 0.7006,
      "brightCoverage": 0.5182,
      "silverFrac": 0.1452,
      "saturatedFrac": 0.1494,
      "edgeDensity": 0.1676,
      "clipFrac": 0.0007,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.965,
      "bboxAspect": 1.032,
      "brightBboxWidthFrac": 0.996,
      "brightBboxHeightFrac": 0.965,
      "brightBboxAspect": 1.032,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.029
    },
    "full": {
      "meanLum": 52.33,
      "stdLum": 53.65,
      "brightFrac": 0.1213,
      "darkFrac": 0.4019,
      "coverage": 0.5457,
      "silverFrac": 0.0749,
      "saturatedFrac": 0.1418,
      "edgeDensity": 0.1567,
      "clipFrac": 0.0002,
      "midFrac": 0.3215,
      "bright200Frac": 0.0391
    },
    "webgl": {
      "primitivesPerFrame": 205568,
      "drawCallsPerFrame": 821
    },
    "panels": {
      "overlayWidthFrac": 0.234
    }
  }
}
```
