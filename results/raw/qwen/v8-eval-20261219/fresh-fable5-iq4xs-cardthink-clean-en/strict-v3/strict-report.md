# Strict V3 (reference-tier) report

- project: `C:\v8-eval\run-qwen4-fresh-fable5-iq4xs-cardthink-clean-20261219`
- reference: aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)
- verdict: **FAIL (critical)** — 7/48 checks pass, weighted **0.266**
- severity: critical pass 5/fail 2; major pass 2/fail 31; minor pass 0/fail 8
- categories: functional 4/6, assembly 0/9, behavior 1/10, visual 2/14, ui 0/9

## Failed checks

- **MAJOR project_tests_pass** (functional): tests skipped: external/--skip-build
- **MINOR project_tests_count** (functional): no model-authored test run available
- **MAJOR assembly_test_stand** (assembly): code evidence for test stand / dyno / chassis: stand=0, floor/grid=6 (non-comment source tokens)
- **MAJOR assembly_timing_drive** (assembly): code evidence for timing chain / sprockets / belt: 0 tokens
- **MAJOR assembly_intake_throttle** (assembly): intake/plenum tokens=0, throttle-body tokens=0
- **MAJOR assembly_exhaust_headers** (assembly): exhaust/header tokens=0
- **MINOR assembly_fasteners** (assembly): bolt/fastener/stud/nut tokens=0
- **MAJOR lighting_rig_quality** (assembly): point/spot/hemi/rect lights=1, directional=2, castShadow=1, PMREM/env=0 (needs local/hemi light + IBL env + >=6 shadow casters)
- **MINOR source_pbr_materials** (assembly): MeshStandard/Physical PBR material constructors=1
- **MINOR source_raycast_inspection** (assembly): THREE.Raycaster usage tokens=0
- **MINOR source_post_effects** (assembly): bloom/composer/emissiveIntensity tokens=0
- **CRITICAL behavior_default_autoplay** (behavior): page does not visibly animate on load: diff 0 (0.00% px) — engine starts frozen/stopped
- **MAJOR visual_studio_background** (visual): studio dark balance: darkFrac 0.2366 (ref 0.4019, target 0.25..0.62), meanLum 27.95 (<=85), midtone share 0.0425 (ref 0.3215, bar 65%), bright highlights 0.0031 (ref 0.0391)
- **CRITICAL visual_detail_density** (visual): central-crop edge density 0 vs ref 0.1676 (0%; bar 85%) — sparse geometry/detail
- **MAJOR visual_engine_framing** (visual): central engine coverage 36.2% vs ref 70.1% (bar 80%); centerOffset -0.002/-0.435
- **MAJOR visual_engine_extent** (visual): bright engine bbox 0.0% x 0.0% aspect 0 vs ref 99.6% x 96.5% aspect 1.032
- **MAJOR visual_contrast_dynamic_range** (visual): luminance std 5.39 vs ref 66.89 (bar 80%); clipFrac 0 (<=0.03)
- **MAJOR visual_metal_brightness** (visual): meanLum 27.51 vs ref 71.42 (bar 85%); silverFrac 0 vs ref 0.1452 (bar 70%); brightFrac 0 vs ref 0.2319 (bar 80%)
- **MAJOR visual_dark_balance** (visual): central-crop dark pixel fraction 0 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails
- **MAJOR visual_exposure_balance** (visual): exposure balance: central meanLum 27.51 (ref 71.42; target 80%..125% = 57.1..89.3), brightFrac 0 (ref 0.2319; target 65%..140% = 0.151..0.325), clipFrac 0 (<=0.003)
- **MAJOR visual_tonal_balance** (visual): tonal distribution: darkFrac 0 (ref 0.2658; target 78%..180% = 0.207..0.478), midFrac 0.0062 (ref 0.343; target 78%..145% = 0.268..0.497) — washed-out bright scenes lack deep shadows and smooth midtones
- **MAJOR visual_microcontrast_detail** (visual): micro-contrast/detail: localContrast 0.42 vs ref 28.4 (bar 82%), localContrastP90 0.47 vs ref 70.7 (bar 76%), strongEdge60 0 vs ref 0.087 (bar 78%), gradMean 0.15 vs ref 15.9 (bar 82%), lapMean 0.12 vs ref 13.7 (bar 80%) — low local contrast means soft/washed-out or sparse mechanical detail
- **MAJOR webgl_geometry_workload** (visual): ~2 primitives/frame across ~1 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 15.9 rAF fps)
- **MINOR webgl_draw_call_budget** (visual): ~1 draw calls/frame (target 150..1000; ref 821)
- **MAJOR ui_dark_glass_overlay_panels** (ui): overlay dark-glass panel=true; side-panel width 45.9% at 720p (<=30%) / 30.6% at 1080p (<=26%) (ref 23.4% single overlay @720p)
- **MAJOR ui_controls_unclipped** (ui): clipped/offscreen interactive controls: 5 at 720p, 0 at 1080p (e.g. 分离, Cylinders Focus, Section Mode, X-ray)
- **MAJOR ui_component_checklist_12plus** (ui): 7 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): chk-block | Engine, chk-heads | Cylind, chk-pistons | Pist, chk-conrod | Conne, chk-crankshaft | C, chk-camshafts | Ca
- **MINOR ui_audio_control** (ui): no sound/audio control found (target-tier screenshot has ENABLE SOUND)
- **MAJOR ui_analog_gauge** (ui): no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial
- **MAJOR ui_live_plots_2plus** (ui): 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2
- **MAJOR ui_callout_labels_3plus** (ui): 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...)
- **MAJOR behavior_pause_resume** (behavior): no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE
- **MAJOR behavior_manual_crank** (behavior): crank-angle slider not found
- **MINOR behavior_slowmo_and_step** (behavior): slow-motion control not found; 1-degree step control not found
- **MAJOR behavior_exploded_restore** (behavior): Exploded View effect diff 0.189 (0.26% px) — too weak (needs meanAbs>=0.8 & >=1.5% px); restore residual 0.189 (0.26% px) vs effect 0.189 [restore via same-fallback]
- **MAJOR behavior_xray_effect** (behavior): X-ray effect diff 0.001 (0.00% px; needs meanAbs>=0.8 & >=1.5% px)
- **MAJOR behavior_cutaway_section** (behavior): section-button effect diff 0.001 (0.01% px; needs meanAbs>=0.6 & >=1.0% px)
- **MAJOR behavior_camera_presets** (behavior): 0 view preset buttons found (need >=5), 0/0 non-home views visibly change the view (need >=0); home/full view coverage 36.2% (need >=50%), |centerX| -0.002
- **MAJOR behavior_component_toggles_effect** (behavior): 0/7 component toggles visibly change the engine render
- **MAJOR ui_display_controls** (ui): 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders)
- **MAJOR ui_part_inspector** (ui): clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect)

