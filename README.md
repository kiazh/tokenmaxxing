# tokenmaxxing — Qwen4-35B-A3B at 250K context on a 10 GB RX 6700

## Abstract

I serve Qwen4-35B-A3B (35B MoE, 3B active) with a 250,112-token window on a single
RX 6700 (10,224 MiB) under Windows/Vulkan, with the desktop remaining usable.
**The default Frugal profile measured 107.8 tok/s for code and 70.2 tok/s
for prose at temperature 0.2.** Greedy prose measured 78.9 tok/s on the
same profile. The code gate typically passes **7/8**; repeatable **8/8**
has not been established.

Frugal routes three of eight experts per token with norm calibration and
uses the DFlash2 `attn_mix` drafter. In the [live run](results/raw/qwen/fast-frugal-live-20261216.tsv),
I measured code at draft depth 3 and prose at per-request depth 2.
The window was allocated for these short-prompt
probes; the separate restored-prefix test measured 74–79 tok/s at 249K
filled on the full-expert baseline. Raw artifacts are in
[`results/raw/qwen/`](results/raw/qwen/), with dated evidence in
[`docs/autonomous-log.md`](docs/autonomous-log.md).

## 1. Results

Table 1 separates the main Frugal results from the full-expert reference.
Decode rates exclude prompt processing; the code gate is a separate set of
eight executable tasks.

| Workload | tok/s | Draft acceptance | Method (how the result is achieved) |
|---|---:|---|---|
| **Frugal code (main)** | **107.8** | 82.2% | 500 generated tokens, temperature 0.2, draft depth 3; three experts with norm calibration |
| **Frugal prose (main)** | **70.2** at temperature 0.2; **78.9** at temperature 0 | 43.5% / 55.1% | Lighthouse prompt, 218 / 400 generated tokens, draft depth 2 via `speculative_n_max` |
| Executable code gate (main) | **7/8 typical** | — | Palindrome is the recurring failure; some runs also fail Roman numerals (§3.2b). A [live follow-up](results/raw/qwen/fast-frugal-gate-followup.tsv) found no palindrome pass across eight request settings and two seeds. |
| Prose peak (alternate draft, one prompt) | **89.1** | 56.7% | `hc_mean` at depth 3, temperature 0; code fell to 97.0 tok/s and one probe stalled |
| Full-expert reference (`-TopR 0`) | **83–93** code; **54.4–54.8** prose at depth 3 or **60.9–61.0** at depth 2 | 75.6% code / 32% prose at depth 3 in the timed run | Historical measurements at temperature 0.2 |
| Decode @249K filled | **74–79** (78.0 Dec-14 repeats 77.4/78.7; 74.5/77.0 Dec-15 pairs; 72.7 dense-mask, **+7.3%**) | 347/456 drafted | True-deep prompt via restored prefix; QSA row-list decode (`deep-decode-rows-20261214.tsv`) |
| Prefill | **~675–770 tok/s flat**; 32.9K in 43 s, 249K cold fill 370 s | — | QSA kv_rows prefill + PLE conv direct; previously quadratic (~92 min projected) |
| TTFT after restart @249K | **6.1 s slot restore + 3.1–3.5 s checkpoint replay** | — | Prebuilt `slots/deep249k.bin`; 1,562–1,587 tokens replayed vs 350 s fresh prefill |
| Quality gate | 16K QA **9/10** at top_k 1024 (identical to 2048); 100K multi-needle 3/3 at 1024/512/256; 249K adversarial needles 1/3 at both 512 and 1024 (depth-intrinsic) | — | `results/raw/qwen/` (`qa-topk1024.tsv`, `needle-qa.tsv`) |

Table 2 decomposes one decode step on the full-expert reference (fresh code prompt, depth 3, 4-row verify),
measured with env-gated host timers (`GGML_SPEC_TIMING`, `GGML_SRV_TIMING`).

| Phase | ms/step |
|---|---:|
| target process (record + submit) | 8.2 |
| target verify GPU wait (`tgt_sync`) | 27.2 |
| accept / rollback | 4.7 |
| draft pass (block decode + lattice sample) | 4.5 — decode 1.2, sample 3.3 |
| process hook (target features for the drafter) | 0.4 |
| **Total** | **39.0** |

