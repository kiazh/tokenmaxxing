# Strict V8 eval diagnostics

Generated: 2026-12-19T06:57:36.093Z
Verdict: **FAIL (critical)** — weighted score 0.373, checks passed 16/51

Critical: 6 pass / 5 fail; Major: 7 / 24; Minor: 3 / 6

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 27.51 | 52.03 | 0.529 |
| silverFrac | 0 | 0.2487 | 0 |
| brightFrac | 0 | 0.1304 | 0 |
| darkFrac | 0 | 0.3497 | 0 |
| coverage | 0.3618 | 0.528 | 0.685 |
| edgeDensity | 0 | 0.1216 | 0 |
| saturatedFrac | 0.1434 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank null->null, RPM 800 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_sampling** (mechanics): no crank slider available for sampling
- **[critical] kinematics_curve_consistent** (mechanics): extended kinematics sampling error: Error: no crank slider
- **[critical] controls_start_stop_found** (motion): no start/stop control found [threshold: start or toggle control found]
- **[critical] start_resumes_motion** (motion): no Start control found after Stop [threshold: start control]
- **[major] project_tests_pass** (functional): model-authored tests failed [threshold: 0]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: crank, firingCyl, pistonPos, pistonVel, tiles8, allStrokes [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 45.9% of width at 1280x720 (reference ~37%); free centre 274..966px [threshold: <=45%]
- **[major] control_slowmo_found** (motion): no slow-motion control for 0.1x found [threshold: 0.1x and 1x selectable]
- **[major] control_crank_slider_found** (motion): crank angle slider not found [threshold: range 0..720]
- **[major] control_crank_range_0_720** (motion): crank slider missing [threshold: min=0 and max=720]
- **[major] source_modules** (source): missing required modules: piston, connectingrod, crankshaft, camshaft, valveassembly [threshold: all 14 modules present]
- **[major] source_section_clipping** (source): no clippingPlanes/localClippingEnabled evidence; Section may only hide parts [threshold: true]
- **[major] visual_brightness_metal** (visual): meanLum 27.51 vs ref 52.03 (53%); silverFrac 0 vs ref 0.2487 (0%); brightFrac 0 vs ref 0.1304 (0%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0 vs ref 0.1216 (0%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 36.2% of central view vs ref 52.8%; centerOffset -0.002/-0.435 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_engine_extent** (visual): bright engine bbox width 0.0% / height 0.0% of central crop, aspect 0 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar [threshold: bright bboxW>=0.62, bright bboxH>=0.52, aspect>=0.60]
- **[major] webgl_geometry_detail** (visual): ~2 primitives/frame across ~1 draw calls (scene detail proxy; SwiftShader 16.6 rAF fps) [threshold: primitives/frame >= 50000]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) [threshold: >=5/6 internal toggles visible in default view]
- **[major] camera_full_view_frames_engine** (visual): no full/overview camera preset control found [threshold: true]
- **[major] exploded_effect_visible** (visual_toggle): Exploded View control not found [threshold: true]
- **[major] xray_effect_visible** (visual_toggle): X-ray toggle produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.6 & changedFrac>=0.012]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: combustion (found 7/8) [threshold: 8/8 found]
- **[major] visibility_toggles_effect** (visual_toggle): 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: block(diff 0), head(diff 0), pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) [threshold: >=7/8 with visible change]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus control with cylinder numbers 1-8 not found [threshold: diff>=0.25]
- **[major] camera_presets_work** (visual_toggle): only 0/0 camera presets visibly changed the view (found: ) [threshold: >=3 presets with diff>=0.15]
- **[minor] ui_no_clipped_controls_720p** (layout): 5 interactive controls are below the fold at 1280x720 (分离, Cylinders Focus, Section Mode, X-ray, 分离); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_controls_present** (optional): screenshot=false, record=false, sound=false, autoRotate=false, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_optional_features** (source): audio=false, screenshot=false, recorder=false, autoRotate=false [threshold: all true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider not found [threshold: true]

## All checks

| Result | Severity | Category | Check | Detail |
|---|---|---|---|---|
| FAIL | major | source | source_modules | missing required modules: piston, connectingrod, crankshaft, camshaft, valveassembly |
| PASS | major | source | source_kinematics_formula | slider-crank sqrt formula and 720-degree cycle evidence found |
| PASS | critical | source | source_firing_order | firing order 1-8-4-3-6-5-7-2 evidence found |
| PASS | major | source | source_cam_half_speed | cam = crank/2 evidence found |
| FAIL | major | source | source_section_clipping | no clippingPlanes/localClippingEnabled evidence; Section may only hide parts |
| PASS | minor | source | source_pbr_shadows | PBR=true, shadows/AO=true |
| FAIL | minor | source | source_optional_features | audio=false, screenshot=false, recorder=false, autoRotate=false |
| FAIL | minor | source | source_teaching_mode | teaching mode / single-cylinder mode not found |
| PASS | major | source | project_test_files | test files: tests/kinematics.test.ts |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| FAIL | major | functional | project_tests_pass | model-authored tests failed |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:8151/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank null->null, RPM 800 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 27.51 vs ref 52.03 (53%); silverFrac 0 vs ref 0.2487 (0%); brightFrac 0 vs ref 0.1304 (0%) |
| FAIL | major | visual | visual_detail_density | edge density 0 vs ref 0.1216 (0%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 36.2% of central view vs ref 52.8%; centerOffset -0.002/-0.435 |
| FAIL | major | visual | visual_engine_extent | bright engine bbox width 0.0% / height 0.0% of central crop, aspect 0 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| PASS | major | visual | visual_not_too_dark | dark pixel fraction 0.0% vs ref 35.0% — scene is darker/emptier than reference |
| FAIL | major | visual | webgl_geometry_detail | ~2 primitives/frame across ~1 draw calls (scene detail proxy; SwiftShader 16.6 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~1 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 45.9% of width at 1280x720 (reference ~37%); free centre 274..966px |
| PASS | major | layout | ui_no_clipped_controls_1080p | no interactive controls are clipped at 1920x1080 |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 5 interactive controls are below the fold at 1280x720 (分离, Cylinders Focus, Section Mode, X-ray, 分离); scrollable panel may hide them |
| FAIL | critical | motion | controls_start_stop_found | no start/stop control found |
| FAIL | critical | motion | start_resumes_motion | no Start control found after Stop |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM Slider: 0 - 8,000 RPM RPM Slider: 0 - 8,000 RPM |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| FAIL | major | motion | control_slowmo_found | no slow-motion control for 0.1x found |
| FAIL | major | motion | control_crank_slider_found | crank angle slider not found |
| FAIL | major | motion | control_crank_range_0_720 | crank slider missing |
| FAIL | critical | mechanics | hud_sampling | no crank slider available for sampling |
| FAIL | critical | mechanics | kinematics_curve_consistent | extended kinematics sampling error: Error: no crank slider |
| FAIL | major | visual_toggle | exploded_effect_visible | Exploded View control not found |
| FAIL | major | visual_toggle | xray_effect_visible | X-ray toggle produced little/no visible change (diff 0, 0.00% px) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0, 0.00% px) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider not found |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: combustion (found 7/8) |
| FAIL | major | visual_toggle | visibility_toggles_effect | 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: block(diff 0), head(diff 0), pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 0, cylinder-head toggle diff 0 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus control with cylinder numbers 1-8 not found |
| FAIL | major | visual_toggle | camera_presets_work | only 0/0 camera presets visibly changed the view (found: ) |
| FAIL | major | visual | camera_full_view_frames_engine | no full/overview camera preset control found |
| FAIL | minor | optional | optional_controls_present | screenshot=false, record=false, sound=false, autoRotate=false, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 41 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: crank, firingCyl, pistonPos, pistonVel, tiles8, allStrokes |