## All checks

| check | category | severity | result | detail |
| --- | --- | --- | --- | --- |
| build_ok | functional | critical | PASS | build skipped (external/--skip-build) |
| typecheck_ok | functional | critical | PASS | typecheck passed |
| project_tests_pass | functional | major | FAIL | tests skipped: external/--skip-build |
| project_tests_count | functional | minor | FAIL | no model-authored test run available |
| serve_ok | functional | critical | PASS | served at http://127.0.0.1:8151/ |
| assembly_test_stand | assembly | major | FAIL | code evidence for test stand / dyno / chassis: stand=0, floor/grid=6 (non-comment source tokens) |
| assembly_timing_drive | assembly | major | FAIL | code evidence for timing chain / sprockets / belt: 0 tokens |
| assembly_intake_throttle | assembly | major | FAIL | intake/plenum tokens=0, throttle-body tokens=0 |
| assembly_exhaust_headers | assembly | major | FAIL | exhaust/header tokens=0 |
| assembly_fasteners | assembly | minor | FAIL | bolt/fastener/stud/nut tokens=0 |
| lighting_rig_quality | assembly | major | FAIL | point/spot/hemi/rect lights=1, directional=2, castShadow=1, PMREM/env=0 (needs local/hemi light + IBL env + >=6 shadow casters) |
| source_pbr_materials | assembly | minor | FAIL | MeshStandard/Physical PBR material constructors=1 |
| source_raycast_inspection | assembly | minor | FAIL | THREE.Raycaster usage tokens=0 |
| source_post_effects | assembly | minor | FAIL | bloom/composer/emissiveIntensity tokens=0 |
| behavior_default_autoplay | behavior | critical | FAIL | page does not visibly animate on load: diff 0 (0.00% px) — engine starts frozen/stopped |
| canvas_full_bleed | visual | critical | PASS | main WebGL canvas covers 100% x 100% at 720p, 100% x 100% at 1080p (reference-tier target: full-viewport 3D scene with overlay panels) |
| visual_studio_background | visual | major | FAIL | studio dark balance: darkFrac 0.2366 (ref 0.4019, target 0.25..0.62), meanLum 27.95 (<=85), midtone share 0.0425 (ref 0.3215, bar 65%), bright highlights 0.0031 (ref 0.0391) |
| visual_detail_density | visual | critical | FAIL | central-crop edge density 0 vs ref 0.1676 (0%; bar 85%) — sparse geometry/detail |
| visual_engine_framing | visual | major | FAIL | central engine coverage 36.2% vs ref 70.1% (bar 80%); centerOffset -0.002/-0.435 |
| visual_engine_extent | visual | major | FAIL | bright engine bbox 0.0% x 0.0% aspect 0 vs ref 99.6% x 96.5% aspect 1.032 |
| visual_contrast_dynamic_range | visual | major | FAIL | luminance std 5.39 vs ref 66.89 (bar 80%); clipFrac 0 (<=0.03) |
| visual_metal_brightness | visual | major | FAIL | meanLum 27.51 vs ref 71.42 (bar 85%); silverFrac 0 vs ref 0.1452 (bar 70%); brightFrac 0 vs ref 0.2319 (bar 80%) |
| visual_color_richness | visual | major | PASS | saturated accent/color fraction 0.1434 vs ref 0.1494 (96%; target 70%..160% of ref) — monochrome scenes fail low, oversaturated toy-like color schemes fail high |
| visual_dark_balance | visual | major | FAIL | central-crop dark pixel fraction 0 (ref 0.2658; target 0.12..0.42) — flat bright backdrop or crushed black scene fails |
| visual_exposure_balance | visual | major | FAIL | exposure balance: central meanLum 27.51 (ref 71.42; target 80%..125% = 57.1..89.3), brightFrac 0 (ref 0.2319; target 65%..140% = 0.151..0.325), clipFrac 0 (<=0.003) |
| visual_tonal_balance | visual | major | FAIL | tonal distribution: darkFrac 0 (ref 0.2658; target 78%..180% = 0.207..0.478), midFrac 0.0062 (ref 0.343; target 78%..145% = 0.268..0.497) — washed-out bright scenes lack deep shadows and smooth midtones |
| visual_microcontrast_detail | visual | major | FAIL | micro-contrast/detail: localContrast 0.42 vs ref 28.4 (bar 82%), localContrastP90 0.47 vs ref 70.7 (bar 76%), strongEdge60 0 vs ref 0.087 (bar 78%), gradMean 0.15 vs ref 15.9 (bar 82%), lapMean 0.12 vs ref 13.7 (bar 80%) |
| webgl_geometry_workload | visual | major | FAIL | ~2 primitives/frame across ~1 draw calls (ref 205568/821; bar 150k primitives/frame; SwiftShader 15.9 rAF fps) |
| webgl_draw_call_budget | visual | minor | FAIL | ~1 draw calls/frame (target 150..1000; ref 821) |
| ui_dark_glass_overlay_panels | ui | major | FAIL | overlay dark-glass panel=true; side-panel width 45.9% at 720p (<=30%) / 30.6% at 1080p (<=26%) (ref 23.4% single overlay @720p) |
| ui_controls_unclipped | ui | major | FAIL | clipped/offscreen interactive controls: 5 at 720p, 0 at 1080p (e.g. 分离, Cylinders Focus, Section Mode, X-ray) |
| ui_component_checklist_12plus | ui | major | FAIL | 7 component visibility toggles found (target-tier screenshot has ~13+; bar >=12): chk-block / Engine, chk-heads / Cylind, chk-pistons / Pist, chk-conrod / Conne, chk-crankshaft / C, chk-camshafts / Ca |
| ui_audio_control | ui | minor | FAIL | no sound/audio control found (target-tier screenshot has ENABLE SOUND) |
| ui_analog_gauge | ui | major | FAIL | no live analog tach/dial gauge found (0 candidate(s)) — target-tier screenshot has an analog RPM dial |
| ui_live_plots_2plus | ui | major | FAIL | 0 live plot element(s) (0 candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2 |
| ui_callout_labels_3plus | ui | major | FAIL | 0 in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...) |
| behavior_pause_resume | behavior | major | FAIL | no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE |
| behavior_manual_crank | behavior | major | FAIL | crank-angle slider not found |
| behavior_rpm_range_8000 | behavior | major | PASS | RPM slider range 0..8000 (SPEC requires 0..8000) |
| behavior_slowmo_and_step | behavior | minor | FAIL | slow-motion control not found; 1-degree step control not found |
| behavior_exploded_restore | behavior | major | FAIL | Exploded View effect diff 0.189 (0.26% px) — too weak (needs meanAbs>=0.8 & >=1.5% px); restore residual 0.189 (0.26% px) vs effect 0.189 [restore via same-fallback] |
| behavior_xray_effect | behavior | major | FAIL | X-ray effect diff 0.001 (0.00% px; needs meanAbs>=0.8 & >=1.5% px) |
| behavior_cutaway_section | behavior | major | FAIL | section-button effect diff 0.001 (0.01% px; needs meanAbs>=0.6 & >=1.0% px) |
| behavior_camera_presets | behavior | major | FAIL | 0 view preset buttons found (need >=5), 0/0 non-home views visibly change the view (need >=0); home/full view coverage 36.2% (need >=50%), /centerX/ -0.002 |
| behavior_component_toggles_effect | behavior | major | FAIL | 0/7 component toggles visibly change the engine render |
| ui_display_controls | ui | major | FAIL | 0 display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), 0 visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders) |
| ui_part_inspector | ui | major | FAIL | clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect) |
| no_runtime_errors | functional | critical | PASS | zero page/console errors |

