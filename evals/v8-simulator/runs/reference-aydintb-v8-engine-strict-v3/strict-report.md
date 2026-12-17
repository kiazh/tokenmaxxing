# Strict V3 (reference-tier) report

- project: `C:\v8-eval\ref-aydintb-v8-engine\v8-engine-sim`
- reference: aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)
- verdict: **FAIL (critical)** — 35/45 checks pass, weighted **0.796**
- severity: critical pass 6/fail 1; major pass 23/fail 7; minor pass 6/fail 2
- categories: functional 6/6, assembly 9/9, behavior 6/10, visual 11/11, ui 3/9

## Failed checks

- **CRITICAL behavior_default_autoplay** (behavior): page does not visibly animate on load: diff 0 (0.00% px) — engine starts frozen/stopped
- **MAJOR ui_component_checklist_12plus** (ui): 0 component visibility toggles found (target-tier screenshot has ~13+; bar >=12)
- **MINOR ui_audio_control** (ui): no sound/audio control found (target-tier screenshot has ENABLE SOUND)
- **MAJOR ui_analog_gauge** (ui): no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial
- **MAJOR ui_live_plots_2plus** (ui): 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2
- **MAJOR ui_callout_labels_3plus** (ui): 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...)
- **MAJOR behavior_rpm_range_8000** (behavior): RPM slider range 0..4000 (SPEC requires 0..8000)
- **MINOR behavior_slowmo_and_step** (behavior): slow-motion control (range: ["2","100"]) -> ok; 1-degree step control not found
- **MAJOR behavior_component_toggles_effect** (behavior): no component visibility toggles found to exercise
- **MAJOR ui_display_controls** (ui): 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders)

## All checks

