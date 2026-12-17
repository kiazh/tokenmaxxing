# Strict V8 eval diagnostics

Generated: 2026-12-17T16:29:00.869Z
Verdict: **FAIL (critical)** — weighted score 0.559, checks passed 33/68

Critical: 11 pass / 4 fail; Major: 18 / 24; Minor: 4 / 7

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 13.84 | 52.03 | 0.266 |
| silverFrac | 0.001 | 0.2487 | 0.004 |
| brightFrac | 0.0031 | 0.1304 | 0.024 |
| darkFrac | 0.9915 | 0.3497 | 2.835 |
| coverage | 0.0079 | 0.528 | 0.015 |
| edgeDensity | 0.0148 | 0.1216 | 0.122 |
| saturatedFrac | 0.006 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] canvas_webgl** (functional): WebGL canvas present and sized [threshold: webgl + size > 200]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[critical] start_resumes_motion** (motion): Start did not resume visible motion: diff 0, 0.00% px, crank 690->640 [threshold: diff>=0.3, changedFrac>=0.008, crank moves]
- **[major] project_tests_pass** (functional): model-authored tests failed [threshold: 0]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: ; vel values: ) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_cylinder_diagram_8** (hud): expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] [threshold: 8 tiles numbered 1-8]
- **[major] hud_diagram_updates** (hud): cylinder diagram did not update between crank 45° and 315° [threshold: state updates with crank]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: pistonPos, pistonVel, tiles8 [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 50.9% of width at 1280x720 (reference ~37%); free centre 316..944px [threshold: <=45%]
- **[major] hud_cycle_all_strokes** (mechanics): stroke-cycle gaps: only stroke categories [] observed [threshold: each cylinder shows intake/compression/power/exhaust across 720°]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 90/270 after setting 90/270, engine diff 0 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] project_test_files** (source): no projects tests found [threshold: >=1]
- **[major] visual_brightness_metal** (visual): meanLum 13.84 vs ref 52.03 (27%); silverFrac 0.001 vs ref 0.2487 (0%); brightFrac 0.0031 vs ref 0.1304 (2%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0148 vs ref 0.1216 (12%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 0.8% of central view vs ref 52.8%; centerOffset 0/0.912 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_engine_extent** (visual): bright engine bbox width 73.5% / height 1.7% of central crop, aspect 44.125 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar [threshold: bright bboxW>=0.62, bright bboxH>=0.52, aspect>=0.60]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 99.2% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] webgl_geometry_detail** (visual): ~42580 primitives/frame across ~179 draw calls (scene detail proxy; SwiftShader 33.3 rAF fps) [threshold: primitives/frame >= 50000]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0), combustion(diff 0) [threshold: >=5/6 internal toggles visible in default view]
- **[major] camera_full_view_frames_engine** (visual): no full/overview camera preset control found [threshold: true]
- **[major] exploded_effect_visible** (visual_toggle): Exploded View produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.8 & changedFrac>=0.015]
- **[major] xray_effect_visible** (visual_toggle): X-ray toggle produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.6 & changedFrac>=0.012]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] visibility_toggles_effect** (visual_toggle): 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: block(diff 0), head(diff 0), pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0), combustion(diff 0) [threshold: >=7/8 with visible change]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0) [threshold: diff>=0.25]
- **[major] camera_presets_work** (visual_toggle): only 0/0 camera presets visibly changed the view (found: ) [threshold: >=3 presets with diff>=0.15]
- **[minor] ui_no_clipped_controls_720p** (layout): 6 interactive controls are below the fold at 1280x720 (Exploded View, X-ray Mode, Section View, 해제 (None) 실린더 1 실린더 2 실린더 3 실린더 4 실린더 5 실린더 6 실린더 , 전체 엔진 (Full Engine) 정면 (Front) 측면 (Side) 상단 (Top) ); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_controls_present** (optional): screenshot=false, record=false, sound=false, autoRotate=true, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] optional_auto_rotate_changes** (optional): auto-rotate produced no visible view change while stopped (diff 0) [threshold: diff>=0.15]
- **[minor] source_optional_features** (source): audio=false, screenshot=true, recorder=false, autoRotate=true [threshold: all true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider had little visual effect (diffs 0/0; X-ray may be off/ignored) [threshold: diff>=0.15]

## All checks

| Result | Severity | Category | Check | Detail |
|---|---|---|---|---|
| PASS | major | source | source_modules | all 14 required component modules present |
| PASS | major | source | source_kinematics_formula | slider-crank sqrt formula and 720-degree cycle evidence found |
| PASS | critical | source | source_firing_order | firing order 1-8-4-3-6-5-7-2 evidence found |
| PASS | major | source | source_cam_half_speed | cam = crank/2 evidence found |
| PASS | major | source | source_section_clipping | geometric clipping evidence found |
| PASS | minor | source | source_pbr_shadows | PBR=true, shadows/AO=true |
| FAIL | minor | source | source_optional_features | audio=false, screenshot=true, recorder=false, autoRotate=true |
| FAIL | minor | source | source_teaching_mode | teaching mode / single-cylinder mode not found |
| FAIL | major | source | project_test_files | no projects tests found |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| FAIL | major | functional | project_tests_pass | model-authored tests failed |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4223/ |
| FAIL | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 |
| PASS | major | hud | hud_firing_cylinder_live | firing-cylinder HUD populated in 4/4 running samples (8,8,8,8) |
| FAIL | major | visual | visual_brightness_metal | meanLum 13.84 vs ref 52.03 (27%); silverFrac 0.001 vs ref 0.2487 (0%); brightFrac 0.0031 vs ref 0.1304 (2%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0148 vs ref 0.1216 (12%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 0.8% of central view vs ref 52.8%; centerOffset 0/0.912 |
| FAIL | major | visual | visual_engine_extent | bright engine bbox width 73.5% / height 1.7% of central crop, aspect 44.125 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 99.2% vs ref 35.0% — scene is darker/emptier than reference |
| FAIL | major | visual | webgl_geometry_detail | ~42580 primitives/frame across ~179 draw calls (scene detail proxy; SwiftShader 33.3 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~179 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 50.9% of width at 1280x720 (reference ~37%); free centre 316..944px |
| PASS | major | layout | ui_no_clipped_controls_1080p | no interactive controls are clipped at 1920x1080 |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 6 interactive controls are below the fold at 1280x720 (Exploded View, X-ray Mode, Section View, 해제 (None) 실린더 1 실린더 2 실린더 3 실린더 4 실린더 5 실린더 6 실린더 , 전체 엔진 (Full Engine) 정면 (Front) 측면 (Side) 상단 (Top) ); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=정지 (Stop) start=시작 (Start)) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0, 0.00% px, crank 0->0) |
| FAIL | critical | motion | start_resumes_motion | Start did not resume visible motion: diff 0, 0.00% px, crank 690->640 |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM (0-8,000) RPM (0-8,000) 0 1000 RPM 8000 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 592.9 -> 1802.2 deg/s (ratio 3.04x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 1225.2 vs 119.1 deg/s (ratio 10.29x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: crank-angle-slider / 크랭크 각도 직접 control (0-720°) 크랭크 각도 직접 control (0-720°) 0° 484° 720° |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 90/270 after setting 90/270, engine diff 0 |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| PASS | critical | mechanics | hud_firing_order_sequence | observed sequence 8-4-3-6-5-7-2-1 (cyclic rotation of 1-8-4-3-6-5-7-2) |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 1.00°) |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: ; vel values: ) |
| FAIL | major | hud | hud_cylinder_diagram_8 | expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] |
| FAIL | major | hud | hud_diagram_updates | cylinder diagram did not update between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 4.88 (5.86% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available |
| FAIL | major | mechanics | hud_cycle_all_strokes | stroke-cycle gaps: only stroke categories [] observed |
| FAIL | major | visual_toggle | exploded_effect_visible | Exploded View produced little/no visible change (diff 0, 0.00% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0 vs effect 0) |
| FAIL | major | visual_toggle | xray_effect_visible | X-ray toggle produced little/no visible change (diff 0, 0.00% px) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0, 0.00% px) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider had little visual effect (diffs 0/0; X-ray may be off/ignored) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| FAIL | major | visual_toggle | visibility_toggles_effect | 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: block(diff 0), head(diff 0), pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0), combustion(diff 0) |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), rods(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0), combustion(diff 0) |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 0, cylinder-head toggle diff 0 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0) |
| FAIL | major | visual_toggle | camera_presets_work | only 0/0 camera presets visibly changed the view (found: ) |
| FAIL | major | visual | camera_full_view_frames_engine | no full/overview camera preset control found |
| FAIL | minor | optional | optional_controls_present | screenshot=false, record=false, sound=false, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| FAIL | minor | optional | optional_auto_rotate_changes | auto-rotate produced no visible view change while stopped (diff 0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 238 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: pistonPos, pistonVel, tiles8 |
