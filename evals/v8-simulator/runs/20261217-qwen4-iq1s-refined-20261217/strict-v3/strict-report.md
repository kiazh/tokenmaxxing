# Strict V3 (reference-tier) report

- project: `C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-refined-20261217`
- reference: aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)
- verdict: **FAIL (critical)** — 22/45 checks pass, weighted **0.524**
- severity: critical pass 5/fail 2; major pass 12/fail 18; minor pass 5/fail 3
- categories: functional 5/6, assembly 3/9, behavior 9/10, visual 3/11, ui 2/9

## Failed checks

- **MINOR project_tests_count** (functional): 7 passing tests (reference-tier bar >=20; aydintb ref has 37)
- **MAJOR assembly_test_stand** (assembly): code evidence for test stand / dyno / chassis: stand=0, floor/grid=4 (non-comment source tokens)
- **MAJOR assembly_timing_drive** (assembly): code evidence for timing chain / sprockets / belt: 0 tokens
- **MAJOR assembly_intake_throttle** (assembly): intake/plenum tokens=21, throttle-body tokens=0
- **MAJOR lighting_rig_quality** (assembly): point/spot/hemi/rect lights=1, directional=4, castShadow=2, PMREM/env=6 (needs local/hemi light + IBL env + >=6 shadow casters)
- **MINOR source_raycast_inspection** (assembly): THREE.Raycaster usage tokens=0
- **MINOR source_post_effects** (assembly): bloom/composer/emissiveIntensity tokens=0
- **CRITICAL canvas_full_bleed** (visual): main WebGL canvas covers 64% x 100% at 720p, 76% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels)
- **MAJOR visual_studio_background** (visual): studio dark balance: darkFrac 0.0009 (ref 0.4019, target 0.25..0.62), meanLum 48.45 (<=85), midtone share 0.1739 (ref 0.3215), bright highlights 0.0067 (ref 0.0391)
- **CRITICAL visual_detail_density** (visual): central-crop edge density 0.1063 vs ref 0.1676 (63%; bar 85%) — sparse geometry/detail
- **MAJOR visual_engine_framing** (visual): central engine coverage 54.3% vs ref 70.1% (bar 80%); centerOffset -0.002/0.017
- **MAJOR visual_engine_extent** (visual): bright engine bbox 99.6% x 79.2% aspect 1.258 vs ref 99.6% x 96.5% aspect 1.032
- **MAJOR visual_contrast_dynamic_range** (visual): luminance std 53.18 vs ref 66.89 (bar 80%); clipFrac 0.0003 (<=0.03)
- **MAJOR visual_color_richness** (visual): saturated accent/color fraction 0.031 vs ref 0.1494 (21%; bar 70%) — monochrome/grayscale scenes fail
- **MAJOR visual_dark_balance** (visual): central-crop dark pixel fraction 0 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails
- **MAJOR ui_dark_glass_overlay_panels** (ui): overlay dark-glass panel=false; side-panel width 35.9% at 720p (<=30%) / 24.0% at 1080p (<=26%) (ref 23.4% single overlay @720p)
- **MAJOR ui_component_checklist_12plus** (ui): 8 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): opt-block | 엔진 블록, opt-heads | 실린더 헤드, opt-pistons | 피스톤, opt-rods | 커넥팅 로드, opt-crankshaft | 크, opt-camshafts | 캠축
- **MAJOR ui_analog_gauge** (ui): no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial
- **MAJOR ui_live_plots_2plus** (ui): 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2
- **MAJOR ui_callout_labels_3plus** (ui): 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...)
- **MAJOR behavior_pause_resume** (behavior): no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE
- **MAJOR ui_display_controls** (ui): 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders)
- **MAJOR ui_part_inspector** (ui): clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect)

## All checks