| check | category | severity | result | detail |
| --- | --- | --- | --- | --- |
| build_ok | functional | critical | PASS | build passed |
| typecheck_ok | functional | critical | PASS | typecheck passed |
| project_tests_pass | functional | major | PASS | model-authored tests passed (37 tests) (not independent verification) |
| project_tests_count | functional | minor | PASS | 37 passing tests (reference-tier bar >=20; aydintb ref has 37) |
| serve_ok | functional | critical | PASS | served at http://127.0.0.1:4192/ |
| assembly_test_stand | assembly | major | PASS | code evidence for test stand / dyno / chassis: stand=11, floor/grid=9 (non-comment source tokens) |
| assembly_timing_drive | assembly | major | PASS | code evidence for timing chain / sprockets / belt: 26 tokens |
| assembly_intake_throttle | assembly | major | PASS | intake/plenum tokens=60, throttle-body tokens=8 |
| assembly_exhaust_headers | assembly | major | PASS | exhaust/header tokens=35 |
| assembly_fasteners | assembly | minor | PASS | bolt/fastener/stud/nut tokens=51 |
| lighting_rig_quality | assembly | major | PASS | point/spot/hemi/rect lights=2, directional=3, castShadow=23, PMREM/env=2 (needs local/hemi light + IBL env + >=6 shadow casters) |
| source_pbr_materials | assembly | minor | PASS | MeshStandard/Physical PBR material constructors=5 |
| source_raycast_inspection | assembly | minor | PASS | THREE.Raycaster usage tokens=1 |
| source_post_effects | assembly | minor | PASS | bloom/composer/emissiveIntensity tokens=3 |
| behavior_default_autoplay | behavior | critical | FAIL | page does not visibly animate on load: diff 0 (0.00% px) — engine starts frozen/stopped |
| canvas_full_bleed | visual | critical | PASS | main WebGL canvas covers 100% x 100% at 720p, 100% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels) |
| visual_studio_background | visual | major | PASS | studio dark balance: darkFrac 0.4019 (ref 0.4019, target 0.25..0.62), meanLum 52.33 (<=85), midtone share 0.3215 (ref 0.3215), bright highlights 0.0391 (ref 0.0391) |
| visual_detail_density | visual | critical | PASS | central-crop edge density 0.1676 vs ref 0.1676 (100%; bar 85%) — sparse geometry/detail |
| visual_engine_framing | visual | major | PASS | central engine coverage 70.1% vs ref 70.1% (bar 80%); centerOffset -0.002/0.029 |
| visual_engine_extent | visual | major | PASS | bright engine bbox 99.6% x 96.5% aspect 1.032 vs ref 99.6% x 96.5% aspect 1.032 |
| visual_contrast_dynamic_range | visual | major | PASS | luminance std 66.89 vs ref 66.89 (bar 80%); clipFrac 0.0007 (<=0.03) |
| visual_metal_brightness | visual | major | PASS | meanLum 71.42 vs ref 71.42 (bar 85%); silverFrac 0.1452 vs ref 0.1452 (bar 70%); brightFrac 0.2319 vs ref 0.2319 (bar 80%) |
| visual_color_richness | visual | major | PASS | saturated accent/color fraction 0.1494 vs ref 0.1494 (100%; bar 70%) — monochrome/grayscale scenes fail |
| visual_dark_balance | visual | major | PASS | central-crop dark pixel fraction 0.2658 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails |
| webgl_geometry_workload | visual | major | PASS | ~205568 primitives/frame across ~821 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 3.3 rAF fps) |
| webgl_draw_call_budget | visual | minor | PASS | ~821 draw calls/frame (target 150..1000; ref 821) |
| ui_dark_glass_overlay_panels | ui | major | PASS | overlay dark-glass panel=true; side-panel width 24.5% at 720p (<=30%) / 16.4% at 1080p (<=26%) (ref 23.4% single overlay @720p) |
| ui_controls_unclipped | ui | major | PASS | clipped/offscreen interactive controls: 0 at 720p, 0 at 1080p |
| ui_component_checklist_12plus | ui | major | FAIL | 0 component visibility toggles found (target-tier screenshot has ~13+; bar >=12) |
| ui_audio_control | ui | minor | FAIL | no sound/audio control found (target-tier screenshot has ENABLE SOUND) |
| ui_analog_gauge | ui | major | FAIL | no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial |
| ui_live_plots_2plus | ui | major | FAIL | 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2 |
| ui_callout_labels_3plus | ui | major | FAIL | 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...) |
| behavior_pause_resume | behavior | major | PASS | pause (PAUSE): freezes engine (diff 0.061, 0.09% px); resume: restores motion (diff 0.658, 1.23% px) |
| behavior_manual_crank | behavior | major | PASS | crank slider range 0..720 (needs 0..720); manual 90 vs 270 diff 0.356 (0.59% px), base->90 diff 0.6 (1.18% px) |
| behavior_rpm_range_8000 | behavior | major | FAIL | RPM slider range 0..4000 (SPEC requires 0..8000) |
| behavior_slowmo_and_step | behavior | minor | FAIL | slow-motion control (range: ["2","100"]) -> ok; 1-degree step control not found |
| behavior_exploded_restore | behavior | major | PASS | Exploded View effect diff 46.575 (48.39% px); restore residual 1.913 (4.36% px) vs effect 46.575 |
| behavior_xray_effect | behavior | major | PASS | X-ray effect diff 30.227 (38.78% px; needs meanAbs>=0.8 & >=1.5% px) |
| behavior_cutaway_section | behavior | major | PASS | cutaway effect diff 27.988 (30.55% px; needs meanAbs>=0.6 & >=1.0% px) |
| behavior_camera_presets | behavior | major | PASS | 5 view preset buttons found (need >=5), 5/5 non-home views visibly change the view (need >=5); home/full view coverage 86.2% (need >=50%), /centerX/ -0.002 |
| behavior_component_toggles_effect | behavior | major | FAIL | no component visibility toggles found to exercise |
| ui_display_controls | ui | major | FAIL | 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders) |
| ui_part_inspector | ui | major | PASS | clicking the engine opens a part info card (Cylinder Head - Right Bank) |
| no_runtime_errors | functional | critical | PASS | zero page/console errors |

## Measured visual metrics (initial 1280x720)

```json
{
  "ours": {
    "central": {
      "meanLum": 71.42,
      "stdLum": 66.89,
      "brightFrac": 0.2319,
      "darkFrac": 0.2658,
      "midFrac": 0.3426,
      "bright200Frac": 0.0701,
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
      "midFrac": 0.3215,
      "bright200Frac": 0.0391,
      "coverage": 0.5457,
      "brightCoverage": 0.3845,
      "silverFrac": 0.0749,
      "saturatedFrac": 0.1418,
      "edgeDensity": 0.1567,
      "clipFrac": 0.0002,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.979,
      "bboxAspect": 1.017,
      "brightBboxWidthFrac": 0.996,
      "brightBboxHeightFrac": 0.967,
      "brightBboxAspect": 1.03,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.015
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