The same step produces 3.27 tokens on code (75.6% acceptance) and 1.96 on prose
(31.9%), so 83.7 code tok/s = 3.27/39.0 ms and 54.4 prose tok/s = 1.96/35.7 ms.
Verify compute, not host record, is the largest term.

Table 3 gives the full-expert draft-depth sweep (same binary, temp 0.2, 400-token cap).

| `--spec-draft-n-max` | code tok/s | prose tok/s | code mean len | prose mean len |
|---:|---:|---:|---:|---:|
| 1 | 66.3 | 54.6 | 1.87 | 1.90 |
| 2 | 79.7 | **60.9** | 2.66 | 1.91 |
| 3 (shipping) | **83.7** | 54.4 | 3.27 | 1.96 |

Rows 1→4 add only ~1.5 ms (the 4th verify row is nearly free on code and ~11%
of the step on prose), but verify cost turns superlinear past 8 rows on
streamed experts: ~83.7 ms/step at 8 rows (70.0 tok/s, mean len 5.87) and
~168 ms/step at 16 rows (25.1 tok/s, mean len 4.23) — `wideblock-verify-20261215.tsv`.
Prose is acceptance-bound, not depth-bound; depth 2 is the right per-request
setting for prose-only use (`"speculative_n_max": 2`, no restart).

## 2. Shipping configuration