| check | category | severity | result | detail |
| --- | --- | --- | --- | --- |
| build_ok | functional | critical | PASS | build passed |
| typecheck_ok | functional | critical | PASS | typecheck passed |
| project_tests_pass | functional | major | PASS | model-authored tests passed (7 tests) (not independent verification) |
| project_tests_count | functional | minor | FAIL | 7 passing tests (reference-tier bar >=20; aydintb ref has 37) |
| serve_ok | functional | critical | PASS | served at http://127.0.0.1:4193/ |
| assembly_test_stand | assembly | major | FAIL | code evidence for test stand / dyno / chassis: stand=0, floor/grid=4 (non-comment source tokens) |
| assembly_timing_drive | assembly | major | FAIL | code evidence for timing chain / sprockets / belt: 0 tokens |
| assembly_intake_throttle | assembly | major | FAIL | intake/plenum tokens=21, throttle-body tokens=0 |
| assembly_exhaust_headers | assembly | major | PASS | exhaust/header tokens=19 |
| assembly_fasteners | assembly | minor | PASS | bolt/fastener/stud/nut tokens=31 |
| lighting_rig_quality | assembly | major | FAIL | point/spot/hemi/rect lights=1, directional=4, castShadow=2, PMREM/env=6 (needs local/hemi light + IBL env + >=6 shadow casters) |
| source_pbr_materials | assembly | minor | PASS | MeshStandard/Physical PBR material constructors=55 |
| source_raycast_inspection | assembly | minor | FAIL | THREE.Raycaster usage tokens=0 |
| source_post_effects | assembly | minor | FAIL | bloom/composer/emissiveIntensity tokens=0 |
| behavior_default_autoplay | behavior | critical | PASS | page visibly animates on load: diff 4.003 (11.74% px in engine crop) |
| canvas_full_bleed | visual | critical | FAIL | main WebGL canvas covers 64% x 100% at 720p, 76% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels) |
| visual_studio_background | visual | major | FAIL | studio dark balance: darkFrac 0.0009 (ref 0.4019, target 0.25..0.62), meanLum 48.45 (<=85), midtone share 0.1739 (ref 0.3215), bright highlights 0.0067 (ref 0.0391) |
| visual_detail_density | visual | critical | FAIL | central-crop edge density 0.1063 vs ref 0.1676 (63%; bar 85%) — sparse geometry/detail |
| visual_engine_framing | visual | major | FAIL | central engine coverage 54.3% vs ref 70.1% (bar 80%); centerOffset -0.002/0.017 |
| visual_engine_extent | visual | major | FAIL | bright engine bbox 99.6% x 79.2% aspect 1.258 vs ref 99.6% x 96.5% aspect 1.032 |
| visual_contrast_dynamic_range | visual | major | FAIL | luminance std 53.18 vs ref 66.89 (bar 80%); clipFrac 0.0003 (<=0.03) |
| visual_metal_brightness | visual | major | PASS | meanLum 71.16 vs ref 71.42 (bar 85%); silverFrac 0.2671 vs ref 0.1452 (bar 70%); brightFrac 0.234 vs ref 0.2319 (bar 80%) |
| visual_color_richness | visual | major | FAIL | saturated accent/color fraction 0.031 vs ref 0.1494 (21%; bar 70%) — monochrome/grayscale scenes fail |
| visual_dark_balance | visual | major | FAIL | central-crop dark pixel fraction 0 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails |
| webgl_geometry_workload | visual | major | PASS | ~187341 primitives/frame across ~614 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 3.3 rAF fps) |
| webgl_draw_call_budget | visual | minor | PASS | ~614 draw calls/frame (target 150..1000; ref 821) |
| ui_dark_glass_overlay_panels | ui | major | FAIL | overlay dark-glass panel=false; side-panel width 35.9% at 720p (<=30%) / 24.0% at 1080p (<=26%) (ref 23.4% single overlay @720p) |
| ui_controls_unclipped | ui | major | PASS | clipped/offscreen interactive controls: 0 at 720p, 0 at 1080p |
| ui_component_checklist_12plus | ui | major | FAIL | 8 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): opt-block / 엔진 블록, opt-heads / 실린더 헤드, opt-pistons / 피스톤, opt-rods / 커넥팅 로드, opt-crankshaft / 크, opt-camshafts / 캠축 |
| ui_audio_control | ui | minor | PASS | audio/sound control found (사운드 켜기/끄기) |
| ui_analog_gauge | ui | major | FAIL | no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial |
| ui_live_plots_2plus | ui | major | FAIL | 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2 |
| ui_callout_labels_3plus | ui | major | FAIL | 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...) |
| behavior_pause_resume | behavior | major | FAIL | no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE |
| behavior_manual_crank | behavior | major | PASS | crank slider range 0..720 (needs 0..720); manual 90 vs 270 diff 2.978 (9.07% px), base->90 diff 3.677 (11.15% px) |
| behavior_rpm_range_8000 | behavior | major | PASS | RPM slider range 0..8000 (SPEC requires 0..8000) |
| behavior_slowmo_and_step | behavior | minor | PASS | slow-motion control (select: ["1x (실시간)","0.5x","0.25x","0.1x"]) -> ok; 1-degree step control found |
| behavior_exploded_restore | behavior | major | PASS | Exploded View effect diff 50.295 (79.27% px); restore residual 5.218 (15.45% px) vs effect 50.295 |
| behavior_xray_effect | behavior | major | PASS | X-ray effect diff 5.834 (35.04% px; needs meanAbs>=0.8 & >=1.5% px) |
| behavior_cutaway_section | behavior | major | PASS | section-select effect diff 12.538 (24.66% px; needs meanAbs>=0.6 & >=1.0% px) |
| behavior_camera_presets | behavior | major | PASS | 6 view preset buttons found (need >=5), 5/5 non-home views visibly change the view (need >=5); home/full view coverage 52.9% (need >=50%), /centerX/ -0.002 |
| behavior_component_toggles_effect | behavior | major | PASS | 7/8 component toggles visibly change the engine render |
| ui_display_controls | ui | major | FAIL | 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders) |
| ui_part_inspector | ui | major | FAIL | clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect) |
| no_runtime_errors | functional | critical | PASS | zero page/console errors |