## Measured visual metrics (initial 1280x720)

```json
{
  "ours": {
    "central": {
      "meanLum": 27.51,
      "stdLum": 5.39,
      "brightFrac": 0,
      "darkFrac": 0,
      "midFrac": 0.0062,
      "bright200Frac": 0,
      "coverage": 0.3618,
      "brightCoverage": 0,
      "silverFrac": 0,
      "saturatedFrac": 0.1434,
      "edgeDensity": 0,
      "clipFrac": 0,
      "strongEdgeDensity": 0,
      "gradMean": 0.15,
      "lapMean": 0.12,
      "localContrast": 0.42,
      "localContrastP90": 0.47,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.408,
      "bboxAspect": 2.439,
      "brightBboxWidthFrac": 0,
      "brightBboxHeightFrac": 0,
      "brightBboxAspect": 0,
      "centerOffsetX": -0.002,
      "centerOffsetY": -0.435
    },
    "full": {
      "meanLum": 27.95,
      "stdLum": 19.45,
      "brightFrac": 0.0125,
      "darkFrac": 0.2366,
      "midFrac": 0.0425,
      "bright200Frac": 0.0031,
      "coverage": 0.2571,
      "brightCoverage": 0.0395,
      "silverFrac": 0.0033,
      "saturatedFrac": 0.1026,
      "edgeDensity": 0.0544,
      "clipFrac": 0.0006,
      "strongEdgeDensity": 0.0296,
      "gradMean": 5.01,
      "lapMean": 6.86,
      "localContrast": 7.06,
      "localContrastP90": 30.81,
      "bboxWidthFrac": 0.996,
      "bboxHeightFrac": 0.963,
      "bboxAspect": 1.035,
      "brightBboxWidthFrac": 0.944,
      "brightBboxHeightFrac": 0.915,
      "brightBboxAspect": 1.032,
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
      "centerOffsetY": 0.029,
      "midFrac": 0.343,
      "strongEdgeDensity": 0.087,
      "gradMean": 15.9,
      "lapMean": 13.7,
      "localContrast": 28.4,
      "localContrastP90": 70.7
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
      "bright200Frac": 0.0391,
      "strongEdgeDensity": 0.08,
      "gradMean": 14.5,
      "lapMean": 14.8,
      "localContrast": 22.8,
      "localContrastP90": 62.5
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
