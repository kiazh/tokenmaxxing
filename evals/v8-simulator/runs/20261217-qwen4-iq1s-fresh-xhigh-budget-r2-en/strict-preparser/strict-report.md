# Strict V8 eval diagnostics

Generated: 2026-12-17T06:10:19.741Z
Verdict: **FAIL (critical)** — weighted score 0.56, checks passed 41/70

Critical: 8 pass / 6 fail; Major: 21 / 21; Minor: 12 / 2

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 14.33 | 52.03 | 0.275 |
| silverFrac | 0.0003 | 0.2487 | 0.001 |
| brightFrac | 0.001 | 0.1304 | 0.008 |
| darkFrac | 0.7118 | 0.3497 | 2.035 |
| coverage | 0.1452 | 0.528 | 0.275 |
| edgeDensity | 0.019 | 0.1216 | 0.156 |
| saturatedFrac | 0.0195 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_manual_angle_applied** (mechanics): crank slider did not apply requested angles while stopped: 405->45, 495->135, 585->225, 675->315 [threshold: all samples match requested ±2°]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] hud_cam_half_speed** (mechanics): cam angle is not half crank speed: samples 45->23, 135->68, 225->113, 315->158, 45->203, 135->248, 225->293, 315->338 (best residual 180.0°) [threshold: cam = ±crank/2 + const mod 360, residual <= 3°]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[critical] start_resumes_motion** (motion): Start did not resume visible motion: diff 0, 0.00% px, crank 0->0 [threshold: diff>=0.3, changedFrac>=0.008, crank moves]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: ; vel values: ) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_cylinder_diagram_8** (hud): expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] [threshold: 8 tiles numbered 1-8]
- **[major] hud_diagram_updates** (hud): cylinder diagram did not update between crank 45° and 315° [threshold: state updates with crank]
- **[major] hud_stroke_states_distinct** (hud): stroke words in DOM: intake=true, compression=true, power=false, exhaust=true [threshold: all four present]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: firingCyl, pistonPos, pistonVel, tiles8 [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 크랭크축 클로즈업, 실린더 추적, 사운드 켜기/끄기, 녹음 시작/정지) [threshold: 0 clipped]
- **[major] hud_cycle_all_strokes** (mechanics): stroke-cycle gaps: only stroke categories [] observed [threshold: each cylinder shows intake/compression/power/exhaust across 720°]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 90/270 after setting 90/270, engine diff 0.035 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] visual_brightness_metal** (visual): meanLum 14.33 vs ref 52.03 (28%); silverFrac 0.0003 vs ref 0.2487 (0%); brightFrac 0.001 vs ref 0.1304 (1%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.019 vs ref 0.1216 (16%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 14.5% of central view vs ref 52.8%; centerOffset -0.052/-0.235 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 71.2% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 1/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) [threshold: >=5/6 internal toggles visible in default view]
- **[major] camera_full_view_frames_engine** (visual): full-view preset leaves engine poorly framed: coverage 2.6% (need 42%), bright bbox 78.1% x 44.0% (need 60% x 50%), centerX -0.217 [threshold: coverage>=0.42, bright bboxW>=0.60/H>=0.50, |centerX|<=0.12]
- **[major] exploded_restores_cleanly** (visual_toggle): Exploded View does not return cleanly: residual diff 1.028 vs effect 1.855 [threshold: residual <= max(0.8, 14% of effect)]
- **[major] section_effect_visible** (visual_toggle): Section View control not found [threshold: true]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: rods (found 7/8) [threshold: 8/8 found]
- **[major] visibility_toggles_effect** (visual_toggle): 4/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: crankshaft(diff 0), camshaft(diff 0), valves(diff 0) [threshold: >=7/8 with visible change]
- **[minor] ui_no_clipped_controls_720p** (layout): 17 interactive controls are below the fold at 1280x720 (분해 (Exploded View), X-ray 모드, OFF 종단 (Z plane) 횡단 (X plane), 없음 #1 #2 #3 #4 #5 #6 #7 #8, 전체 엔진 뷰); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]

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
| PASS | minor | source | source_teaching_mode | teaching/single-cylinder mode evidence found |
| PASS | major | source | project_test_files | test files: src/core/EngineKinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4194/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 14.33 vs ref 52.03 (28%); silverFrac 0.0003 vs ref 0.2487 (0%); brightFrac 0.001 vs ref 0.1304 (1%) |
| FAIL | major | visual | visual_detail_density | edge density 0.019 vs ref 0.1216 (16%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 14.5% of central view vs ref 52.8%; centerOffset -0.052/-0.235 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 70.6% / height 72.3% of central crop, aspect 0.977 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 71.2% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~162832 primitives/frame across ~538 draw calls (scene detail proxy; SwiftShader 8.6 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~538 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 크랭크축 클로즈업, 실린더 추적, 사운드 켜기/끄기, 녹음 시작/정지) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 17 interactive controls are below the fold at 1280x720 (분해 (Exploded View), X-ray 모드, OFF 종단 (Z plane) 횡단 (X plane), 없음 #1 #2 #3 #4 #5 #6 #7 #8, 전체 엔진 뷰); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found ( start=시작) |
| FAIL | critical | motion | start_resumes_motion | Start did not resume visible motion: diff 0, 0.00% px, crank 0->0 |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM 0 RPM 0 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via select |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 87 -> 502.7 deg/s (ratio 5.78x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 173.4 vs 17.1 deg/s (ratio 10.14x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: crank-slider / 크랭크축 각도 (0–720°) 442° 크랭크축 각도 (0–720°) 442° |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 90/270 after setting 90/270, engine diff 0.035 |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| FAIL | critical | mechanics | hud_manual_angle_applied | crank slider did not apply requested angles while stopped: 405->45, 495->135, 585->225, 675->315 |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| FAIL | critical | mechanics | hud_cam_half_speed | cam angle is not half crank speed: samples 45->23, 135->68, 225->113, 315->158, 45->203, 135->248, 225->293, 315->338 (best residual 180.0°) |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: ; vel values: ) |
| FAIL | major | hud | hud_cylinder_diagram_8 | expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] |
| FAIL | major | hud | hud_diagram_updates | cylinder diagram did not update between crank 45° and 315° |
| FAIL | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=false, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 5.932 (22.52% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available |
| FAIL | major | mechanics | hud_cycle_all_strokes | stroke-cycle gaps: only stroke categories [] observed |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 1.855, 6.7% px) |
| FAIL | major | visual_toggle | exploded_restores_cleanly | Exploded View does not return cleanly: residual diff 1.028 vs effect 1.855 |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 6.007, 26.0% px, restore 0.18) |
| FAIL | major | visual_toggle | section_effect_visible | Section View control not found |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 9.436/0.116) |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: rods (found 7/8) |
| FAIL | major | visual_toggle | visibility_toggles_effect | 4/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: crankshaft(diff 0), camshaft(diff 0), valves(diff 0) |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 1/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: pistons(diff 0), crankshaft(diff 0), camshaft(diff 0), valves(diff 0) |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 5.639, cylinder-head toggle diff 0.409 (distinct effects) |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 2.689) |
| PASS | major | visual_toggle | camera_presets_work | 4/4 camera presets visibly move the view |
| FAIL | major | visual | camera_full_view_frames_engine | full-view preset leaves engine poorly framed: coverage 2.6% (need 42%), bright bbox 78.1% x 44.0% (need 60% x 50%), centerX -0.217 |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 2.013) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 336 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: firingCyl, pistonPos, pistonVel, tiles8 |