## Measured visual metrics (initial 1280x720)

```json
{
  "ours": {
    "central": {
      "meanLum": 71.16,
      "stdLum": 53.18,
      "brightFrac": 0.234,
      "darkFrac": 0,
      "midFrac": 0.305,
      "bright200Frac": 0.0144,
      "coverage": 0.5429,
      "brightCoverage": 0.5337,
      "silverFrac": 0.2671,
      "saturatedFrac": 0.031,
      "edgeDensity": 0.1063,
      "clipFrac": 0.0003,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.794,
      "bboxAspect": 1.255,
      "brightBboxWidthFrac": 0.996,
      "brightBboxHeightFrac": 0.792,
      "brightBboxAspect": 1.258,
      "centerOffsetX": -0.002,
      "centerOffsetY": 0.017
    },
    "full": {
      "meanLum": 48.45,
      "stdLum": 44.2,
      "brightFrac": 0.1182,
      "darkFrac": 0.0009,
      "midFrac": 0.1739,
      "bright200Frac": 0.0067,
      "coverage": 0.3506,
      "brightCoverage": 0.2799,
      "silverFrac": 0.1276,
      "saturatedFrac": 0.0449,
      "edgeDensity": 0.1362,
      "clipFrac": 0.0001,
      "bboxWidthFrac": 0.992,
      "bboxHeightFrac": 0.996,
      "bboxAspect": 0.996,
      "brightBboxWidthFrac": 0.99,
      "brightBboxHeightFrac": 0.892,
      "brightBboxAspect": 1.11,
      "centerOffsetX": -0.002,
      "centerOffsetY": -0.002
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
