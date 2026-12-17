# Strict V8 eval diagnostics

Generated: 2026-12-17T12:34:35.613Z
Verdict: **FAIL (critical)** — weighted score 0.544, checks passed 38/70

Critical: 8 pass / 6 fail; Major: 22 / 21; Minor: 8 / 5

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 77.98 | 52.03 | 1.499 |
| silverFrac | 0.271 | 0.2487 | 1.09 |
| brightFrac | 0.2559 | 0.1304 | 1.962 |
| darkFrac | 0.2859 | 0.3497 | 0.818 |
| coverage | 0.7139 | 0.528 | 1.352 |
| edgeDensity | 0.0366 | 0.1216 | 0.301 |
| saturatedFrac | 0 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank null->null, RPM null [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_manual_angle_applied** (mechanics): crank slider did not apply requested angles while stopped: 45->null, 135->null, 225->null, 315->null, 405->null, 495->null, 585->null, 675->null [threshold: all samples match requested ±2°]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] hud_cam_half_speed** (mechanics): insufficient crank/cam samples [threshold: cam = ±crank/2 + const mod 360, residual <= 3°]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[critical] start_resumes_motion** (motion): Start did not resume visible motion: diff 0.68, 1.32% px, crank null->null [threshold: diff>=0.3, changedFrac>=0.008, crank moves]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] rpm_hud_reflects_slider** (hud): HUD RPM after setting 500/1500: null/null [threshold: 500±120 and 1500±200]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: ; vel values: ) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_cylinder_diagram_8** (hud): expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] [threshold: 8 tiles numbered 1-8]
- **[major] hud_diagram_updates** (hud): cylinder diagram did not update between crank 45° and 315° [threshold: state updates with crank]
- **[major] hud_stroke_states_distinct** (hud): stroke words in DOM: intake=false, compression=false, power=true, exhaust=false [threshold: all four present]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: rpm, crank, cam, firingCyl, pistonPos, pistonVel, tiles8, allStrokes [threshold: all true]
- **[major] hud_rpm_parse** (hud): RPM label/value not parseable from DOM [threshold: true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 11 interactive controls are clipped/outside the 1920x1080 viewport (e.g. X-ray 모드, Section View (단면 뷰), 전체 뷰, 정면) [threshold: 0 clipped]
- **[major] hud_cycle_all_strokes** (mechanics): stroke-cycle gaps: only stroke categories [] observed [threshold: each cylinder shows intake/compression/power/exhaust across 720°]
- **[major] rpm_speed_scaling** (motion): RPM change did not scale crank speed as expected: 500->null deg/s, 1500->null deg/s (ratio nullx), HUD RPM null/null [threshold: ratio>1.6 and high>80 deg/s]
- **[major] slowmo_speed_ratio** (motion): slow-motion ratio not working as expected at 100 RPM: 1x=null deg/s, 0.1x=null deg/s (ratio nullx); select 1x=true, 0.1x=true [threshold: 1x speed > 3x 0.1x speed]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD null/null after setting 90/270, engine diff 0.273 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] step_one_degree_works** (motion): 1-degree Step failed: null -> null (delta null), button=1° Step [threshold: delta ≈ +1 deg]
- **[major] visual_detail_density** (visual): edge density 0.0366 vs ref 0.1216 (30%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles:  [threshold: >=5/6 internal toggles visible in default view]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) [threshold: 8/8 found]
- **[major] visibility_toggles_effect** (visual_toggle): 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: none [threshold: >=7/8 with visible change]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0) [threshold: diff>=0.25]
- **[minor] ui_no_clipped_controls_720p** (layout): 18 interactive controls are below the fold at 1280x720 (ON, ON, ON, ON, ON); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_controls_present** (optional): screenshot=true, record=false, sound=true, autoRotate=true, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider not found [threshold: true]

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
| PASS | major | source | project_test_files | test files: src/core/EngineKinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4216/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank null->null, RPM null |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| PASS | major | visual | visual_brightness_metal | meanLum 77.98 vs ref 52.03 (150%); silverFrac 0.271 vs ref 0.2487 (109%); brightFrac 0.2559 vs ref 0.1304 (196%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0366 vs ref 0.1216 (30%) — model detail/edges are sparser than reference |
| PASS | major | visual | visual_engine_framing | engine coverage 71.4% of central view vs ref 52.8%; centerOffset -0.002/0.185 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 80.8% of central crop, aspect 1.232 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| PASS | major | visual | visual_not_too_dark | dark pixel fraction 28.6% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~55498 primitives/frame across ~352 draw calls (scene detail proxy; SwiftShader 8.7 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~352 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 11 interactive controls are clipped/outside the 1920x1080 viewport (e.g. X-ray 모드, Section View (단면 뷰), 전체 뷰, 정면) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 18 interactive controls are below the fold at 1280x720 (ON, ON, ON, ON, ON); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found ( start=엔진 시작) |
| FAIL | critical | motion | start_resumes_motion | Start did not resume visible motion: diff 0.68, 1.32% px, crank null->null |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: RPM (0–8,000) 엔진 정보 RPM: 3,000 RPM 크랭크 각도: 165° 캠 shaft 각도: 82° 발화 실린더: #3 발화 순서: 1→8→4→3→ |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| FAIL | major | motion | rpm_speed_scaling | RPM change did not scale crank speed as expected: 500->null deg/s, 1500->null deg/s (ratio nullx), HUD RPM null/null |
| FAIL | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: null/null |
| FAIL | major | motion | slowmo_speed_ratio | slow-motion ratio not working as expected at 100 RPM: 1x=null deg/s, 0.1x=null deg/s (ratio nullx); select 1x=true, 0.1x=true |
| PASS | major | motion | control_crank_slider_found | crank range found: 크랭크 각도 (0–720°) 엔진 정보 RPM: 0 RPM 크랭크 각도: 294° 캠 shaft 각도: 147° 발화 실린더: #5 발화 순서: 1→8→4→3→6 |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD null/null after setting 90/270, engine diff 0.273 |
| FAIL | major | motion | step_one_degree_works | 1-degree Step failed: null -> null (delta null), button=1° Step |
| FAIL | critical | mechanics | hud_manual_angle_applied | crank slider did not apply requested angles while stopped: 45->null, 135->null, 225->null, 315->null, 405->null, 495->null, 585->null, 675->null |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| FAIL | critical | mechanics | hud_cam_half_speed | insufficient crank/cam samples |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: ; vel values: ) |
| FAIL | major | hud | hud_cylinder_diagram_8 | expected 8 cylinder state tiles labelled 1-8; found 0 tiles, numbers [] |
| FAIL | major | hud | hud_diagram_updates | cylinder diagram did not update between crank 45° and 315° |
| FAIL | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=false, compression=false, power=true, exhaust=false |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 0.099 (0.08% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available |
| FAIL | major | mechanics | hud_cycle_all_strokes | stroke-cycle gaps: only stroke categories [] observed |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 24.852, 26.1% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0 vs effect 24.852) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 20.219, 27.0% px, restore 0) |
| PASS | major | visual_toggle | section_effect_visible | Section View changes render (diff 18.463, 16.7% px, restore 0) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider not found |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) |
| FAIL | major | visual_toggle | visibility_toggles_effect | 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: none |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles:  |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 0, cylinder-head toggle diff 0 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0) |
| PASS | major | visual_toggle | camera_presets_work | 5/6 camera presets visibly move the view |
| PASS | major | visual | camera_full_view_frames_engine | full-view preset frames engine: coverage 71.4%, bright bbox 99.6% x 80.8%, centerX -0.002 |
| FAIL | minor | optional | optional_controls_present | screenshot=true, record=false, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 0.261) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 154 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: rpm, crank, cam, firingCyl, pistonPos, pistonVel, tiles8, allStrokes |
| FAIL | major | hud | hud_rpm_parse | RPM label/value not parseable from DOM |
