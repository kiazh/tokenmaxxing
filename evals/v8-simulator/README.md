# V8 simulator eval

## What this is

This is a standing local-model coding eval built from the
[r/LocalLLM V8 simulator post](https://www.reddit.com/r/LocalLLM/comments/1ygnv4x/qwen435ba3b_mxfp8_built_a_fully_interactive_v8/).
The original author gave Qwen4-35B-A3B a detailed Korean Markdown spec and asked
for a fully interactive Three.js + TypeScript 90-degree V8 simulator built from
scratch. The spec is stored verbatim in `SPEC.md`; the evaluation contract
(`SPEC.md`, `rubric.md`, `grade.mjs`) is frozen across compared runs.

The point of this eval is to measure **the model's output**, not to edit the
generated application or relax the grader. Refinement passes must be model
turns (reasoning/feedback loops); human fixes to the generated app are not
allowed.

## Model stack evaluated

- **Model:** `Qwen4-35B-A3B` stock Unsloth `UD-IQ1_S` (mixed expert types) + SC117 P3 rank-2 LoRA.
- **Engine:** llama.cpp fork `kiazh/llama.cpp` branch `tokenmaxxing-overnight-20261212` at `f984d0e20`.
- **Host:** RX 6700 10 GB / Windows 11 / Vulkan, 250,112-token window, Frugal profile
  (moe-cache 3,072 MiB, pinned host experts, layers 10–19 full-8, calibrated top-3 elsewhere,
  DFlash2 depth 3, temperature clamp 0.2).
- **Agent harness:** OpenCode V2.4.2 `run --standalone --auto --format json`, local
  OpenAI-compatible provider at `http://127.0.0.1:8099/v1`, model output limit
  16,384 in early runs and 32,768 in fresh xhigh runs (with injected
  `reasoning_budget_tokens: 2048`).
- The eval machine has ~10 GB VRAM and streams experts; the Reddit author used
  MXFP8 on a 32 GB RTX 5090 with Basalt and reasoning effort `xhigh`, so raw
  speed is not comparable.

## Grader

`grade.mjs` builds the project (`npm run build`), runs `tsc --noEmit` and the
project's own tests, starts `vite preview`, drives headless Chrome (SwiftShader)
at 1920×1080, and records screenshots, DOM/control interactions, HUD fields,
console/page errors, and source evidence. `rubric.md` maps the spec's completion
conditions to those checks. Headless SwiftShader FPS (single digits) is a
runtime observation, not the spec's RTX 5090 target.

**The frozen grader is only a functional checklist** — its pixel thresholds are
tiny (animation `meanAbs > 0.05`, toggles `> 0.02`, camera `> 0.005`) and its
source checks are regex evidence. It does not measure visual fidelity,
default-load motion, or HUD/mechanics consistency. Companion diagnostics live
in `strict-grade.mjs` / `STRICT_RUBRIC.md`: **70 checks (v2)** covering default
animation, stop/start, RPM/slow-motion speed ratios, manual crank/step, firing
order, cam half-speed, live HUD fields and RPM display, 24-angle kinematics
curve and all-four-strokes cycle, exploded/X-ray/Section/toggle effects
(including default-view internals and head-toggle independence), camera
framing, layout at 720p/1080p, WebGL workload, and reference-frame visual
metrics (brightness, silver-metal area, bright/dark fractions, edge detail,
engine coverage, bright-core bbox extent/aspect, center offset).

Strict result on the repaired artifact under the earlier 61-check strict grader:
`runs/20261216-qwen4-iq1s-final-strict/` is **51/61 pass, 0 critical / 6 major
/ 4 minor fail, weighted 0.890, verdict FAIL (major)** despite the frozen 55/55:
visual metal/brightness only 68%/41% of reference, edge detail 68%, engine
coverage 33% vs 53%, dark pixels 63% vs 35%; side panels 52.5% of width at
1280x720 with Exploded/X-ray/Section and 13 other controls below the fold;
**HUD piston position/velocity frozen at 175.6 mm / 4.2 mm/s while stopped and
manual-cranked 45..675°**; teaching mode missing. Full table in
`STRICT_RUBRIC.md`.

## Run 1 - baseline from scratch

Command: OpenCode `run` with `SPEC.md` in `C:\v8-eval\run-qwen4-20261216`, initial
session `sesv8evalqwen420261216`, log in `results/raw/qwen/v8-eval-20261216/opencode.jsonl`
(3.4 MB), summary in `run-summary.json`.

- Ran **75.8 min / 144 tool calls** and wrote 16 TypeScript modules plus a polished
  Korean UI and HUD.
- Got stuck on its own kinematics test: **81 repetitions of the same rod-length
  diagnosis over 63.5 min** (15:54–16:57), with no further file edits to the
  geometry after the loop began. The session was killed; no final Korean report
  was emitted.
- Frozen-grader re-grade of the baseline snapshot: **52/55 boolean checks**.
  - Hard gate passed: build, typecheck, preview load, no page/console errors,
    WebGL canvas, Korean UI, HUD, RPM/crank/slow-motion controls, camera controls.
  - Failed: `project_tests_pass` (the model's own tests **4/9 failed**:
    `verifyKinematics` false; piston pin off-axis by 144.57; rod length 152.64 vs
    150; two cylinders in power phase at once), `cylinder_focus_control` and
    `cylinder_focus_changes` (no cylinder 1–8 options). Initial grader defects
    (animation timing and diagram detection) were fixed once in the frozen
    harness and both runs were re-graded with it.
- Source inspection found: bank axes in X-Y instead of Y-Z, exploded offsets
  overwritten every frame, heads/valve covers created but not added to the
  scene graph, Section View clipping not enabled, Cylinder Focus with no 1–8
  options, valves never lifting, and broken per-cylinder particle indexing.
- Artifacts: `runs/20261216-qwen4-iq1s/` (`grade.json`, `screenshots/`,
  `contact-sheet.png`, `project/` source snapshot).

## Run 1b — refinement pass (model-authored fixes only)

The first OpenCode repair session repeated one shell command 50 times without
editing a file and was killed. I switched to a targeted direct-API refinement loop:
send the model one current file + exact failing test/instruction with
`enable_thinking=true, reasoning_effort=medium/low`, apply only the model's
returned TypeScript, run `vitest` / `npm run build`, repeat. Every code change in
the repair workspace came from the model; the 16 calls and measured decode rates
are logged in `results/raw/qwen/v8-eval-20261216/refinement/refinement-log.tsv`
(raw responses alongside).

Measured outputs:

- Fixed `EngineKinematics.ts`: cylinder axes now `u_bank0=(0,+sin45,cos45)`,
  `u_bank1=(0,-sin45,cos45)` (Y-Z plane, perpendicular to crank X), constant
  rod length, slider-crank formula, English comments.
- Fixed the model-authored test file: **12/12 tests pass** (`npx vitest run`).
- Fixed `EngineBlock.ts` (Y-Z bank groups, heads/valve covers added), `main.ts`
  (per-cylinder X stations, smooth non-drifting time-based exploded view, valve
  phase), `SceneManager.ts` (`localClippingEnabled=true`), `CameraController.ts`
  (framing/views), `EngineControls.ts` (Cylinder Focus 1–8, block-opacity slider,
  Web Audio synth sound, MediaRecorder recording), `EngineHUD.ts`, and
  `CombustionEffect.ts` (per-cylinder particle systems).
- Decode speed during these 16 direct-API calls: **108.7–124.5 tok/s**
  (mean ~114 tok/s), versus the 107.5 tok/s code baseline — no tok/s regression.
- Build and typecheck pass; runtime errors 0.

### Repaired grade (same spec, frozen rubric)

`runs/20261216-qwen4-iq1s-repaired/grade.json` (screenshots, contact sheet and
source snapshot in the same directory). **All 55 boolean checks pass** on the
frozen grader. The last two model-only patches were: a SPEC §5 reference-variable
mapping comment (`source_kinematics_variables`) and time-based exploded-view
smoothing (`1 - exp(-8*dt)`) so it is frame-rate independent.

Key measured changes:

| Check | Baseline | Repaired |
|---|---|---|
| `project_tests_pass` | false (4/9 failed) | **true (12/12)** |
| `animation_changes` (resumed, RPM 8000) | false | **true** (meanAbs 1.454) |
| `exploded_changes` (paused diff) | no persistent effect | **true** (meanAbs 8.417) |
| `xray_changes` (paused diff) | partial | **true** (meanAbs 5.555) |
| `section_changes` (paused diff) | no clipping | **true** (meanAbs 7.285) |
| Cylinder Focus | only "없음" option | **8 cylinder options + tracking button** |
| `cylinder_diagram_8` | detection bug | **true** |
| Camera presets tested | 3 | **4** (incl. cylinder tracking) |

Visual state: baseline looked like dark abstract overlapping cylinders; repaired
shows a readable V-block with heads, valve covers, exploded parts, real clipping,
translucent X-ray internals, and per-cylinder colored combustion effects. It is
still a procedural low-poly model, not a photoreal engineering assembly.

### Final engine pass (repaired2)

`runs/20261216-qwen4-iq1s-repaired2/` is the final model-authored state, still
**55/55 checks** with `12/12` tests:

- Cross-plane pin map corrected to one odd/one even cylinder per pin at 90°
  phases `{45,135,225,315}`; firing-cycle angles match each cylinder's physical
  TDC; power stroke starts at ignition TDC; HUD, glow decay and valve timing use
  the same phase mapping.
- Pistons and valve assemblies rotate onto the ±45° bank axes; crankshaft pins,
  webs and counterweights placed at correct per-station radial phases; flywheel
  reduced to 100 mm radius.
- `RoomEnvironment` reflections with balanced exposure/environment intensity;
  `preserveDrawingBuffer: true` for PNG screenshots.
- `EngineBlock` rebuilt with rounded-box forms, darker layered metals, bolts,
  ribs, intake runners/manifold and exhaust manifolds.
- Paused interaction diffs on the final run: exploded **10.97**, Section
  **6.84**, X-ray **2.52**; 4 camera presets including cylinder tracking.
- Refinement calls in this pass ran at 111.7–126.5 tok/s, all model-authored;
  logs updated in `results/raw/qwen/v8-eval-20261216/refinement/`.

### Upright final pass (repaired3)

`runs/20261216-qwen4-iq1s-repaired3/` is the final upright-rendered state, also
**55/55 checks**, `12/12` tests:

- Rotated EngineAssembly `-90°` about X so physical +Z maps to Three.js world
  +Y: the V now stands upright with banks left/right, oil pan below, flywheel
  on the crank X axis; camera presets/cylinder tracking updated to world coords.
- Fixed floating head/valve-cover bolts (they were children of head/cover meshes
  but used absolute bank-local y values ~460–517 mm; now local to parents).
- Paused diffs: exploded 10.9, Section 6.8, X-ray 2.5; 4 camera presets.
- Model-authored refinement calls 33–36 ran at 116.5–129.2 tok/s; snapshot in
  `runs/20261216-qwen4-iq1s-repaired3/project/`.

### Default-running showcase pass (final)

`runs/20261216-qwen4-iq1s-final/` is the final frozen-grader state, still
**55/55 checks**, `12/12` tests:

- Default page auto-runs at **1200 RPM, 0.1× slow motion**; Start forces idle RPM
  if zero; Stop freezes at the current angle instead of snapping to 0; manual
  crank slider and frame/degree Step update immediately; combustion particles
  freeze when stopped.
- Default view has **X-ray on at 35% block opacity**, opaque bores hidden so
  internals are visible; X-ray toggle off returns opaque block.
- Upgraded detailed internals: forged pistons with valve reliefs/rings/skirt/pin,
  I-beam connecting rods at true 150 mm center distance, eccentric cam lobes +
  journals + toothed timing gears, helical valve springs/retainers/lifters,
  bright steel materials.
- Frozen grader now records initial-load `animation_changes` true (meanAbs
  3.031, textChanged true); paused diffs exploded 7.61, X-ray 4.44, Section
  1.83; Cylinder Focus 19.13; 12/12 tests, zero runtime errors.
- **Reasoning effort control fixed:** server/template supports low/medium/high/
  xhigh; the launcher default remaining off only for the 112 tok/s code profile.
  `run-opencode.ps1` now has `-ReasoningEffort xhigh` and injects provider
  `body.chat_template_kwargs = {enable_thinking: true, reasoning_effort: xhigh}`
  with 16,384 output limit; direct API calls can opt in the same way.
- Remaining gap to the Reddit reference: reference used MXFP8 8-bit experts +
  Basalt + xhigh on a 32 GB RTX 5090 (~312 tok/s), versus our IQ1_S 1.56 bpw
  streaming stack (~112 tok/s); visual fidelity improved substantially but is
  still procedural geometry, not the reference's photoreal render.

## Quant route (iso-tok/s) — candidate built and rejected

Quant layout audit (read-only, both shards parsed):

- 80.8% of file bytes is the BF16 PLE table; routed experts are 7,056 MiB across
  blk.0–39: blk.0–23 gate/up IQ1_S + down IQ2_XXS; blk.24–31 gate/up IQ1_M + down
  IQ2_XXS; blk.32–39 gate/up IQ2_XXS + down IQ2_XS; blk.40 (MTP) is Q4_K 432 MiB
  and is unused by the default DFlash2 path while still pinned to Vulkan.
- Candidate `tools/qwen4-rx6700-dense.types`: shrink unused blk.40 MTP experts
  Q4_K→Q2_K (−180 MiB), raise every-token shared experts Q5_K→Q6_K (+15.94 MiB)
  and 15 GDN `attn_qkv_gate` tensors Q4_K→Q5_K (+45 MiB). Net **−119.06 MiB**,
  routed-expert bytes and active bytes/token unchanged. Quantize dry-run:
  `48234.12 MiB` (7.1770 BPW), output 50,588,147,776 bytes.
- **Same-session A/B (4 prompts + extended code gate seeds 51–54 per arm; same
  Frugal command line via `IQ1_S` hardlink aliases):**

| Arm | Duration code tok/s | Limiter code | Lighthouse story | Extended gate |
|---|---:|---:|---:|---:|
| A stock UD-IQ1_S | **107.19** mean (103.03/111.34) | **109.91** | **62.32** | **28/32** (7/8 each seed) |
| B exact-layout BF16 rebuild | 103.13 (100.30/105.97) | 101.12 | 52.06 | 15/32 |
| C dense candidate | 98.89 (96.34/101.44) | 96.84 | 57.67 | 16/32 |

- Candidate C is **rejected**: duration code −7.7%, limiter −11.9%, story −7.5%
  vs stock; acceptance dropped (duration 335/490 vs 274/366; limiter 267/394
  vs 220/279), and the code gate collapsed to 16/32. The exact-layout BF16
  rebuild control B also lost quality (15/32), so the dominant cause is the
  BF16-source rebuild path (missing imatrix coverage for `output.weight`,
  `token_embd.weight`, `output_hc_*` and blk.40 tensors, plus the quantize
  binary logged build 318 vs build 456 for the earlier custom build), not the
  dense reallocation itself.
- The first A/B attempt was discarded after the launcher misclassified custom
  paths (no `IQ1_S` in path → CPU-expert/default profile, ~20 tok/s) and seeds
  were parsed as one string; archived in
  `results/raw/qwen/quant-dense-ab-20261216-invalid-profile/`.
- Output-head splice test: I copied stock's imatrix-quantized `output.weight`
  (identical Q4_K shape/size) into the dense candidate, verified the SHA, and
  reran seeds 51–52. Result: 5/8 and 4/8 (9/16 vs 8/16 before splice, still far
  below stock's 14/16). So missing output-head imatrix is not the dominant
  cause, and the candidate tensor was restored afterward. Speed on the splice
  run was noisy (duration 93.3/102.6, limiter 109.4, story 60.5).
- Next quant approach if resumed: regenerate a complete imatrix over all 912
  tensors on the BF16 source and use the newer quantizer build 456
  (`llama-fuse/build-vulkan/bin/llama-quantize.exe`), with stock-vs-rebuild
  quality gates before any dense reallocation. Stock remains the shipping quant.
- Artifacts: `results/raw/qwen/quant-dense-ab-20261216/` (`status.json`,
  `code-*.tsv`, server logs), `results/raw/qwen/rx6700-dense-20261216.log`,
  `tools/qwen4-rx6700-dense.types`, `tools/qwen-quant-dense-ab.ps1`.

## Reference video observations

The reddit reference video is `C:\Users\kiash\Downloads\m2-res_926p.mp4`
(1922x926, 74.97 s, 240 FPS shown in its HUD). Extracted frames are archived in
`reference-video/` (`reference-contact-sheet.png`, `reference-21.1s.png`,
`reference-21.1s-right-panel.png`).

What the reference actually shows:

- **Layout:** top bar with V8 badge, Korean title/subtitle, and four top-right
  HUD cards (RPM, crank angle, ignition cylinder, FPS). Left panel: engine specs,
  8-cylinder stroke diagram, live info (crank/cam/firing cylinder/piston
  position/velocity/intake and exhaust valve lift). Right panel: start/stop,
  RPM slider, segmented slow-motion buttons, crank slider with +/-1 deg and
  +/-0.1 deg buttons, rotation direction, 9 display-option checkboxes,
  block/cover opacity slider (35%), X-ray toggle, Section toggle, Exploded
  toggle, Cylinder Focus 1-8 buttons, and teaching mode.
- **Render:** large, centered, close-up engine filling most of the viewport;
  bright silver pistons with 3 ring grooves; translucent gray block/bores;
  red translucent valve covers; visible camshafts with lobes, valve springs,
  valves, crankshaft journals/counterweights, toothed timing gear, bolted
  flywheel, intake/exhaust runners and engine mounts; studio floor shadow and
  soft metal reflections. The camera slowly orbits the engine over the 75 s.
- **Animation/effects:** continuous running motion, translucent colored
  cylinder fills (blue intake/yellow compression/red-orange power/gray exhaust),
  per-cylinder combustion glow and spark particles, live HUD updates.
- **Gap vs our repaired artifact:** our 55/55 app animates on load and controls
  work, but the engine is much smaller/off-center, a huge flat gray flywheel
  dominates, bore/piston rendering shows dense ring moire, valve springs read as
  wireframes, the block is far darker/boxier, there is no top-right HUD card bar
  or teaching mode/valve-lift readouts, and the right panel overflows at
  1280x720. The frozen grader checks presence/interaction, not this visual bar.

## Fresh-run protocol

Each model-stack or prompt change must be evaluated as a **fresh from-scratch
run**: a new empty workspace that receives only `SPEC.md` (and the OpenCode
config), never edits applied to a previous run's output. Iterative repairs in the
same workspace are a separate refinement track and are not a fresh benchmark
score.

### Run 2 - fresh from scratch, English SPEC, reasoning xhigh (failed x2)

- Workdirs: `C:\v8-eval\run-qwen4-fresh-xhigh-20261216` and
  `C:\v8-eval\run-qwen4-fresh-xhigh2-20261216` (both created clean; only
  `SPEC.md` + `opencode.json` before the run).
- Prompt: `SPEC.en.md` (faithful English translation; original Korean `SPEC.md`
  remains frozen and unchanged). It preserves the Korean-UI, Korean final
  report, and all technical requirements.
- Harness: `run-opencode.ps1` with `-ReasoningEffort xhigh -SpecPath
  .../SPEC.en.md`; provider body verified through a local capture proxy to send
  `chat_template_kwargs: {enable_thinking: true, reasoning_effort: "xhigh"}`.
- **Attempt 2a (output limit 16,384, `fresh-xhigh-en`):** OpenCode exited 1
  after 685 s (16 steps, 71,782 output tokens). It scaffolded `index.html`,
  `package.json`, `tsconfig.json`, `vite.config.ts`, installed deps, but never
  wrote `src/`. Four steps hit `reason=length` at 16,384 output tokens; the
  final error was `output-limit: Response still truncated after two output
  token limit continuations`. xhigh reasoning consumed the entire output budget
  for tool steps.
- **Attempt 2b (output limit 65,536, `fresh-xhigh-en-2`):** after the one
  initial `read SPEC.md` step, the next step ran **11 minutes** (20:42:16 →
  20:53:16) and produced exactly 65,536 output tokens with **no text and no
  tool call** (`reason=length`); the following step also started generating
  without returning. Killed after 1,048 s to avoid burning the 4 h timeout. No
  project files were created.
- Conclusion so far: `xhigh` with OpenCode + UD-IQ1_S + this llama.cpp template
  is not a usable agentic setting on this stack at either 16k or 65k output
  caps — reasoning runs away and truncates before any action. Next fresh attempt
  should use a lower reasoning effort (medium/high) with a bounded output cap,
  or a harness that separates/caps reasoning tokens. xhigh remains verified at
  the API level for short prompts only.
- Raw logs: `results/raw/qwen/v8-eval-20261216/fresh-xhigh-en/` and
  `fresh-xhigh-en-2/` (`opencode.jsonl`, `watchdog.log`, `run-driver.log`).
### Run 3 - fresh from scratch, English SPEC, reasoning medium (completed, dud)

`reasoning_effort=medium`, output limit 32,768, timeout 180 min, clean workspace
`C:\v8-eval\run-qwen4-fresh-medium-20261216`, session
`sesv8evalqwen4freshmedium20261216`, raw log
`results/raw/qwen/v8-eval-20261216/fresh-medium-en/opencode.jsonl`
(883 KB, 121 steps, 78k output tokens, ~17 min; emitted final report at
21:18:36 then stayed in `background_wait` on its dev server; runner killed).

Result on frozen + strict graders:

- **Frozen: 25/55** (`runs/20261216-qwen4-iq1s-fresh-medium-en/grade.json`).
  Build, typecheck, project tests (18/18), serve, WebGL, Korean UI, HUD RPM/crank/
  firing order/FPS, 8-cylinder diagram, source architecture/kinematics and
  firing order passed. **30 checks failed**: screenshots_valid,
  animation_changes, rpm/crank/slow-motion controls, all visibility toggles,
  exploded/X-ray/Section, cylinder focus, camera presets, HUD cam/firing
  cylinder/strokes/piston position/velocity/live update, all optional controls.
- **Strict: 19/43 pass, 6 critical / 14 major / 6 minor fail, weighted 0.491,
  FAIL (critical)** (`.../strict/strict-grade.json`).
- **Root cause found by inspection:** the model wrote `PanelBuilder.ts` but
  never called it from `main.ts`; the DOM has empty `#info-panel-body` and
  `#control-panel-body` placeholders, so zero controls exist. The engine
  defaults to RPM 0/stopped (no load animation). Its own runtime verification
  saw the engine rotate (it bypassed the missing UI) and declared success.
  Visuals are also dark/sparse: meanLum 22.84 vs reference 52.03 (44%),
  silver/metal fraction 0.0369 vs 0.2487 (15%), engine coverage 15.4% vs 52.8%,
  dark pixels 82.2% vs 35.0%. Sound, recording, teaching mode missing.
- Snapshot in `runs/20261216-qwen4-iq1s-fresh-medium-en/project/`.

## Run 4 - fresh xhigh with explicit reasoning budget

The xhigh failures were a harness/output-budget problem: the model spent the
whole completion budget inside hidden reasoning. This llama.cpp build supports
`--reasoning-budget N` and request-level `reasoning_budget_tokens` /
`thinking_budget_tokens`. Verified directly on the live server: xhigh with
`reasoning_budget_tokens: 8` cut reasoning to 14 chars and still answered
`391` correctly (49 tokens, 0.53 s).

- `run-opencode.ps1` gained `-ReasoningBudget` (injects
  `reasoning_budget_tokens` into the provider `body`; verified generated JSON).
- Clean workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-20261216`, session
  `sesv8evalqwen4freshxhighbudget20261216`, `-ReasoningEffort xhigh
  -ReasoningBudget 2048 -OutputLimit 32768`, English SPEC, raw log
  `results/raw/qwen/v8-eval-20261216/fresh-xhigh-budget-en/`.

### Run 4 result (xhigh + 2,048-token reasoning budget, top-3 routing, SC117 LoRA)

- Session ran 22:07-22:46 local (97 steps, 198k output tokens, no reasoning
  runaway). At 22:44 it read its own PNG screenshot; OpenCode tried to send the
  image to the text-only local server (`image input is not supported`), retried
  11 times and then sat in `background_wait` on its vite dev server; the
  evaluator killed it. Harness config now declares
  `capabilities.input = ["text"]` (and `-ReasoningBudget` injects
  `reasoning_budget_tokens`) so future sessions cannot hit that trap.
- **Frozen gate: 51/55** (`runs/20261216-qwen4-iq1s-fresh-xhigh-budget-en/grade.json`),
  build/typecheck/serve/tests(21/21)/all controls pass. Failures:
  `hud_firing_cylinder` (app's `getFiringCylinder()` only returns an ID inside a
  ±5° ignition window, so HUD shows `-` almost always — real bug),
  `hud_stroke_states` (app uses `흡입` for intake; frozen regex only accepts
  `흡기`/`intake`), and `hud_piston_position` / `hud_piston_velocity` (app
  shows per-cylinder telemetry in m and m/s instead of one labelled mm field).
- **Strict: 49/61 pass, 1 critical / 9 major / 2 minor fail, weighted 0.829,
  FAIL (critical)**. After fixing strict-grader issues (single-button
  start/stop toggle, record/staged-disassembly button confusion, slow-motion
  select confusion, mixed Korean/English HUD labels, revolution-period aliasing
  in motion tests, non-cumulative timing waits), remaining failures are real:
  - visual: meanLum 29.4 vs ref 52.0 (57%), silver/metal fraction 0.0036 vs
    0.2487 (1%), edge density 45% of ref, engine coverage 29.7% vs 52.8%,
    dark pixels 57.9% vs 35.0% — the engine is a huge dark box with very little
    bright metal;
  - **Section View does nothing**: `renderer.localClippingEnabled` is never set,
    so `clippingPlanes` are ignored (strict diff 0; frozen passed only because
    the engine was moving during its diff);
  - **cylinder-head visibility toggle hides the whole block** (`case 'heads'`
    sets `block.group.visible`);
  - camshaft/combustion visibility toggles have near-zero visual effect in the
    default view; layout: panels 50% width, 4 controls clipped at 1080p, 17
    controls below fold at 720p;
  - firing-cylinder HUD indicator is `-` (critical), no firing-order sequence.
- Passing strict checks: default autoplay, stop freeze, start resume, RPM
  scaling 3.02×, slow-motion ratio 9.81×, manual crank 90→270 (diff 2.20) and
  1° step, 8-angle HUD sampling, cam = crank/2 residual 0.00°, 8 per-cylinder
  telemetry rows updating, exploded view + restore, opacity, focus, camera
  presets, optional sound/record/screenshot/auto-rotate, zero runtime errors.
- Snapshot: `runs/20261216-qwen4-iq1s-fresh-xhigh-budget-en/project/`.
- Observation: reddit config also says "after some refinement"; this run is a
  pure one-shot fresh generation (plus self-verification), not refinement.

### Run 5 result - fresh xhigh + budget, full top-8 routing

Server restarted with `-Frugal -TopR 0` (trained full-8 experts; no
`expert_used_count=3` override, no norm-cal) + SC117 LoRA. Clean workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-top8-20261216`, session
`sesv8evalqwen4freshxhighbudgettop820261216`, `-ReasoningEffort xhigh
-ReasoningBudget 2048 -OutputLimit 32768`, English SPEC, raw log
`results/raw/qwen/v8-eval-20261216/fresh-xhigh-budget-top8-en/`. Ran
23:01-23:43 local (167 steps, 159k output tokens, 15/15 own tests, build pass),
then sat in `background_wait` on its dev server and was killed by the evaluator
at 23:47.

- **Frozen gate: 49/55** (`runs/20261216-qwen4-iq1s-fresh-xhigh-budget-top8-en/grade.json`).
  Failures: `exploded_control/changes` and `section_control/changes` (app labels
  them `폭발도` and `섹션 뷰`; strict synonym matching shows both actually
  work), `hud_firing_cylinder` (label `발화 실린더` not in frozen regex),
  `source_kinematics_variables` (missing named reference variables).
- **Strict (70-check v2): 52/70 pass, 3 critical / 12 major / 3 minor,
  weighted 0.750, FAIL (critical)**. Real failures:
  - **Default page is stopped**: RPM 800, crank 0, Start button visible, no
    load animation (strict `default_autoplay_visible` fail; spec says engine
    rotates at constant speed by default).
  - **Visual**: meanLum 21.6 vs 52.0 (41%); silver/metal 0.0051 vs 0.2487
    (2%); bright pixels 20% of ref; edge density 31% of ref; coverage 14.3% vs
    52.8%; dark pixels 75.8% vs 35.0%; **bright engine bbox 50.2% x 58.5%,
    aspect 0.858** vs ref 99% x 79% (1.253) — the screenshot's narrow vertical
    tower is now explicitly caught by `visual_engine_extent`. Full-view camera
    preset does not fix framing (coverage 12.9%).
  - **HUD RPM bug**: after setting 500/1500 RPM at 0.1x slow motion the HUD
    shows **50/150** — app displays `rpm * slowMotion` instead of RPM.
  - **Firing sequence wrong**: sampled firing cylinder sequence
    `1-4-3-3-5-5-2-1` (duplicates/missing), not a cyclic rotation of
    1-8-4-3-6-5-7-2.
  - **Kinematics velocity inconsistency**: 24-angle position/velocity curve
    correlation is 0.00-0.16 for all 8 cylinders (displayed velocity lacks
    correct sign/magnitude relation to position derivative).
  - **Default view hides internals**: only 2/6 internal toggles visibly change
    the opaque default view (rods/camshaft/valves/combustion hidden); Cylinder
    Focus 3 diff only 0.025.
  - Layout: panels 56% width, 5 controls clipped at 1080p, 13 below fold at 720p.
  - Passing: exploded view + restore, Section View (functional despite label),
    X-ray, 8/8 visibility toggles present and >=7/8 effective with opacity
    lowered, camera presets, sound/record/screenshot/auto-rotate, 15/15
    tests, zero runtime errors, firing-cylinder HUD populated, RPM scaling,
    slow-motion ratio, manual crank, 1° step, cam half-speed, 8-cylinder
    telemetry live.
- Snapshot: `runs/20261216-qwen4-iq1s-fresh-xhigh-budget-top8-en/project/`.

### Run 6 result - fresh xhigh + budget, Multilingual Fix v3.2 LoRA (aborted)

Server restarted with the Reddit stack's Multilingual Fix v3.2 LoRA
(`E:\models-ablit\stock\qwen4-35b-a3b-multilingual-fix-v32.gguf`, output-layer
only, 18.5 MB) on the calibrated top-3 hybrid profile (`expert_used_count=3`
elsewhere, layers 10-19 full-8, `--moe-norm-cal`). Clean workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf-20261216`, session
`sesv8evalqwen4freshxhighbudgetmlf20261216`, same xhigh + 2,048 budget +
32,768 output limit and English SPEC, raw log
`results/raw/qwen/v8-eval-20261216/fresh-xhigh-budget-mlf-en/`.

- Degenerated at step 51 (676 s, 56k output tokens): after writing
  `EngineSpec`, `EngineKinematics`, `FourStrokeCycle` and `EngineSimulation`,
  a `write` call emitted raw `</think><tool_call>` markup inside the `path`
  argument, truncating it to `src\utils\M` and creating an 11-byte file `M`.
  The model then repeated the same `New-Item` directory-creation shell call
  and "I keep making repeated errors with this path" text; the repeat-loop
  watchdog killed it (`LOOP DETECTED max_text=20 max_tool=19`).
- No build, no app, not graded; workspace has 4 core files + corrupt
  `src/utils/M`. Verdict: full-strength output-layer LoRA breaks tool-call
  formatting on this stack; not usable for fresh runs as-is. Follow-ups:
  partial LoRA scale or combined adapters (`qwen-serve.ps1` now exposes
  `-ExtraLora` and `-LoraScaled` for this, config-only tested; `-LoraScaled`
  needs a relative path without `:`).

### Run 7 result - fresh xhigh + budget, SC117 P3 + top-3 hybrid

Reverted to the best-known configuration (stock UD-IQ1_S + SC117 P3 rank-2
LoRA, Frugal top-3 hybrid routing, `--moe-norm-cal`) for a second clean sample
against the 70-check strict v2 grader. Clean workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-20261217`, session
`sesv8evalqwen4freshxhighbudgetr220261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-r2-en/`, same xhigh +
2,048 reasoning budget + 32,768 output limit + English SPEC. Launched 00:17
local; ran 128 steps / 211.8k output tokens / 49.4 min. The app built and
passed its own browser verification (`shots/`), then the model entered a late
REPORT.md rewrite loop (8 identical "The report still has Chinese characters
mixed in" turns, 10 writes of REPORT.md; the only remaining Chinese was `数值`
in one line). The repeat watchdog killed it at 01:06 (`LOOP DETECTED
max_text=8 max_tool=10`); the app was already complete and was graded.

- **Frozen gate: 51/55** (`grade.json`). Failures: `animation_changes` (default
  RPM 0 / stopped), `section_control/changes` (Section is a select; frozen gate
  only clicks buttons), `hud_firing_cylinder` (row label is `현재 firing
  실린더`, mixed English, frozen regex misses it).
- **Strict v2 (70 checks, full build): 49/70 pass, 5 critical / 15 major /
  1 minor fail, weighted 0.667, FAIL (critical)**. Real defects:
  - Default stopped (`rpm=0`, `running=false`; Start toggle leaves RPM 0) →
    default autoplay, start-resume, firing-cylinder live all fail.
  - HUD crank wraps at 360° (`%360`) so slider 405/495/585/675 show 45/135/225/
    315; cam mechanics itself is correct once crank is unwrapped.
  - Piston velocity is gated to 0 when stopped; sampling crank angles gives
    zero velocity, correlation 0.00.
  - Visuals near black: meanLum 14.3 vs 52.0, silver 0.03% vs 24.9%, bright
    0.1% vs 13.0%, dark 71.2% vs 35.0%, coverage 14.5% vs 52.8%, edge 0.019 vs
    0.1216; bright bbox 70.6% × 72.3% (aspect 0.977); full-view preset coverage
    17.1% (need 42%).
  - Default block is opaque at 100%; only 1/6 internal toggles visible; with
    opacity lowered 5/8 toggles change pixels (crankshaft/camshaft/valves 0 diff
    in the dark render).
  - Section select changes only a toast (renderer.localClippingEnabled never
    set; diff 0.16 / 0.19% px).
  - Layout: panels 51.6% width at 1280×720; 9 controls clipped at 1080p, 17
    below fold at 720p.
  - Exploded restore residual diff 0.935 vs effect 1.688.
  - Language/typos in UI: `点火 순서`, `현재 firing 실린더`, `피스톤 위치
    (#1)],`, `연킹 로드`, `섀션 뷰`.
  - Passing: build/typecheck/tests, WebGL, RPM/slow-mo scaling, HUD cam
    half-speed, piston fields/diagram/strokes, exploded effect, X-ray, opacity,
    8/8 visibility toggles present/functional in exposed view, head toggle
    independence, focus, camera presets, optional sound/record/screenshot/
    auto-rotate/teaching, zero runtime errors.
- **Strict grader parser fixes after Run 7** (false negatives removed without
  loosening thresholds): accept `firing` in Korean firing label, `(#1)`
  suffix/punctuation in piston labels, `#1` cylinder tiles, `연소/동력` power
  stroke word, Section `<select>` controls (off/non-off options), `섀션` typo
  synonym, rods label/id, teaching `<select>` with cylinder options, unwrap
  0–360 HUD crank for the `hud_cam_half_speed` relation (display wrap is still
  failed separately by `hud_manual_angle_applied`), and wait 2.2 s for camera
  transitions. Pre-fix strict output kept in `strict-preparser/`.
- Snapshot: `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-r2-en/project/`.
- Re-graded under the final strict grader (after parser/state fixes): same
  **49/70 pass, 5 critical / 15 major / 1 minor fail, 0.667** summary.

Also downloaded the Reddit stack's LoRA to `E:\models-ablit\stock\qwen4-35b-a3b-multilingual-fix-v32.gguf`
(18.5 MB, LPFchan Multilingual Fix v3.2). It fixes exactly the Korean/English
mixing seen in fresh output (`캠shaft 각도`, `점화 cylinder`). Fresh A/B outcomes: full top-8 routing (Run 5) was slower and scored worse
(49/55 frozen, 52/70 strict v2); full-strength Multilingual Fix v3.2 LoRA
(Run 6) broke tool-call formatting and sent the run into a repeat loop
(aborted, ungraded). Run 7 repeats the best-known SC117 + top-3 hybrid config
as a second clean sample; possible next levers are a lower MLF LoRA scale or
combined adapters (launcher now exposes `-ExtraLora` / `-LoraScaled`, config-
only tested) and a clean complete-imatrix quant rebuild.

### Refinement track - model-authored repair of the Run 7 app (not a fresh score)

Separate from the fresh benchmark, a copy of the Run 7 workspace
(`C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-refined-20261217`) was repaired by
model-authored direct-API turns (no hand edits; 17 file rewrites + 1 JSON
compile-fix repair, ~97–110 tok/s, raw prompts/responses in
`results/raw/qwen/v8-eval-20261217/refinement/`). The fresh Run 7 snapshot and
scores above remain untouched.

- **Result: frozen 55/55, strict v2 71/71 (weighted 1.000, PASS).**
- Round 1: auto-run defaults (RPM 1200, 0.1×, running), Start idle-RPM fix,
  always-on firing cylinder/order, 0–720° crank HUD, nominal piston velocity,
  clean Korean labels (removed `点火`, `현재 firing 실린더`, `연킹 로드`, `피스톤
  위치 (#1)],`), Section button + `renderer.localClippingEnabled` + clipping
  on all parts, default 20–35% cutaway, RoomEnvironment studio lighting and
  slate backdrop, compact 220/240px panels (35.9% width, 0 clipped controls at
  720p and 1080p), shorter camera transition/tighter full view, toast-timer and
  X-ray opacity fixes.
- Round 2–3: higher-contrast studio lighting and two EngineBlock detail passes
  (bolts/nuts, cooling fins, gaskets/seams, accessory drive/pulleys, intake
  runners, fuel rail/injectors, ignition harness, mounts/filter, exhaust
  flanges); with the spatial fixes below edge density rose 0.039 → 0.070 →
  0.083 → 0.106; fixed exploded-view base positions so offsets no longer
  accumulate; fixed the real spatial bugs that
  collapsed internals: positioned camshafts at each bank's valve-cover center
  and all 16 valves along cylinder axes in the heads, and changed
  `pinSpacingZ` in `main.ts` from `0.0` to `0.10` so throws/pistons/rods/valves
  spread across z = −0.15..0.15 instead of all sitting at z = 0.
- Final refined metrics: meanLum 71.2 vs ref 52.0, silverFrac 0.267 vs 0.249,
  brightFrac 0.234 vs 0.130, edgeDensity 0.1063 vs 0.1216 (87%), coverage
  0.543, bright bbox 99.6% × 79.2% (aspect 1.258), WebGL ~187k primitives / 614
  draw calls per frame, 0 clipped controls at 1280×720 and 1920×1080, exploded
  restore residual 0.742 vs effect 36.2, zero runtime errors.
- Refined snapshot: `runs/20261217-qwen4-iq1s-refined-20261217/project/`.
  Strict grader fixes discovered during this track are documented in
  `STRICT_RUBRIC.md` (grid panel detection, same-control exploded restore,
  default visibility before state mutation, opacity ranges/restore, toast
  settle before stop-freeze diff, 2.2 s camera wait, debug screenshot).

### Run 8 result - fresh xhigh + budget, SC117 + Multilingual Fix v3.2 at scale 0.5

Server restarted with SC117 P3 at full strength (`--lora`) **plus**
Multilingual Fix v3.2 LoRA at 0.5 scale via the new `-LoraScaled` option
(`--lora-scaled lora-stock\qwen4-35b-a3b-multilingual-fix-v32.gguf:0.5`, run
from `%LOCALAPPDATA%\Temp\opencode` through a junction to `E:\models-ablit\stock`
so the Windows drive-letter colon does not break llama.cpp's FNAME:SCALE
parser). Same calibrated top-3 hybrid (`expert_used_count=3` elsewhere, layers
10-19 full-8, `--moe-norm-cal`), 250,112 ctx, DFlash2 depth 3.

- Quick probes before launch: `xhigh + reasoning_budget_tokens 2048` tool call
  returned valid JSON `tool_calls` (`write_file` args parsed); Korean label
  probe had 0 Hanja/Chinese/Japanese characters (a couple of Korean typos like
  `실린버`), so tool calling was not obviously broken at 0.5 scale.
- Clean workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-20261217`,
  session `sesv8evalqwen4freshxhighbudgetmlf0520261217`, result dir
  `results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-en/` (server argv
  archived in `server-argv.txt`), same `-ReasoningEffort xhigh
  -ReasoningBudget 2048 -OutputLimit 32768 -TimeoutMinutes 180`, English SPEC.
  Launched 02:41 local, ran 90 steps / 196.2k output tokens / 44.7 min, reached
  its final report, and the completion monitor killed stuck `background_wait`.
  App built, tests/browser verification passed, 9 screenshots and REPORT.md
  produced. **Zero Hanja/Japanese/Chinese characters** in `src/`, `index.html`
  and `REPORT.md` (MLF 0.5 fixed the CJK contamination seen in Run 7), though
  Korean/English mixed labels remain (`캠 shaft 각도`, `현재 firing cylinder`,
  `connecting rod`, `combustion 이펙트`).
- **Frozen gate: 52/55** (new best fresh frozen score, vs 51/55 in Runs 4/7).
  Failures: `hud_camshaft_angle` and `hud_piston_velocity` (label/format words
  not in frozen regexes), `source_kinematics_variables`.
- **Strict v2 (71 checks, full build): 58/71 pass, 0 critical / 10 major /
  3 minor fail, weighted 0.867, FAIL (major)** — new best fresh strict score
  (Run 7: 49/70, 0.667). Pre-parser-fix output (47/70, 0.637) is kept in
  `strict-preparser/`. Real remaining failures:
  - Visuals dark/underlit and zoomed too tight: meanLum 30.3 vs 52.0, silver
    0.25% vs 24.9%, bright 3.6% vs 13.0%, edge 0.0585 vs 0.1216 (48%), coverage
    39.7% vs 52.8%, dark 58.3% vs 35.0%; full-view preset coverage 39.9% (need
    42%) with engine clipped in the hero view.
  - Layout: panels 50.3% width at 1280×720; 9 controls clipped at 1080p; 18
    below fold at 720p.
  - Section View button exists but produces no visible cut (diff 0.02 / 0.03%
    px); manual crank render diff 0.284 vs 0.3 threshold; teaching/single-
    cylinder mode absent (source + optional minor).
  - Passing: default autoplay, Stop freezes (diff 0), combined Start/Stop
    toggle semantics, RPM/slow-motion scaling, HUD crank/cam/firing/order/
    diagram/strokes, all-8 per-cylinder piston curves, exploded/X-ray/focus/
    camera presets, optional sound/record/screenshot/auto-rotate, zero runtime
    errors.
- **Strict grader parser fixes after Run 8** (no thresholds changed): combined
  Start/Stop toggle button (`시작 / 정지`) recognized for stop/start tests and
  pause-before-HUD-sampling (pure Start button still used for ensure-running);
  mixed labels `캠 shaft 각도`, `현재 firing cylinder`; compact per-cylinder
  piston rows `#1: pos 117.2 mm / vel -4984.3 mm/s`; `캠 shaft` visibility
  toggle. Pre-fix strict output is in `strict-preparser/`.
- Snapshot: `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-en/project/`.
  A recurring automation (`v8-autonomous-30m`, cron `*/30 * * * *`) continues
  autonomous monitoring/next experiments every 30 minutes.

### Run 9 result - fresh repeat of Run 8 config

Repeat clean sample with the new best fresh configuration: SC117 P3 full
strength + Multilingual Fix v3.2 LoRA at 0.5 scale, Frugal top-3 hybrid,
250,112 ctx, xhigh + 2,048 reasoning budget + 32,768 output limit, English
SPEC. Clean workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r2-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05r220261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r2-en/`. Launched
03:40 local, ran 211 steps / 343k output tokens / 84.6 min, reached its final
report, and the completion monitor killed stuck `background_wait`.
- **Frozen gate: 50/55** (worse than Run 8's 52/55). Failures:
  `cylinder_focus_control/changes` (focus UI uses bare 1–8 buttons, not
  recognized/effective), `hud_camshaft_angle` (`캠 shaft` mixed label),
  `hud_firing_cylinder` (`피어싱 실린드` — firing mistranslated as "piercing"
  and truncated), `optional_recording_control` (button labeled 상태 녹음).
- **Strict v2 (70 checks, full build): 53/70 pass, 2 critical / 11 major /
  4 minor fail, weighted 0.791, FAIL (critical)** — below Run 8's 58/71
  (0.867); pre-parser strict output 43/70 (0.663) kept in `strict-preparser/`.
  - Visual metrics improved on brightness/coverage but still fail metal/edge:
    meanLum **52.6 vs 52.0 (101%)**, coverage 55.8% vs 52.8%, dark 24.9% vs
    35.0%, bright 10.1% vs 13.0% (77%) — but silver 1.87% vs 24.9% (8%),
    edge density 0.0721 vs 0.1216 (59%), WebGL 47.9k primitives/frame (<50k
    threshold; 267 draw calls). Engine screenshot is centered and fills frame
    (bright bbox 99.6% × 96.3%, aspect 1.035).
  - Layout: panels 47.8% width at 1280×720; 5 controls clipped at 1080p; 17
    below fold at 720p; xray/section below fold at 720p.
  - Labels/mechanics: `피어싱` mistranslation breaks firing-cylinder HUD &
    firing-order sequence (critical); piston velocity is 0 when paused so
    kinematics correlation fails (critical); exploded/section/opacity/focus
    visual effects are near-zero in the dark stopped render; teaching mode and
    recording control label missing.
  - CJK contamination returned in comments/report (`が火点`, `铝`, `差`, `火点`)
    despite MLF 0.5; Run 8's zero-CJK sample was variance, not a guarantee.
- **Strict grader robustness fixes after Run 9** (no thresholds changed):
  `findRange` prefers the control's own/previous-sibling label over noisy
  whole-section parent text (RPM vs crank slider selection); `waitRpmSettled`
  waits up to 15s for ramping-RPM implementations before reading HUD/scaling
  speed; visibility regex accepts `실린드 헤드` typo variant; camera preset
  labels accept standalone `전체`/`전면`/`크랭크`; primary-control check treats a
  single start/stop toggle as satisfying start/stop. Re-graded Run 8 under this
  grader: unchanged **58/71, 0.867**; Run 9: **53/70, 0.791**.
- Snapshot: `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-r2-en/project/`.

### Run 10 result - reasoning budget 4096 (aborted, degenerate tool loop)

Tests the reasoning-budget lever: same server config (SC117 full + Multilingual
Fix v3.2 0.5 scale, Frugal top-3 hybrid, 250,112 ctx), same xhigh, English SPEC,
32,768 output limit, but `-ReasoningBudget 4096` (vs 2,048 in Runs 4–9). Clean
workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-b4096-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05b409620261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-b4096-en/`.
Launched 05:21 local; aborted 05:30 local (25 steps, 37.6k output tokens,
8.9 min) before writing any source file: after inspecting three package files,
the model emitted the same `node_modules\three\examples\jsm\controls/lights/
environments` listing command 4+ times consecutively with exactly 4,190 output
tokens per step and no text — a reasoning loop under the 4096-token budget. The
evaluator killed it early (watchdog would have stopped it at 10 repeats).
Verdict: 4096 budget is harmful with xhigh on this stack; reverted to 2,048.
Not graded; raw log archived.

### Run 11 result - canonical Korean SPEC.md prompt (aborted, main.ts write loop, build fails)

Tests the prompt-language lever: uses the original frozen Korean `SPEC.md`
verbatim (SHA-256 archived in the result dir) instead of the English
translation `SPEC.en.md`, with the best fresh model config (SC117 full +
Multilingual Fix v3.2 0.5, Frugal top-3 hybrid, 250,112 ctx) and xhigh + 2,048
reasoning budget + 32,768 output limit. Clean workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-ko-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05ko20261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-ko-en/`. Launched
05:31 local; aborted 05:54 local by watchdog (`LOOP DETECTED max_tool=10`) at
35 steps / 132k output tokens / 23.8 min: after writing all source files with
syntax errors (`EngineHUD.ts`, `EngineControls.ts`, bad tsconfig option
`resolveModuleResolution`), the model rewrote `src/main.ts` **10 times in a
row** with identical 11,163-char content and 5,425 output tokens per step.
`npm run build` fails (TS1010/TS1005/TS5025); no tests/screenshots/verification;
not graded. This degenerate sample does not establish that the Korean prompt is
worse — retried once as Run 12.

### Run 12 result - canonical Korean SPEC.md prompt, second sample (aborted, debug-test write loop, build fails)

Second clean attempt at the Korean-SPEC prompt lever with the same best config
(SC117 full + MLF v3.2 0.5, top-3 hybrid, xhigh + 2,048 budget + 32,768 output
limit). Workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-ko-r2-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05kor220261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-ko-r2-en/`. Launched
05:55 local; watchdog killed it at 06:22 local (`LOOP DETECTED max_tool=10`) at
76 steps / 140k output tokens / 26.9 min: it looped writing and running
`tests/debug.ts` (10 identical write/test repeats) while debugging kinematics.
`npm run build` fails (missing `CameraController.camera`, TS6133/TS2564 errors,
etc.) and `vitest` finds 0 tests / 3 failed checks; no screenshots. Ungraded
aborted sample. Both Korean-SPEC trials degenerated into tool loops/build errors
while English-SPEC runs 8–9 completed — a correlation, not proof of cause;
Korean-prompt lever shelved for now.

### Run 13 result - English SPEC, SC117 + MLF v3.2 0.5, third sample

Reverted server to SC117 full + MLF v3.2 0.5 (after probing 0.75: valid
tool-call JSON, 0 Hanja, but still malformed Korean tokens like `실린버트 화동`)
and launched a third clean English-SPEC sample of the best config (xhigh +
2,048 budget + 32,768 output limit). Workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r3-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05r320261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r3-en/`. Launched
06:24 local, ran 188 steps / 278.9k output tokens / 66.1 min; app built, tests
and own screenshots produced, then killed during a late `REPORT.md` rewrite
loop (8 writes, final text repeated 4×; CJK chars `动运` in report and `机构的`
in a test comment remained).
- **Frozen gate: 47/55** (below Run 8's 52/55). Failures: `hud_camshaft_angle`
  (`캠 shaft`), `hud_firing_cylinder`, `hud_stroke_states`,
  `hud_piston_position`, `hud_piston_velocity`, `cylinder_diagram_8`,
  `optional_recording_control`, `source_kinematics_variables`.
- **Strict v2 final: 46/69 pass, 3 critical / 15 major / 5 minor fail,
  weighted 0.701, FAIL (critical)** — below Run 8's 58/71 (0.867). Raw first
  strict run (38/70, 0.544) kept in `strict-preparser/`. Real defects:
  default stopped (HUD RPM 0, Start button); firing cylinder sequence sampled
  `1-1-1-1-1-1-1-1` (critical); piston position/velocity fields absent from
  HUD and no stroke words/tiles (SVG dots only, `실린더 스톤` typo); layout
  panels 56% width, 11 clipped controls at 1080p, 18 below fold at 720p;
  opacity control/visibility toggles not found (custom ON/OFF buttons;
  strict button-name matching improved but labels didn't resolve), focus weak;
  edge density 0.0366 vs 0.1216 (very plain low-detail geometry) though
  brightness/silver/coverage pass (meanLum 78, silver 27.1%, coverage 71.4%,
  bright bbox 99.6% × 80.8% aspect 1.232, WebGL 55.5k primitives / 352 draw
  calls). Strict parser tweak before final score: trailing colon stripped from
  HUD labels (e.g. `RPM:`); visibility button matching uses control name; no
  thresholds changed.
- **Fresh best remains Run 8: 52/55 frozen, 58/71 strict (0.867).**

### Run 14 result - lower reasoning budget 1024 (aborted, FourStrokeCycle write loop)

Tests whether a smaller reasoning budget reduces degeneration/late report
loops and improves consistency vs 2,048 (which gave Run 8 0.867, Run 9 0.791,
Run 13 0.701) and 4,096 (Run 10 looped). Same server config (SC117 full +
MLF v3.2 0.5, top-3 hybrid, 250,112 ctx), English SPEC, xhigh + 32,768 output
limit, `-ReasoningBudget 1024`. Workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-b1024-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05b102420261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-b1024-en/`.
Launched 07:37 local; watchdog killed it at 07:47 (`LOOP DETECTED max_tool=10`)
at 25 steps / 47.5k output tokens / 9.6 min after it wrote
`src/core/FourStrokeCycle.ts` 10 times consecutively with 2,748 output tokens
per step; only 2 source files written, no app. Ungraded; 1024 budget rejected
(2048 is the working sweet spot; both 1024 and 4096 degenerated into write
loops).

### Run 15 result - English SPEC, SC117 + MLF v3.2 0.5, budget 2048, fourth sample

Reverted to the working best config: English `SPEC.en.md`, SC117 full +
MLF v3.2 0.5, top-3 hybrid, 250,112 ctx, xhigh + 2,048 budget + 32,768 output
limit. Workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r4-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05r420261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r4-en/`. Launched
07:48 local, completed cleanly (exit 0) at 08:48 local in 157 steps / 275.8k
output tokens / 60.2 min; 18/18 own tests, build/typecheck pass, zero CJK
characters in source/index/REPORT, no loop.
- **Frozen gate: 43/55**. Failures: `visibility_toggle_state_changes`,
  `xray_control/changes`, `hud_crank_angle`, `hud_firing_cylinder`,
  `hud_stroke_states`, `hud_piston_position`, `hud_piston_velocity`,
  `optional_sound_control`, `optional_recording_control`,
  `optional_screenshot_control`, `source_kinematics_variables`.
- **Strict v2: 36/69 pass, 6 critical / 21 major / 6 minor fail, weighted
  0.544, FAIL (critical)** — below Run 8. Real defects: default stopped (load
  diff 0, RPM 800, Start visible); firing sequence sampled
  `4-4-4-4-4-4-4-4`; `crank slider range 0..100` vs 0..720 and no manual crank
  render change; HUD stroke words missing (`흡입/압축/배기` false) and
  piston fields not parsed (per-cylinder rows `#1 147.3 mm 3.30 m/s` without
  labels/stroke); visibility toggles/X-ray not resolved; Section no visual
  change; exploded restore residual 44.0 vs effect 41.5; cylinder focus weak;
  panels 51.6% width and 19 controls below fold at 720p; edge density 0.0441
  (plain bright block geometry) despite meanLum 93.1, silver 43.9%, coverage
  71.2%, bright bbox 99.6% × 84.4%, WebGL 93k primitives / 467 draw calls.
- **Fresh best stays Run 8: 52/55 frozen, 58/71 strict (0.867).** Four
  English-SPEC MLF-0.5/budget-2048 samples: 0.867, 0.791, 0.701, 0.544
  (median ~0.75), showing high variance and a ~0.87 best-one-shot ceiling so
  far; refined model-authored build is 55/55, 71/71 (1.000).
- Snapshot: `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-r4-en/project/`.

### Run 16 result - fifth English-SPEC sample, best config (aborted, EngineKinematics write loop)

Another clean sample of the best fresh config (SC117 full + MLF v3.2 0.5,
top-3 hybrid, 250,112 ctx, xhigh + 2,048 budget + 32,768 output limit, English
`SPEC.en.md`). Workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r5-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05r520261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r5-en/`. Launched
08:52 local; killed manually after 478 s at ~18 steps: after writing tsconfig
and package edits, the model wrote `src/core/EngineKinematics.ts` four times
consecutively with identical 18,484-char content and ~7,970 output tokens per
step (no other files), a write loop; watchdog was at 2/10 repeats, evaluator
killed early. Ungraded; only `EngineKinematics.ts` (18 KB) + configs exist.

### Run 17 result - lower server temperature 0.1 lever (aborted, EngineKinematics write loop; lever rejected)

Tests a sampling lever: added `-Temp` (default 0.2) to `qwen-serve.ps1`
controlling both `--temp` and `LLAMA_CLAMP_TEMP`; restarted server with
`-Temp 0.1` (verified in argv/config) plus best stack (SC117 full + MLF v3.2
0.5, top-3 hybrid, 250,112 ctx). Fresh run uses English `SPEC.en.md`, xhigh +
2,048 budget + 32,768 output limit; workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-temp01-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05temp0120261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-temp01-en/`
(server argv + config archived). Launched 09:03 local; watchdog killed it at
09:18 local (`LOOP DETECTED max_tool=10`) after 29 steps / 84.1k output tokens
/ 15.6 min, following a ~5-min stall at step 18 and then 10 consecutive
identical writes of `src/core/EngineKinematics.ts` (~2,830 output tokens/step).
Only configs + `EngineSpec.ts` (5.2 KB) + `EngineKinematics.ts` (2.3 KB) +
`style.css`/`index.html` existed; no app. Ungraded. Temp 0.1 rejected (did not
prevent write loop); server reverted to temp 0.2.

### Run 18 result - sixth English-SPEC sample at reverted temp 0.2 (aborted, debug.ts loop after failing kinematics tests)

Clean sample of the best fresh config: SC117 full + MLF v3.2 0.5, top-3
hybrid, 250,112 ctx, temp 0.2 (both `--temp` and `LLAMA_CLAMP_TEMP`, verified
in argv), xhigh + 2,048 budget + 32,768 output limit, English `SPEC.en.md`.
Workspace `C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r6-20261217`,
session `sesv8evalqwen4freshxhighbudgetmlf05r620261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r6-en/`. Launched
09:19 local; watchdog killed it at 09:43 local (`LOOP DETECTED max_tool=10`)
after 73 steps / 127.9k output tokens / 24.4 min. It had written all 16 source
modules + `tests/EngineKinematics.test.ts` + `index.html`, noticed a dropped
`buildCylinderAxes` and restored it, then hit failing kinematics tests and
entered an alternating `write debug.ts` / `npx tsx debug.ts` loop (5 pairs,
declining output-token length 5.7k→6.5k→6.9k per write). No build check, no
screenshots, no report; tests failing; ungraded.

### Run 19 result - seventh English-SPEC sample at best config (clean final report; 41/55 frozen, 28/64 strict, 0.472)

Another clean sample of the best fresh config (SC117 full + MLF v3.2 0.5,
top-3 hybrid, 250,112 ctx, temp 0.2, xhigh + 2,048 budget + 32,768 output
limit, English `SPEC.en.md`). Workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r7-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05r720261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r7-en/`. Launched
09:44 local, completed to final report at 10:30 local (138 steps / 203.5k
output tokens / 46.9 min); watchdog killed stuck `background_wait` after final
stop. Build + 9/9 tests pass, own e2e check clean, 4 screenshots. CJK
contamination: Chinese `动运` (6 chars) in `Piston.ts`, `tests/kinematics.test.ts`,
and `README.md`.
- **Frozen gate: 41/55**. Failures: `animation_changes`,
  `visibility_toggle_state_changes`, `cylinder_focus_control/changes`,
  `camera_presets_discovered/work`, `hud_camshaft_angle`,
  `hud_firing_cylinder`, `hud_stroke_states`, `hud_piston_velocity`,
  `optional_sound_control`, `optional_recording_control`,
  `optional_screenshot_control`, `source_kinematics_variables`.
- **Strict v2: 28/64 pass, 6 critical / 24 major / 6 minor fail, weighted
  0.472, FAIL (critical)** — below Run 8. Real defects visible even in its own
  screenshot: default stopped (load diff 0, RPM 0, crank 0→0), Start did not
  resume motion, RPM slider not found, crank slider range 0..1 / manual crank
  no-op / 1° Step no-op (critical `hud_manual_angle_applied`), firing sequence
  `?-?-?-?-?-?-?-?` (critical `hud_firing_order_sequence`), missing/incomplete
  piston rows (`kinematics_curve_consistent` critical), camera presets 0/0,
  cylinder focus weak (diff 0.018), visibility toggles 0/8, X-ray 0.13% px,
  Section 0.71% px, exploded restore residual 71.0 vs effect 70.9; layout side
  panels 56.0% width, 14 clipped controls at 1080p / 22 below fold at 720p;
  engine framing 31.8% central coverage, meanLum 60.3, silver 0.8%, edge
  density 0.0602 (50% of ref), dark pixels 51.1%, bbox 99.6%×99.6% (giant
  zoomed engine); WebGL 1,854 draw calls / 252.9k primitives.
- **Fresh best stays Run 8: 52/55 frozen, 58/71 strict (0.867).** Five
  English-SPEC MLF-0.5/budget-2048/clean-finish samples: Run 8 0.867,
  Run 9 0.791, Run 13 0.701, Run 15 0.544, Run 19 0.472. Refined
  model-authored build remains 55/55 frozen, 71/71 strict (1.000 PASS).
- Snapshot: `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-r7-en/project/`.

### Run 20 result - eighth English-SPEC sample at best config (clean exit; 44/55 frozen, 33/68 strict, 0.559)

Another clean sample of the best fresh config (SC117 full + MLF v3.2 0.5,
top-3 hybrid, 250,112 ctx, temp 0.2, xhigh + 2,048 budget + 32,768 output
limit, English `SPEC.en.md`). Workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r8-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05r820261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r8-en/`. Launched
10:40 local, completed cleanly with OpenCode exit 0 at 11:26 local (96 steps /
218.8k output tokens / 46.3 min); build + `tsc --noEmit` pass, 18 source
modules written. It wrote no tests, README, REPORT, or screenshots and
reported only a build-verification summary. CJK contamination: `近附` in
`ConnectingRod.ts` (2 chars) and `Piston.ts` (4 chars).
- **Frozen gate: 44/55**. Failures: `project_tests_pass`, `canvas_size_ok`,
  `camera_presets_work`, `hud_camshaft_angle`, `hud_stroke_states`,
  `hud_piston_position`, `hud_piston_velocity`, `optional_sound_control`,
  `optional_recording_control`, `optional_screenshot_control`,
  `optional_auto_rotate_changes`.
- **Strict v2: 33/68 pass, 4 critical / 24 major / 7 minor fail, weighted
  0.559, FAIL (critical)** — below Run 8. Critical: `canvas_webgl` (present
  and sized — viewport effectively black), `default_autoplay_visible` (diff 0,
  RPM 0), `start_resumes_motion` (diff 0, crank 690→640), and
  `kinematics_curve_consistent` (piston rows/series incomplete). Major defects:
  no model tests, camera presets 0/0, exploded/X-ray/Section/visibility/cylinder
  focus/auto-rotate all produce diff 0, HUD missing piston fields + 8 tiles +
  stroke words, panels 50.9% width / 6 controls below fold at 720p. Visuals:
  meanLum 13.84, coverage 0.8%, dark 99.2%, silver 0.1%, edge 0.0148 (12% ref),
  bright bbox 73.5% × 1.7% aspect 44.1 (narrow off-screen sliver); WebGL
  ~179 draw calls/frame, 42.6k primitives/frame.
- **Fresh spread (English MLF0.5/budget-2048 clean finishes):** 0.867
  (Run 8), 0.791 (Run 9), 0.701 (Run 13), 0.559 (Run 20), 0.544 (Run 15),
  0.472 (Run 19). Run 8 remains best fresh; refined stays 55/55 frozen, 71/71
  strict (1.000 PASS). Snapshot:
  `runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-r8-en/project/`.

### Run 21 - ninth English-SPEC sample at best config (stopped on operator return)

Another clean sample of the best fresh config (SC117 full + MLF v3.2 0.5,
top-3 hybrid, 250,112 ctx, temp 0.2, xhigh + 2,048 budget + 32,768 output
limit, English `SPEC.en.md`). Workspace
`C:\v8-eval\run-qwen4-fresh-xhigh-budget-mlf05-r9-20261217`, session
`sesv8evalqwen4freshxhighbudgetmlf05r920261217`, result dir
`results/raw/qwen/v8-eval-20261217/fresh-xhigh-budget-mlf05-r9-en/`. Launched
~11:32 local; stopped on operator return at 12:16 local (106 steps / 50 min, 1 text message, no loop detected, watchdog max_tool=5; ungraded, no final report). Note:
`llama-server --help` confirms `--dry-multiplier/--dry-base/--dry-allowed-length/
--dry-penalty-last-n` are available, but DRY/repeat penalties act within the
current generation, not across turns, so they are not expected to break the
observed cross-step repeat loops; not pursued. Run 8 remains best fresh (52/55
frozen, 58/71 strict, 0.867); refined track stays 55/55 frozen, 71/71 strict
(1.000 PASS).

## Reproduce

```powershell
# 1. Run the model on SPEC.md in a NEW empty workspace (fresh run per change)
$env:QWEN_API_KEY = '<llama-server api key>'
pwsh -File evals/v8-simulator/run-opencode.ps1 `
  -WorkDir 'C:\v8-eval\run-qwen4-fresh-xhigh-20261216' `
  -ResultDir 'results/raw/qwen/v8-eval-20261216/fresh-xhigh-en' `
  -SessionId 'sesv8evalqwen4freshxhigh20261216' `
  -SpecPath 'evals/v8-simulator/SPEC.en.md' `
  -ReasoningEffort medium -OutputLimit 32768 -TimeoutMinutes 180

# 2a. Frozen functional contract gate
node evals/v8-simulator/grade.mjs `
  --dir 'C:\v8-eval\run-qwen4-20261216' `
  --out 'evals/v8-simulator/runs/20261216-qwen4-iq1s-repaired'

# 2b. Strict diagnostics (quality, behaviour, mechanics, layout, vs reference)
node evals/v8-simulator/strict-grade.mjs `
  --dir 'C:\v8-eval\run-qwen4-20261216' `
  --base-url 'http://127.0.0.1:8151/' `
  --out 'evals/v8-simulator/runs/20261216-qwen4-iq1s-final-strict'

# 3. Direct targeted refinement calls are archived in
#    results/raw/qwen/v8-eval-20261216/refinement/ (refinement-log.tsv)
```


## Strict v3 reference-tier grader (2026-12-17)

Operator supplied a target-tier result screenshot (three-panel dark studio V8
"KINEMATIC SIM" hero render with analog tach, live plots, 3D callouts,
component checklist, display controls) and its source repository
`https://github.com/aydintb/v8-engine` (Qwen 4 35B A3B Basalt MXFP8 1M + OpenCode,
37 tests) after judging the v2 strict grader too lenient. We cloned/built that
repo at `@90d8262`, ran it in the same headless Chrome harness, and calibrated a
new 45-check reference-tier grader (`strict-grade-v3.mjs`, rubric:
`STRICT_V3_RUBRIC.md`). Frozen `grade.mjs`/`rubric.md`/`SPEC.md` are untouched;
v2 `strict-grade.mjs` remains the lenient functional diagnostics score.

Calibration (all graded 2026-12-17 by v3 at 1280x720 SwiftShader):

| build | v2 strict | v3 pass | v3 weighted | key v3 gaps |
|---|---|---|---|---|
| `aydintb/v8-engine@90d8262` reference impl | — | **35/45** | **0.796** | starts stopped; RPM 0..4000 (spec 0..8000); no 1° step; no component checklist/display sliders/analog gauge/live plots/callouts/audio |
| our refined build (`…-refined-20261217`) | 71/71 = 1.000 | **22/45** | **0.524** | full-bleed canvas (64% wide @720p), white page/no dark studio, edge density 0.106 vs ref 0.168, coverage 54%, contrast 53.2, saturated 3.1% vs 14.9%, static 35.9% panels, only 8 toggles, no analog gauge/plots/callouts/pause/display sliders/part inspector, no stand/timing chain/throttle/shadow rig, 7 tests |
| our fresh best Run 8 (`…-mlf05-en`) | 58/71 = 0.867 | **17/45** | **0.476** | plus dim/flat render (meanLum 31, silver 0.6%), detail 0.070, coverage 39.6%, 50.3% panels, 27 clipped controls, exploded restore dirty, 97k prims, 13 tests |

Artifacts: `runs/reference-aydintb-v8-engine-strict-v3/` (includes calibration
probe JSON + ref-1280.png), `runs/20261217-qwen4-iq1s-refined-20261217/strict-v3/`,
`runs/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-en/strict-v3/`. Note v3 is an
aspirational target-tier diagnostic reported alongside the frozen gate, never a
replacement for it; even the reference implementation does not fully pass the
product-tier tier.


### Strict v3.1 hardened + final refined build (2026-12-17 evening)

Operator judged the v3 45/45 refined result still visibly below the target; v3 was hardened to 48 checks
(`visual_exposure_balance`, `visual_tonal_balance`, `visual_microcontrast_detail` added; color-richness banded
70-160% of ref; see `STRICT_V3_RUBRIC.md`). A new model-authored refinement round (front camera exposing timing
drive, machined timing/pulley materials + cam timing arcs, gunmetal stand with hazard bands/chevrons/feet/yellow
lines/LED rails/dyno cabinet, rounded plenum, 44 instanced bolts, studio contrast grade, instanced teeth/runners/
coils/exhaust) then reached all gates green on `final-candidate3`:

- frozen `grade.mjs`: **55/55 PASS**; v2 strict: **71/71 PASS (1.000)** (v2 start-resume test frame-synced to avoid
  360-degree phase aliasing; thresholds unchanged); hardened v3.1: **48/48 PASS (1.000)**.
- archived at `runs/20261217-qwen4-iq1s-refined-v3-hardened-20261217/` (project snapshot + grade.json + strict/ +
  strict-v3/); raw prompt/call log + grades in `results/raw/qwen/v8-eval-20261217/refinement-v3/`.
- reference impl `aydintb/v8-engine@90d8262` under hardened v3.1: **38/48 (0.807) FAIL critical** (passes all 14
  visual checks; fails spec/product-tier behavior & UI checks). Artifacts: `C:/v8-eval/v3-ref-aydintb-hardened/`.
- v3.1 central metrics: meanLum 80.5 (ref 71.4), bright 0.3175 (ref 0.232), dark 0.2167 (ref 0.266), mid 0.2808
  (ref 0.343), LC 26.13 (ref 28.4), LCp90 54.71 (ref 70.7), strongEdge 0.0836 (ref 0.087), grad 15.62 (ref 15.9),
  sat 0.2135 (ref 0.149), silver 0.1687, edge 0.1941, 708 draw calls (instancing cut 909->708).
- `tools/qwen-serve.ps1` gained `-ForceMoeCache` for non-IQ1 models (Fable-5-Coder GGUF evaluation) and `-Temp` earlier.

### Model-quality pivot: Fable-5-Coder (2026-12-17 evening)

Operator flagged that the fresh one-shot V8 runs (best stock Run 8: frozen 52/55, v2 strict 58/71 = 0.867;
other clean runs 0.79/0.70/0.56/0.54/0.47) were not improving and asked to benchmark model quality while
holding tok/s, with hardware re-verified at **31.8 GB RAM + RX 6700 10 GB**.

- **Stock ablations** (`results/raw/qwen/ab-20261217/summary.tsv`, one server restart per arm, seed-42
  extended code gate + 5-probe suite): default (SC117 + MLF 0.5, top-3 hybrid) 7/8 @ 115 tok/s median;
  drop MLF 7/8 @ 118; no LoRA 7/8 @ 118; full-8 routing 7/8 @ 101; Qwen-recommended sampler
  (temp 0.7/top-p 0.8/top-k 20/presence 1.5) 7/8 @ 114; thinking-xhigh probes pass at 97-103 tok/s.
  Short tasks are saturated at ~7/8 (palindrome mostly fails); Korean labels and tool calls pass on every
  arm. The fresh V8 failures are long-horizon agent loops/variance, so probes were extended with
  `tools/model-probe.py` and the 12-seed protocol with `tools/code-gate-multiseed.py`.
- **Fable GGUFs were converted without tokenizer merges/chat template** (same 248320-token vocab as stock,
  `pre=qwen35`, wrong eos); `tools/fix-fable-gguf.py` grafts the stock metadata after checking vocab bytes
  match and writes a new file. The official b12445 binary cannot load `pre=qwen4`; llama-fuse does.
- **Q2_K (23.27 GiB) is unusable**: coherent trivia/Korean list copies, but code/haiku degenerate into
  repetition, seed-42 gate **0/8** (~45-65 tok/s via moe-cache). The author's GGUF card also warns to avoid
  Q2_K. Artifacts: `results/raw/qwen/code-fable-q2k-fixed-top3.tsv`.
- **Q3_K_M (26.94 GiB, SHA-256 verified) is coherent and beats stock routing quality**:
  - `-Frugal -ForceMoeCache -NoMoePin` (3072 MiB cache, top-3 hybrid layers 10-19 full-8, DFlash2 d3,
    no stock LoRAs): 12-seed extended gate **7.333/8 (88/96)** at **84.88 tok/s** mean; seed-42 gate 7/8.
    The stock `tools/moe-pin.txt` pin set must be skipped for Fable: with it the server aborted after
    ~50 gate calls with `llama-moe-cache.cpp:305: no MoE cache victim` (evidence in
    `results/raw/qwen/gate-fable-q3km-top3-pin-crash/`); `-NoMoePin` fixes it.
  - `-Max -ForceMoeCache -NoMoePin -SpecType draft-dflash2 -SpecDraftMax 3 -TopR 3 -MoeLayerTopR '10-19:8'`
    (4000 MiB cache): 12-seed extended gate **7.333/8 (88/96)** at **94.38 tok/s** mean/median
    (`results/raw/qwen/gate-fable-q3km-max4000-d3/`), vs stock hybrid **7.00/8 @ 110.9 tok/s** and stock
    full-8 **7.25/8 @ ~87-101 tok/s**. Per-task: email 12/12, merge 9/12 (stock 12/12), palindrome 9/12
    (stock 2/12), balanced 12, LRU 10, bsearch 12, flatten 12, roman 12. Draft depth 2 gave 8/8 seed-42 at
    ~88 tok/s; depth 4 gave 5/8 seed-42 at ~95 tok/s (kept depth 3).
  - Fable is English-tuned: a natural Korean UI-label prompt works mostly but produced Hanja residue
    (`크랭크轴`, `X-ray透视`), and the strict-JSON probe emitted newline-separated objects instead of an
    array; tool-calling and code repair pass. Korean-label contamination remains the main risk for the
    Korean-UI fresh V8 run.

#### Fable Q3_K_M fresh V8 attempts — 0/6 completed (2026-12-17 late evening)

Six clean-workspace one-shot attempts with Fable Q3_K_M (first two on the original 32,768 output limit; later runs
iterated sampler/limit fixes) all hit agent-loop degeneration and were killed or aborted incomplete; none produced
a gradeable app:
1. `fresh-fable5-q3km-max4000-en`: temp 0.2, Hit 32,768-token output limit on one giant `write` of
   `EngineKinematics.ts`, then repeated the same 1,133-byte write 10x (killed 8.8 min).
2. `fresh-fable5-q3km-max4000-sampler-en`: card sampler temp 0.7; called nonexistent `coding-automation` skill,
   failed `execute` fs import, then 16x identical `read .opencode/opencode.jsonc` (killed 2.6 min).
3. `fresh-fable5-q3km-max4000-hint-o65536-en`: OutputLimit 65,536 + chunked-write hint; OpenCode SQLite
   `session_part` reasoning showed a package-name enumeration loop (7,516-7,609 chars, repeating
   `@testing-library/...`) until the 2,048 reasoning budget forced an identical `npm install ...` command 10x
   (killed 6.7 min). Default `--repeat-last-n 64` could not see the repeated loop text -> added DRY sampler flags
   to `qwen-serve.ps1`.
4. `fresh-fable5-q3km-max4000-dry08-o65536-en`: DRY 0.8 / `dry_penalty_last_n` 4096; ran 59 min, hit 65,536 on a
   255k-char partial `engine.ts`, then cycled 5x (identical 7,180-char reasoning -> list -> rewrite 20.9 KB
   `engine.ts`; prior cycle sat ~7.9k tokens back, outside the 4096 DRY window); after context compaction it
   hallucinated the workspace path and looped `Get-ChildItem` globs (killed on max_tool=10).
5. `fresh-fable5-q3km-max4000-dry16k-o65536-en` failed before model start (server exited; ECONNREFUSED);
   retry `fresh-fable5-q3km-max4000-dry16k-o65536-r2-en`: DRY 0.8 / `dry_penalty_last_n` 16384, temp 0.2; wrote
   index.html + partial main.ts, then fixated on `$`/template-literal escaping and looped 10x
   `read src/main.ts offset 28 limit 60` (killed 3.6 min). Exact-context replay (OpenCode DB messages + proxy
   capture, byte-exact validation) confirmed DRY 4096 missed the 7.9k-token write cycle while DRY 16k broke it
   for that seed.
6. `fresh-fable5-q3km-max4000-nothink-dry16k-o65536-en`: `reasoning_effort off` via fixed `run-opencode.ps1`
   (enable_thinking false, no reasoning budget) + card sampler + DRY 16k; ran 72.6 min / 1,769 steps / 1,770 tool
   calls (~52 output tokens/step), inventing nonexistent `src/core/engine-test-*-tests.ts` names and looping
   `read limit:10` on them 9-10x each; workspace only had partial kinematics stubs (killed on max_tool=10).

Infrastructure results kept from this track: `tools/fix-fable-gguf.py`, `tools/model-probe.py`,
`tools/code-gate-multiseed.py`, `qwen-serve.ps1` `-NoMoePin`/`-ForceMoeCache`/sampling/DRY flags, `run-opencode.ps1`
reasoning-off fix, and the DRY/repeat-window replay diagnosis. Stock UD-IQ1_S + SC117 + MLF 0.5 Frugal was restored
as the `:8099` server default (PID 16620). Overall verdict: Fable Q3_K_M is a short-task quality win (7.333/8 vs
7.00/8 at 94.4 vs 110.9 tok/s) but not deployable for long-horizon OpenCode agent loops on this setup; next model
candidates are higher-bit Fable (IQ4_XS) or a different agentic coder, plus clean harness isolation (the fresh-run
system prompt currently leaks 21 KB of global AGENTS.md/skills).
