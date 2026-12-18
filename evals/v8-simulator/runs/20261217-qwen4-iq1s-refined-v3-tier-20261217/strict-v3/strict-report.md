# Strict V3 (reference-tier) report

- project: `C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-refined-20261217`
- reference: aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)
- verdict: **PASS (reference tier)** — 45/45 checks pass, weighted **1**
- severity: critical pass 7/fail 0; major pass 30/fail 0; minor pass 8/fail 0
- categories: functional 6/6, assembly 9/9, behavior 10/10, visual 11/11, ui 9/9

## Failed checks

None — reference tier achieved.

## All checks

| check | category | severity | result | detail |
| --- | --- | --- | --- | --- |
| build_ok | functional | critical | PASS | build passed |
| typecheck_ok | functional | critical | PASS | typecheck passed |
| project_tests_pass | functional | major | PASS | model-authored tests passed (23 tests) (not independent verification) |
| project_tests_count | functional | minor | PASS | 23 passing tests (reference-tier bar >=20; aydintb ref has 37) |
| serve_ok | functional | critical | PASS | served at http://127.0.0.1:4193/ |
| assembly_test_stand | assembly | major | PASS | code evidence for test stand / dyno / chassis: stand=30, floor/grid=15 (non-comment source tokens) |
| assembly_timing_drive | assembly | major | PASS | code evidence for timing chain / sprockets / belt: 11 tokens |
| assembly_intake_throttle | assembly | major | PASS | intake/plenum tokens=32, throttle-body tokens=21 |
| assembly_exhaust_headers | assembly | major | PASS | exhaust/header tokens=25 |
| assembly_fasteners | assembly | minor | PASS | bolt/fastener/stud/nut tokens=58 |
| lighting_rig_quality | assembly | major | PASS | point/spot/hemi/rect lights=2, directional=4, castShadow=27, PMREM/env=7 (needs local/hemi light + IBL env + >=6 shadow casters) |
| source_pbr_materials | assembly | minor | PASS | MeshStandard/Physical PBR material constructors=90 |
| source_raycast_inspection | assembly | minor | PASS | THREE.Raycaster usage tokens=1 |
| source_post_effects | assembly | minor | PASS | bloom/composer/emissiveIntensity tokens=10 |
| behavior_default_autoplay | behavior | critical | PASS | page visibly animates on load: diff 1.279 (3.05% px in engine crop) |
| canvas_full_bleed | visual | critical | PASS | main WebGL canvas covers 100% x 100% at 720p, 100% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels) |
| visual_studio_background | visual | major | PASS | studio dark balance: darkFrac 0.2795 (ref 0.4019, target 0.25..0.62), meanLum 60.72 (<=85), midtone share 0.2956 (ref 0.3215), bright highlights 0.0258 (ref 0.0391) |
| visual_detail_density | visual | critical | PASS | central-crop edge density 0.1675 vs ref 0.1676 (100%; bar 85%) — sparse geometry/detail |
| visual_engine_framing | visual | major | PASS | central engine coverage 79.3% vs ref 70.1% (bar 80%); centerOffset -0.002/0.01 |
| visual_engine_extent | visual | major | PASS | bright engine bbox 99.6% x 97.9% aspect 1.017 vs ref 99.6% x 96.5% aspect 1.032 |
| visual_contrast_dynamic_range | visual | major | PASS | luminance std 62.62 vs ref 66.89 (bar 80%); clipFrac 0.0039 (<=0.03) |
| visual_metal_brightness | visual | major | PASS | meanLum 91.63 vs ref 71.42 (bar 85%); silverFrac 0.1442 vs ref 0.1452 (bar 70%); brightFrac 0.3974 vs ref 0.2319 (bar 80%) |
| visual_color_richness | visual | major | PASS | saturated accent/color fraction 0.3103 vs ref 0.1494 (208%; bar 70%) — monochrome/grayscale scenes fail |
| visual_dark_balance | visual | major | PASS | central-crop dark pixel fraction 0.1445 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails |
| webgl_geometry_workload | visual | major | PASS | ~203419 primitives/frame across ~909 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 3.3 rAF fps) |
| webgl_draw_call_budget | visual | minor | PASS | ~909 draw calls/frame (target 150..1000; ref 821) |
| ui_dark_glass_overlay_panels | ui | major | PASS | overlay dark-glass panel=true; side-panel width 29.0% at 720p (<=30%) / 19.3% at 1080p (<=26%) (ref 23.4% single overlay @720p) |
| ui_controls_unclipped | ui | major | PASS | clipped/offscreen interactive controls: 0 at 720p, 0 at 1080p |
| ui_component_checklist_12plus | ui | major | PASS | 13 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): opt-block / 엔진 블록, opt-heads / 실린더 헤드, opt-pistons / 피스톤, opt-rods / 커넥팅 로드, opt-crankshaft / 크, opt-camshafts / 캠축 |
| ui_audio_control | ui | minor | PASS | audio/sound control found (사운드 켜기/끄기) |
| ui_analog_gauge | ui | major | PASS | live analog tach/dial gauge detected (canvas 81x81) |
| ui_live_plots_2plus | ui | major | PASS | 2 live plot/graph elements updating while running |
| ui_callout_labels_3plus | ui | major | PASS | 5 in-canvas part callout labels found (CYL 1, CYL 8, TIMING CHAIN 2:1, CROSS-PLANE CRANKSHAFT) |
| behavior_pause_resume | behavior | major | PASS | pause (일시정지): freezes engine (diff 0.029, 0.10% px); resume: restores motion (diff 1.44, 3.34% px) |
| behavior_manual_crank | behavior | major | PASS | crank slider range 0..720 (needs 0..720); manual 90 vs 270 diff 1.053 (2.37% px), base->90 diff 1.142 (2.93% px) |
| behavior_rpm_range_8000 | behavior | major | PASS | RPM slider range 0..8000 (SPEC requires 0..8000) |
| behavior_slowmo_and_step | behavior | minor | PASS | slow-motion control (select: ["1x (실시간)","0.5x","0.25x","0.1x"]) -> ok; 1-degree step control found |
| behavior_exploded_restore | behavior | major | PASS | Exploded View effect diff 11.162 (20.76% px); restore residual 0 (0.00% px) vs effect 11.162 [restore via toggle:재조립 (Reassemble)] |
| behavior_xray_effect | behavior | major | PASS | X-ray effect diff 2.324 (8.89% px; needs meanAbs>=0.8 & >=1.5% px) |
| behavior_cutaway_section | behavior | major | PASS | section-select effect diff 2.164 (4.46% px; needs meanAbs>=0.6 & >=1.0% px) |
| behavior_camera_presets | behavior | major | PASS | 6 view preset buttons found (need >=5), 5/5 non-home views visibly change the view (need >=5); home/full view coverage 79.3% (need >=50%), /centerX/ -0.002 |
| behavior_component_toggles_effect | behavior | major | PASS | 13/13 component toggles visibly change the engine render |
| ui_display_controls | ui | major | PASS | 4 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 4 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders) |
| ui_part_inspector | ui | major | PASS | clicking the engine opens a part info card (Studio Floor — procedurally generated V8 engine part rendered in real ) |
| no_runtime_errors | functional | critical | PASS | zero page/console errors |