| Item | Value |
|---|---|
| Model | Stock Unsloth **UD-IQ1_S** (256 experts, unpruned; `E:\models-ablit\stock\`) + **SC117 P3 rank-2 LoRA** applied in-graph at runtime |
| Window | 250,112 tokens allocated |
| VRAM | ≈8,000 MiB (Frugal); Max profile (4,000 MiB cache + depth 6) ≈8,415 MiB, headless host only |
| KV | q4_0 target + draft (≈1.7 GiB at 250K; only 10 of 40 layers carry KV — the other 30 are gated-delta-net with fixed 71 MiB recurrent state) |
| Experts | moe-cache 3,072 MiB GPU cache over host-pinned experts + static top-48/layer pinning (`tools/moe-pin.txt`); routed experts/layer **3** by default in Frugal/Lite (`-TopR 3` + norm calibration, §3.2b; `-TopR 0` = full 8); draft layer (`blk.40`) experts GPU-resident; CPU share 0 |
| Speculation | **DFlash2** drafter (`attn_mix` tap, Q8_0 431 MiB, depth **3** Frugal; depth **2** for prose-only use); measured mean accepted length **3.27 code / 1.96 prose**; MTP fallback via `-SpecType draft-mtp` |
| Indexer | `indexer.top_k=1024` (Frugal/Lite): flips flash-attention dense→sparse above ~16K filled; 16K QA identical 9/10 vs trained 2048; fused gather+score indexer (exact scores, −93% indexer traffic at 250K) |
| Sampling | Temperature clamped to 0.2 server-side, thinking off by default, `--min-p 0.05 --repeat-penalty 1.05` |
| Binary | [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp) `tokenmaxxing-overnight-20261212` (in `llama-fuse/`), incl. command-buffer capture/replay (PR #34011 port), QSA kv_rows prefill + decode row lists, LoRA-tail/GDN/PLE/WO epilogue fusions, two-segment SSM conv custom op, fused gather+score indexer, slot-restore LoRA fix, checkpoint thinning (PR #34101 port), env-gated phase timers (`GGML_SPEC_TIMING`, `GGML_SRV_TIMING`) and FA tuning trace (`GGML_VK_FA_TRACE`) |

Baseline at session start on the same file: 69.6 fresh, 77.6 gate (MTP stack).
The 150 tok/s single-stream target is not met; Section 5 accounts for the gap.

## 3. Method

### 3.1 Memory budget at 250K

At 250K on 10 GB, residency is allocated deliberately: experts (32B params)
cannot all be resident, so they stream (§3.2); KV occupies ≈1.7 GiB because
only 10 of 40 layers are attention layers; the PLE n-gram table is mmap'd on
CPU (~72 bytes/token); gated-delta-net layers carry fixed 71 MiB recurrent
state. Context is therefore a capacity problem, not a bandwidth problem:
decode is nearly flat from 16K to 250K filled at Frugal occupancy.

### 3.2 Expert streaming (moe-cache)

Experts remain pinned in host RAM. A 3,584 MiB GPU cache (3,072 MiB in the
Frugal arithmetic with the draft resident) holds the hot set; misses upload
on demand. Assign/book/fill run **in-graph** (upstream PR #33963 ported to
Vulkan in my fork): +20% vs the host-lookup path (66.5 vs 55.3 fresh A/B).
I pin the top-48 experts per layer by measured usage and never evict them:
+6–11% decode, gate-clean. Stream-K splits long expert rows. CPU share is 0 —
every expert computes on the GPU.

### 3.2b Expert-count reduction (Frugal/Lite default)

Routing fewer experts per token reads fewer expert bytes per step — the
one term that directly cuts the 27.2 ms verify wait. I ported norm
calibration (upstream #34752): with `--moe-norm-cal`, routed weights are
scaled by top-r/top-8 probability mass (Watch Your Norms Eq. 4,
`token_alpha`) when `qwen4exp.expert_used_count` is overridden below the
trained 8. Measured ladder (shipping binary, same-session arms, code =
parse_duration 500 tok temp 0.2 depth 3; prose = lighthouse 400 tok
depth 2; gate = `tools/code-eval.py` 8 tasks):

| experts/layer | code tok/s | prose tok/s (@0.2 / @temp 0) | gate (temp 0.2) | verdict |
|---:|---:|---:|---|---|
| 8 (trained) | 86.6 | 56.6 / 64.7 | 7/8 | full-expert baseline |
| 6 | 85.4 | 57.5 / 61.4 | 7/8 | flat (acceptance loss offsets byte saving) |
| 4 | 98.4 | 68.6 / 68.8 | 7/8 | +14% code, +21% prose |
| **3** | **108.1–108.5** | **70.3 / 79.1** | **7/8 typical** (6/8 and 8/8 also observed) | **Frugal/Lite default** |
| 2 | 123.9 | 85.2 / 83.7 | 4/8 | rejected: balanced/LRU/roman break deterministically |

Loss pricing at r3, measured against r8 on the same day: the palindrome
task (`lps`) fails deterministically (temp 0) at **every** r including
baseline — zero marginal loss; roman passes temp 0 at r3 and ~2/3 at
temp 0.2 (sampling variance, baseline 2/2 single samples); the other six
gate tasks pass at every r ≥3; deep qa1 recall @249K is vaguer at r3
(baseline answer is already a wrong constant: ×20 vs true ×19) while
deep speed rises +14% (49.7 → 56.5 tok/s). I therefore ship r3 as the Frugal/Lite default (Dec-16; `-TopR 0`
restores full-8 numerics for quality-critical use; Max stays full-8
unless `-TopR` is passed explicitly). The measured price, stated plainly:
exact-string algorithm tasks that are already marginal at baseline
(palindrome) stay marginal, roman drops to ~2/3 at temp 0.2 (temp 0
intact), and deep recall gets vaguer on single samples — in exchange
for +24% code and +25% prose tok/s. Artifacts: `code-tr3*.tsv`, `code-tr8*.tsv` (gate), probe outputs in
`docs/autonomous-log.md` (2026-12-15 late entries). The hc_mean draft tap
trades code for prose at r3 (code 97.0, prose peak 89.1 at depth 3 /
temp 0 only — temp 0.1 collapses it to 64.9) and wedged the server once
in probing; attn_mix remains the balanced default drafter.

### 3.3 Attention, KV, and the QSA indexer

KV is q4_0 for target and draft. Prefill uses QSA kv_rows (per-token gathered
rows) plus a direct PLE conv port: prefill is linear at ~675 tok/s flat
(32.9K in 43 s; 249K in 370 s), replacing a quadratic dense-mask scan
(~92 min projected). Above ~16K filled positions, `indexer.top_k=1024` flips
flash-attention from dense to sparse; a fused gather+score indexer computes
exact scores with −93% of the dense indexer traffic at 250K. Decode at 249K
filled measures 74–79 tok/s with row-list decode, +7.3% over dense-mask on
the same prompt.

### 3.4 Speculative decoding (DFlash2)

The embedded MTP head drafts one token per pass. I instead ship a trained
**DFlash2** block drafter (395M, 5 layers, Q8_0 431 MiB) that drafts the
whole block in one forward from the `attn_mix` target tap (PR #33695 port);
the target verifies the block. At adoption (depth 3, shipping binary):
fresh 79 → 90 tok/s, gate ~82 → ~101, prose ~50 → ~61,
occupancy@21K ~51 → ~58. The tap matters: `attn_mix` beats the stock
`hc_mean` tap on code; `hc_mean` is better on prose at depth 2.
Per-sequence adaptive depth (`GGML_SPEC_ADAPTIVE=1`, EMA of tokens/step,
drop the deepest slot when it stops paying) measured neutral
(code 83.2, prose 55.9 vs fixed depth 3) and is opt-in, off by default:
switching depth mid-request lowered prose acceptance (mean len 1.77 vs 1.91
at fixed depth 2). No DSpark checkpoint exists for this model (checked
HF/GitHub 2026-12-12); an EAGLE-3 checkpoint exists for other bases and
projects below DFlash2 here (see `docs/methodology.md`).

### 3.5 Prefill and checkpoint restore

Cold prefill is linear (§3.3). For fast first response at 249K filled, a
prebuilt checkpoint (`slots/deep249k.bin`, 2.12 GB) restores in 6.1 s; the
server then replays from the latest usable context checkpoint
(3.1–3.5 s for 1,562–1,587 tokens) instead of the 370 s cold fill. Two
conditions apply: the request token prefix must match the saved slot's
tokens (chat template included), and the server configuration must be
identical (KV type / window / binary / speculative depth), otherwise restore
fails cleanly with HTTP 400. My 2026-12-14 fix restores the server's LoRA
config with the slot, so the shipped `--lora` adapter no longer clears the
restored cache. Checkpoint thinning (PR #34101 port) keeps multi-turn slots
compact: 12-turn/24K-token chat went from 31 to 14 checkpoints, slot file
2.43 → 1.22 GiB, save 1.93 → 1.12 s (`ckpt-thin-20261214.tsv`).

### 3.6 Host-path fixes found by phase timers

Env-gated phase timers (`GGML_SPEC_TIMING`, `GGML_CTX_TIMING`,
`GGML_SCHED_TIMING`, `GGML_SRV_TIMING`, `GGML_VK_*_TIMING`) attribute step
cost before kernel work. Three fixes came from that attribution, in order:

1. **LoRA re-copy.** Adapter tensors inherited the streamed experts' host
   buffer type, so the scheduler re-copied 68 MB host→device every graph.
   `GGML_LORA_DEVICE=1` places the adapter on the device buffer type.
   Copy inputs eliminated (156 → 0).
2. **Per-input backend synchronizes.** With pipeline-parallel off (moe-cache),
   every split input copy paid a full `ggml_backend_synchronize`.
   `GGML_SCHED_SYNC_ONCE=1` hoists to one sync per backend per phase (bit
   cleared after each split's compute submission; the naive version dropped
   acceptance to 42% and the timers caught it).
   Together: **fresh 64.3 → 75.1 tok/s (+17%), gate mean 69.3 → 79.6**, same session.
3. **Wave32 subgroups** (`GGML_VK_SUBGROUP32=1`): RDNA2 native wave width vs
   the Windows driver's wave64 default. Two A/Bs: fresh +3–9%, gate +3%, 8/8.

Kernel fixes that predate the timers: bit-exact 1×N IQ1_S `mul_mat_vec_id`
(0 ULP, +3–4%), a 16-column path fixing the 8-row Vulkan cliff (47.6 → 79.3
at depth 8), and the vec-id token cap (`GGML_VK_VEC_ID_MAX_TOKENS=32`,
+13% at verify batches ≥12, banked with no effect at depth 3). The sigmaSd
fuse fusions (HC/GDN prologues, scale→silu chains) add +20–26% vs the
build-tree binary on the same prompt. Command-buffer capture/replay
(PR #34011 port) engages on verify graphs: +1–3%, greedy-identical.

### 3.7 Model selection by elimination

I evaluated four same-size abliterated candidates under identical
configuration (palindrome probe + executable gate + sustained speed):
huihui palindrome greedy 0/4; hletrd greedy 4/4 but LRU-case fails
deterministically 0/3 (gate 6–7/8); CHiPS gate 6–7/8 with draft acceptance
collapsed to 30% (edited target vs stock draft); **stock + SC117 P3 LoRA
wins** (greedy 4/4, gate 7/8 + 8/8) because the LoRA applies in-graph to
target *and* draft — no mismatch. A custom RX6700 GGUF built from BF16
sources with a hardware-optimal type map (`tools/qwen4-rx6700.types`)
reproduced the shipping byte layout exactly (0 type diffs) and measured no
speed win (fresh 76.5 vs 76.1; prose 46.3/46.4 vs 49.2/52.3; gate 6/8 vs
7/8) — not adopted (`custom-rx6700-vs-ship-20261215.tsv`). A leaner
variant (all 120 non-blk.40 expert tensors re-quantized to IQ1_S,
−1.03 GiB of 7.31 GiB expert bytes; blk.40 stays Q4_K because those
tensors have no importance-matrix data and IQ1_S quantize bails without
it; `tools/qwen4-rx6700-lean.types`) measured **gate 3/8**
(merge/LRU/bsearch/flatten break) with draft acceptance collapsing
75.7% → 45.6% — the UD mixed types are load-bearing for capability, so
the lean build is rejected (`code-ln8.tsv`).

### 3.8 Sampling

Thinking tokens draft at 20–40% acceptance vs ~85% direct, so thinking is
off by default (explicit `reasoning_effort=xhigh` still works). Temperature
is clamped server-side to 0.2 because the web UI otherwise overrides it to
1.0 (acceptance ~48%). Sampling parameters: `--min-p 0.05`,
`--repeat-penalty 1.05`.

## 4. Measurement protocol

I settle ~10 s after load, run one GPU job at a time, and record
desktop/Parsec state with every number. Comparisons are same-session,
interleaved A/B on two binaries or two settings, with repeats; single-run
gate swings at temp 0.2 are expected and judged on repeats (palindrome at
temp 0 is the deterministic check). Quality is judged by *executable* tests
(`tools/code-eval.py`, 8 tasks): a retrieval harness cannot see token-level
damage. Every claim in this document traces to a TSV in
`results/raw/qwen/` and a dated entry in `docs/autonomous-log.md`.

## 5. Negative results

Table 4 lists candidates I ported or built, measured, and rejected.
All were measured same-session against the shipping binary; none is merged.

| Candidate | Mechanism | Measured verdict here |
|---|---|---|
| Fused MoE expert kernels (#33745) | gate+up / down+sum in one kernel, kill switch `GGML_VK_DISABLE_MOE_FUSION` | Speed-neutral: no-spec decode 56.5–57.7 tok/s on/off (2 runs each); step is verify-bandwidth bound, fusion removes dispatches, not bytes |
| FA f32 output accumulator (#33725) | `O_TYPE` follows `ACC_TYPE` (f32 P*V running sum) | **−10.5%** short code (83.3/83.7 → 74.6/74.9); deep 73.7 → 75.6 with equivalent output; f16 sum never saturates with q4_0-bounded V |
| Scheduler buffer sharing (#34202, incl. #34398) | draft child scheduler shares target compute buffers | Saves 127.8 MiB VRAM (736.37+62.92+62.92 → 796.37 MiB shared); costs **−2.9%** (11.35 → 11.68 ms/tok) from the partner synchronize per target↔draft switch |
| Vulkan top-k rework (#34804) | histogram/short/rank kernels, tile+merge, column tie-break | **−7.5% deep @249K** (74.5/77.0 → 70.1/69.9); acceptance drops (347/456 → 334/494, 343/465) because tie-break changes equal-score sparse selections |
| SoloSpec schedule (NVIDIA) | 32-wide self-draft blocks, LoRA-on draft pass | Verify superlinear in rows on streamed MoE (§1); even width 8 cannot win — a full-model draft forward plus an 8-row verify exceeds the 39.0 ms step at any acceptance ≤8 |
| SoloSpec carry-seeding in DFlash2 | seed draft block with verifier tail argmax (`GGML_SPEC_CARRY=1`) | **−24%**: acceptance 75.6% → 55.4%, mean len 3.26 → 2.65, code 88.0 → 67.6 tok/s. SoloSpec trains its adapter with this seeding; the cold transplant is off-distribution |
| Backend (GPU) sampling for target rows (`-bs`) | offload temp/top-k/top-p/min-p/dist chain to Vulkan | Neutral: code 107.1 vs 108.3 off; accept sample phase 3.68 → 3.33 ms (per-row backend graph sync + host logits copy eat the saving) |
| Probabilistic rejection sampling (DFlash2) | accept draft token with prob. min(1, p/q) from the lattice selector | Negative: code 108 → 95.8, prose down on every arm; the lattice q is top-k-truncated, unlike MTP's full-vocab head where this measured +5–15pp |
| Adaptive draft depth v1/v2 | EMA-sized draft depth | v1 (accepted-count EMA): code −15%, rejected. v2 (tokens/step EMA): neutral, opt-in off |
| TurboQuant KV, Basalt draft shortlist | KV rotation / draft vocab slice | KV prefill collapse (42→7.3 tok/s); shortlist trades step time for deep acceptance — see `docs/methodology.md` |
| hc_mean DFlash2 tap (vs attn_mix) | alternate draft feature tap | Worse at r8 on every arm (code 84.0, prose 55.1, d5 acceptance 40.3% collapse); at r3 sharp prose peak 89.1 @d3/temp0 only (temp 0.1 → 64.9), code 97.0; one server wedge in probing |
| MoE top-r reduction below 3 | route top-2 experts | Speed without quality: gate 4/8, balanced/LRU/roman fail deterministically (ladder in §3.2b; r3 adopted opt-in, r4/r6 measured flat-to-moderate) |

Earlier kernel-level negatives (all reverted): submit batching (neutral),
GPU token embedding (neutral), sched splits (2.9/graph, sync ~0),
narrow/skip barriers (neutral / crash), allocator no-reuse (16.5 GiB
workspace), codegen epilogue fusion (slower: churn + AMD pipeline-create
cost), HC_UP_PRE Q4_K variant (neutral-negative; the Q8_0 original never
fired — `w_up` is Q4_K). Artifacts: `fa-f32acc-33725-20261215.tsv`,
`bufshare-34202-20261215.tsv`, `topk-34804-20261215.tsv`,
`wideblock-verify-20261215.tsv`, `solospec-carry-20261215.tsv`,
`depth-adaptive-moefused-20261215.tsv`, `decode-step-split-20261215.tsv`.

## 6. Reproduction

All commands below were measured on the reference box (RX 6700 10 GB,
i7-11700KF, 32 GiB RAM, Windows 11, Vulkan). Different hardware scales the
tok/s figures, not the procedure.

### 6.1 Prerequisites

- Windows 11, PowerShell 7 (`pwsh`), Git
- AMD GPU with Vulkan support; ≥8 GB VRAM recommended (10 GB for the numbers
  here; 8 GB can work with `-Lite`)
- ~55 GB free disk (model shards 47 GB + build tree)
- MSYS2 ucrt64 toolchain:
  `C:\msys64\ucrt64\bin\pacman.exe -S --needed mingw-w64-ucrt-x86_64-cmake mingw-w64-ucrt-x86_64-ninja mingw-w64-ucrt-x86_64-shaderc`
  (the build script checks for `glslc.exe` and reports what is missing)

### 6.2 Clone

The engine is a fork of llama.cpp, kept at the repo top level in `llama-fuse/`
(gitignored here; tracked on the fork remote):

```powershell
git clone https://github.com/kiazh/tokenmaxxing.git
cd tokenmaxxing
git clone -b tokenmaxxing-overnight-20261212 https://github.com/kiazh/llama.cpp.git llama-fuse
```

### 6.3 Model and LoRA

Default location `E:\models-ablit\stock\` (any path works with
`-Model`/`-Lora`):

- `Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf` + shard 2 —
  [unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)
  (`UD-IQ1_S/`), ~47 GB total
- `Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf` —
  [SC117/Qwen4-35B-A3B-abliterated-UD-GGUF](https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF)

Optional: replace shard 2's PLE n-gram table with the BF16 version
(`Qwen4-35B-A3B-ngram-BF16.gguf` from the same Unsloth repo) via hardlink —
measured neutral locally, retained in the reference setup for fidelity.

### 6.4 Build

```powershell
pwsh -File tools\build-fuse.ps1
```

Configures and builds `llama-server` into `llama-fuse\build-vulkan\bin\`
(~10–15 min). Fallback binary: `tools\build-qwen4-llama.ps1`
(build-tree source in `build\llama-qwen4\`).

### 6.5 Serve

```powershell
# Desktop shortcut "Turn On Qwen Server" (host-mode), or directly:
pwsh -File tools\qwen-serve.ps1 -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey <secret>
pwsh -File tools\qwen-serve.ps1 -Lite    # 3,080 MiB expert cache, for a busy desktop
pwsh -File tools\qwen-serve.ps1 -Max     # 4,000 MiB cache + depth 6 — headless host only (≈8,415 MiB)
pwsh -File tools\qwen-serve.ps1 -Frugal -SpecDraftMax 1   # prose mode (see Section 1)
pwsh -File tools\qwen-serve.ps1 -Frugal -TopR 3          # main profile default since Dec-16 (redundant; -TopR 0 = full-8)
pwsh -File tools\qwen-serve.ps1 -Frugal -ConfigOnly       # preview exact argv/env, no side effects
```

Endpoints: web UI + OpenAI-compatible API on `:8099` (loopback by default;
non-loopback binds require `-ApiKey`). Explicit `-Model <path>` /
`-Lora <path>` override defaults; `-Lora ''` serves the stock weights.

The launcher sets the measured host fixes: static expert pinning
(`tools\moe-pin.txt`), `GGML_LORA_DEVICE=1`, `GGML_SCHED_SYNC_ONCE=1`,
`GGML_VK_SUBGROUP32=1`, `GGML_VK_MUL_MAT_ID_GLU=1` (fused gate+up+swiglu
vec-id GLU, adopted; also opt-out), `GGML_QSA_KVROWS_PREFILL=1`,
`GGML_QSA_KVROWS_DECODE=1`, `GGML_QSA_CONV2SEG=1`, temperature clamp 0.2,
thinking off. I do not set `GGML_VK_GRAPH_REPLAY`, `GGML_VK_FUSION_CACHE`,
or `GGML_VK_DMMV_LARGE` — all measured neutral-to-regressing here (see
Methodology).

Workload tuning:

| Workload | Settings | Expected |
|---|---|---|
| Code generation/editing | `-Frugal` (depth 3 default; per-request `"speculative_n_max": 5` measured flat on a multi-prompt sweep) | 83–93 tok/s |
| Prose / chat writing | `"speculative_n_max": 1` or `2` per request (no restart) | ~55–62 tok/s |
| Maximum speed (opt-in) | `-Frugal -TopR 3` (+ `"speculative_n_max": 2` for prose) | 108 code / 70–79 prose tok/s (§3.2b) |
| Busy desktop / small VRAM | `-Lite` | lower cache, slower occupancy |
| Headless max throughput | `-Max` (no desktop) | gate ~82, occ@21K ~68 |

### 6.6 Verify

```powershell
pwsh -File tests\test-qwen-profile.ps1
python tools\code-eval.py --tag verify --n-predict 700 --seed 42 --extended
```

For a keyed server, set `QWEN_API_KEY` in the client environment.
`--extended` keeps the eight task prompts and adds behavioral cases. Omit it
to run the original cases. Use the same seeds for paired comparisons and
keep results from each suite separate. The launcher test checks the resolved
arguments, including routing defaults; it does not run the model.

### 6.7 Fast first response at 250K filled

1. **Same session:** the RAM prefix cache prefills only new tokens when the
   request resends the matching prompt/history prefix.
2. **After a restart:** restore the prebuilt checkpoint, then replay
   (§3.5). Save once at deep fill; restore only under the identical
   launcher configuration:

```powershell
# save (once, at deep fill)
Invoke-RestMethod -Method Post -ContentType application/json `
  -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=save
# restore (after restart with the SAME launcher config)
Invoke-RestMethod -Method Post -ContentType application/json `
  -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=restore
```

### 6.8 Troubleshooting

- *"A llama-server is already running"* — the launcher refuses a second
  instance. Stop the existing server first, then relaunch.
- Build fails on stale toolchain paths — `tools\build-fuse.ps1` pins MSYS2
  cmake/ninja explicitly; verify `C:\msys64\ucrt64\bin\ninja.exe` exists.
- OOM on load — drop to `-Lite` (3,080 MiB cache) or close GPU-heavy apps;
  Frugal needs ≈8,000 MiB free.
- Slow first tokens — normal: slot settle + expert cache warm-up; sustained
  numbers start after ~10 s.

## 7. Limitations

The 150 tok/s single-stream target is not met. The step decomposition
(Table 2) shows why: at fixed step cost, tok/s = accepted tokens / step
time, and acceptance is a drafter-training property. Every alternative
checkpoint I measured drafts worse (MTP stack baseline 69.6 fresh;
DSpark/EAGLE-3/SoloSpec adapters are not released for this base, and
training one needs datacenter BF16 capacity — 35B BF16 weights alone are
70 GB). Wide-block verification, the standard remedy on resident GPUs,
turns superlinearly expensive here because each verify row wakes new
streamed experts (§1). The remaining lever is bytes per step: a model
build that reads fewer bytes than the shipping UD-IQ1_S layout. Both
forms I tested fail: the custom RX6700 recipe (§3.7) reproduced that
layout exactly and therefore could not move the number, and the lean
all-IQ1_S-experts variant broke capability (gate 3/8).

## Companion documents

- **`docs/methodology.md`** — the harvest record: every external method
  considered, what it measured elsewhere, which constraint it touches, and
  the measured verdict (adopted / rejected / blocked), including DSpark,
  DFlash2, SoloSpec, TurboQuant, and Ada-KV.
- **`docs/autonomous-log.md`** — dated measurement log; every claim above
  traces to an entry plus a TSV artifact.
- `docs/cap-proof-2026-12-12.md` — step decomposition vs the 150 tok/s target.
- `docs/sub-8500-wall.md` — earlier wall-by-wall history (large archive in `docs/`).

## Repository map

- `tools/qwen-serve.ps1` — shipping launcher (Frugal/Lite/Max; pinning,
  LoRA-device, sync-once, wave32 envs; temp clamp; force-no-thinking)
- `tools/build-fuse.ps1` — builds the llama-fuse fork binary the launcher prefers
- `tools/code-eval.py` — executable 8-task gate (the quality bar)
- `tools/moe-pin.txt` — shipped top-48/layer static pin set
- `tests/test-qwen-profile.ps1` — launcher contract tests

## Credits

Qwen team (model, Apache-2.0) · Unsloth (UD quants) · SC117 (P3 abliteration
LoRA) · ggml-org llama.cpp (upstream moe-cache PR #33963; Vulkan backend) ·
sigmaSd (fuse fusions) · Aman Gupta / Pascal (buffer-sharing and scheduler
work measured in Section 5) · NVIDIA SoloSpec authors (schedule analyzed
in Section 5).
