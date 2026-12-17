# Strict V8 eval diagnostics

Generated: 2026-12-17T08:32:11.746Z
Verdict: **FAIL (critical)** — weighted score 0.637, checks passed 47/70

Critical: 8 pass / 6 fail; Major: 28 / 14; Minor: 11 / 3

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 30.65 | 52.03 | 0.589 |
| silverFrac | 0.0054 | 0.2487 | 0.022 |
| brightFrac | 0.0388 | 0.1304 | 0.298 |
| darkFrac | 0.5844 | 0.3497 | 1.671 |
| coverage | 0.397 | 0.528 | 0.752 |
| edgeDensity | 0.0607 | 0.1216 | 0.499 |
| saturatedFrac | 0.0234 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] hud_manual_angle_applied** (mechanics): crank slider did not apply requested angles while stopped: 45->117, 135->207, 225->297, 315->387, 405->477, 495->567, 585->657, 675->27 [threshold: all samples match requested ±2°]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] hud_cam_half_speed** (mechanics): insufficient crank/cam samples [threshold: cam = ±crank/2 + const mod 360, residual <= 3°]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[critical] controls_start_stop_found** (motion): no start/stop control found [threshold: start or toggle control found]
- **[critical] start_resumes_motion** (motion): no Start control found after Stop [threshold: start control]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: ; vel values: ) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: cam, firingCyl, pistonPos, pistonVel [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 50.3% of width at 1280x720 (reference ~37%); free centre 312..948px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) [threshold: 0 clipped]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 198/342 after setting 90/270, engine diff 3.331 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] step_one_degree_works** (motion): 1-degree Step failed: 434 -> 651 (delta 217), button=▶ 1도 | btn-step-fwd [threshold: delta ≈ +1 deg]
- **[major] visual_brightness_metal** (visual): meanLum 30.65 vs ref 52.03 (59%); silverFrac 0.0054 vs ref 0.2487 (2%); brightFrac 0.0388 vs ref 0.1304 (30%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0607 vs ref 0.1216 (50%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 39.7% of central view vs ref 52.8%; centerOffset -0.002/0.09 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 58.4% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] camera_full_view_frames_engine** (visual): full-view preset leaves engine poorly framed: coverage 39.9% (need 42%), bright bbox 99.6% x 87.9% (need 60% x 50%), centerX -0.002 [threshold: coverage>=0.42, bright bboxW>=0.60/H>=0.50, |centerX|<=0.12]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: camshaft (found 7/8) [threshold: 8/8 found]
- **[minor] ui_no_clipped_controls_720p** (layout): 18 interactive controls are below the fold at 1280x720 (checkbox, checkbox, checkbox, checkbox, checkbox); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]

## All checks

| Result | Severity | Category | Check | Detail |
|---|---|---|---|---|
| PASS | major | source | source_modules | all 14 required component modules present |
| PASS | major | source | source_kinematics_formula | slider-crank sqrt formula and 720-degree cycle evidence found |
| PASS | critical | source | source_firing_order | firing order 1-8-4-3-6-5-7-2 evidence found |
| PASS | major | source | source_cam_half_speed | cam = crank/2 evidence found |
| PASS | major | source | source_section_clipping | geometric clipping evidence found |
| PASS | minor | source | source_pbr_shadows | PBR=true, shadows/AO=true |
| PASS | minor | source | source_optional_features | audio=true, screenshot=true, recorder=true, autoRotate=true |
| FAIL | minor | source | source_teaching_mode | teaching mode / single-cylinder mode not found |
| PASS | major | source | project_test_files | test files: tests/kinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4208/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 1.678 (3.9% px), crank 457->361 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 30.65 vs ref 52.03 (59%); silverFrac 0.0054 vs ref 0.2487 (2%); brightFrac 0.0388 vs ref 0.1304 (30%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0607 vs ref 0.1216 (50%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 39.7% of central view vs ref 52.8%; centerOffset -0.002/0.09 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 87.9% of central crop, aspect 1.133 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 58.4% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~97074 primitives/frame across ~583 draw calls (scene detail proxy; SwiftShader 4.6 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~583 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 50.3% of width at 1280x720 (reference ~37%); free centre 312..948px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 18 interactive controls are below the fold at 1280x720 (checkbox, checkbox, checkbox, checkbox, checkbox); scrollable panel may hide them |
| FAIL | critical | motion | controls_start_stop_found | no start/stop control found |
| FAIL | critical | motion | start_resumes_motion | no Start control found after Stop |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM (0–8,000) RPM (0–8,000) 1200 RPM |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 63.6 -> 210.8 deg/s (ratio 3.31x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 140.8 vs 12 deg/s (ratio 11.73x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: angle-slider / 크랭크 각도 직접 제어 (0–720°) 크랭크 각도 직접 제어 (0–720°) 0 ° ◀ 1도 ▶ 1도 0으로 리셋 |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 198/342 after setting 90/270, engine diff 3.331 |
| FAIL | major | motion | step_one_degree_works | 1-degree Step failed: 434 -> 651 (delta 217), button=▶ 1도 / btn-step-fwd |
| FAIL | critical | mechanics | hud_manual_angle_applied | crank slider did not apply requested angles while stopped: 45->117, 135->207, 225->297, 315->387, 405->477, 495->567, 585->657, 675->27 |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| FAIL | critical | mechanics | hud_cam_half_speed | insufficient crank/cam samples |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: ; vel values: ) |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (1 흡입 / 2 압축 / 3 배기 / 4 배기 / 5 폭발 / 6 폭발 / 7 압축 / 8 흡입) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 8.962 (27.36% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 24.103, 49.3% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 2.281 vs effect 24.103) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 17.422, 54.3% px, restore 1.588) |
| PASS | major | visual_toggle | section_effect_visible | Section View changes render (diff 0.848, 1.8% px, restore 1.877) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 18.28/16.312) |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: camshaft (found 7/8) |
| PASS | major | visual_toggle | visibility_toggles_effect | 7/8 component toggles produce visible canvas change (with block opacity lowered) |
| PASS | major | visual | default_view_exposes_internals | default view exposes 5/6 internal component toggles |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 7.369, cylinder-head toggle diff 5.725 (distinct effects) |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 31.15) |
| PASS | major | visual_toggle | camera_presets_work | 3/3 camera presets visibly move the view |
| FAIL | major | visual | camera_full_view_frames_engine | full-view preset leaves engine poorly framed: coverage 39.9% (need 42%), bright bbox 99.6% x 87.9% (need 60% x 50%), centerX -0.002 |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 1.724) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 223 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: cam, firingCyl, pistonPos, pistonVel |