## Measured visual metrics (initial 1280x720)

```json
{
  "ours": {
    "central": {
      "meanLum": 91.63,
      "stdLum": 62.62,
      "brightFrac": 0.3974,
      "darkFrac": 0.1445,
      "midFrac": 0.2654,
      "bright200Frac": 0.0601,
      "coverage": 0.7931,
      "brightCoverage": 0.6182,
      "silverFrac": 0.1442,
      "saturatedFrac": 0.3103,
      "edgeDensity": 0.1675,
      "clipFrac": 0.0039,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.983,
      "bboxAspect": 1.013,
      "brightBboxWidthFrac": 0.996,
      "brightBboxHeightFrac": 0.979,
      "brightBboxAspect": 1.017,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.01
    },
    "full": {
      "meanLum": 60.72,
      "stdLum": 53.4,
      "brightFrac": 0.1947,
      "darkFrac": 0.2795,
      "midFrac": 0.2956,
      "bright200Frac": 0.0258,
      "coverage": 0.6652,
      "brightCoverage": 0.3653,
      "silverFrac": 0.0719,
      "saturatedFrac": 0.176,
      "edgeDensity": 0.173,
      "clipFrac": 0.0011,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.99,
      "bboxAspect": 1.006,
      "brightBboxWidthFrac": 0.981,
      "brightBboxHeightFrac": 0.979,
      "brightBboxAspect": 1.002,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.004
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
