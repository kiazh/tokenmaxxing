# tokenmaxxing — Qwen4-35B-A3B at 250K context on a 10 GB RX 6700

Local inference of Qwen4-35B-A3B (35B MoE, 3B active) at a **250,112-token window** on an
RX 6700 (10,224 MiB), i7-11700KF, 32 GiB RAM, Windows + Vulkan — with the desktop still usable.
Every number below is measured on this box (Parsec on, desktop loaded unless noted); raw
artifacts in `results/raw/qwen/`, dated evidence in `docs/autonomous-log.md`.

## Results (shipping configuration, updated 2026-12-15)

| Workload | tok/s | Draft acceptance | Notes |
|---|---:|---:|---|
| From-scratch code, sustained 400 tok | **83-93** | 75.6% (mean len 3.27 @d3) | DFlash2 attn_mix depth 3 |
| Executable code gate (8 tasks) | **7-8/8**, tasks 89-100 (mean 95.1) | ~85% | Per-task isolated runs (`results/raw/qwen/code-final2-*.tsv`); palindrome at temp 0.2 is a coinflip |
| Prose (400 tok, temp 0.2, depth 3 / depth 2) | **54.4-54.8 @ d3**, **60.9-61.0 @ d2** (2026-12-15, 2 runs each) | 32% @ d3, 45% @ d2 | Prose prefers depth 2; code prefers depth 3 (83.7 vs 79.7). The 4th verify row is nearly free on code and ~11% of the step on prose. Acceptance is the gap, not the hardware |
| Decode @249K filled | **74-79** (78.0 Dec-14 repeats 77.4/78.7; 74.5/77.0 Dec-15 interleaved pairs; 72.7 dense-mask on same prompt, **+7.3%**) | 341→347/456 drafted | True-deep 500-token prompt via restored prefix; QSA row-list decode (`deep-decode-rows-20261214.tsv`) |
| Prefill (kv_rows + PLE conv direct) | **~675-770 tok/s flat**; 32.9K in 43s (42.7s post-PLE-conv), **249K cold fill 370s** | - | Was quadratic (~92 min projected) before the kv_rows fix; 397s at the older ub1024 config |
| TTFT after restart @249K | **6.1s slot restore + 3.1-3.5s checkpoint replay** (prebuilt `slots/deep249k.bin`) | - | 1,562-1,587 tokens replayed from latest usable checkpoint vs 350s fresh prefill; requires matching token prefix + LoRA config (restore fix 2026-12-14) |
| Quality gate | 16K QA **9/10** (identical at top_k 1024 vs 2048, `qa-topk1024.tsv`); 100K multi-needle 3/3 at top_k 1024/512/256 (`needle-qa.tsv`); 249K adversarial needles 1/3 at both 512 and 1024 (depth-intrinsic); 8-task gate 7/8 twice with decode rows on + palindrome 2/3 reruns (`code-decrows*.tsv`) | - | `results/raw/qwen/` |

Read tok/s together with acceptance: code drafts at ~85% because code is predictable;
prose drafts at ~30-33% because it is not, and tok/s follows acceptance almost linearly.
Expert-cache hit rate couples the same way (the static pin set was fit on code-heavy
usage — a top-64 profile covered 79% of code-workload selections and the shipped pins
are top-48/layer; prose routing is less covered, and in-graph hit counters are not
exposed, so I report acceptance, measured from server logs, as the workload-coupling rate).

Prose-heavy use: DFlash depth is the knob - the 2026-12-15 sweep (temp 0.2, 400 tok,
2 runs/arm) measures depth 2 at **60.9 prose / 79.7 code** and shipping depth 3 at
**54.4 prose / 83.7 code**; depth 5+ bleeds prose (43-47). Probability
truncation does not substitute: it raises acceptance rate but loses tokens/step at the
same rate - measured neutral-negative on prose.

### Decode step budget, measured 2026-12-15

Env-gated host timers (`GGML_SPEC_TIMING`, `GGML_SRV_TIMING`) now split a decode step on the
shipping config (fresh code prompt, depth 3, 4-row verify):

| Phase | ms/step |
|---|---:|
| target process (record + submit) | 8.2 |
| target verify GPU wait (`tgt_sync`) | 27.2 |
| accept / rollback | 4.7 |
| draft pass (block decode + lattice sample) | 4.5 - of which decode 1.2, sample 3.3 |
| process hook (target features for the drafter) | 0.4 |

Verify compute is the largest term, not host record. The same step produces 3.27 tokens on
code (75.6% acceptance) and 1.96 on prose (31.9%), so tok/s tracks acceptance at fixed step
cost: 83.7 code = 3.27/39.0 ms, 54.4 prose = 1.96/35.7 ms.

Depth sweep on that binary (same session, temp 0.2, 400 tok, 2 runs per arm):

| `--spec-draft-n-max` | code tok/s | prose tok/s | code mean len | prose mean len |
|---:|---:|---:|---:|---:|
| 1 | 66.3 | 54.6 | 1.87 | 1.9 |
| 2 | 79.7 | **60.9** | 2.66 | 1.91 |
| 3 (shipping) | **83.7** | 54.4 | 3.27 | 1.96 |

Per-sequence adaptive depth (`GGML_SPEC_ADAPTIVE=1`, EMA of tokens/step, drop the deepest
slot when it stops paying) was built and measured: code 83.2, prose 55.9 - **neutral**, so it
is opt-in and off by default. Upstream `#33745` (fused Vulkan MoE gate+up / down+sum, covers
IQ1_S/IQ2_XXS) was ported with a kill switch and measured **speed-neutral** here: no-spec
decode 56.5-57.7 tok/s on and off (2 runs each) - the step is verify-bandwidth bound on
RDNA2 at 1.85 bpw, not dispatch bound. Kept on branch `moe-fused-33745`.

Four more upstream candidates were ported and measured the same way (all kept as branches,
none merged): `#33725` (FA output accumulator in f32) costs **-10.5%** on short code
(83.3/83.7 -> 74.6/74.9) with no deep gain - the f16 running sum never saturates with
q4_0-bounded V here; `#34202` (target/draft scheduler compute-buffer sharing) saves
**128 MiB** VRAM but costs **-2.9%** step time from the partner synchronize every
target<->draft switch; `#34804` (Vulkan top-k rework) is **-7.5% deep @249K** (74.5/77.0 ->
70.1/69.9) because its tie-break changes equal-score sparse selections and costs acceptance.
NVIDIA's **SoloSpec** self-drafting schedule (32-token blocks, LoRA-on draft pass) does not
transfer to streamed MoE: verify rows are superlinear here (step 39.0 ms @4 rows, ~83.7 @8,
~168 @16 - each row wakes new experts), and its verifier carry-over seeding ported into
DFlash2 untrained drops acceptance 75.6% -> 55.4% (SoloSpec trains its adapter with exactly
that seeding; the cold transplant is off-distribution). Artifacts:
`fa-f32acc-33725-20261215.tsv`, `bufshare-34202-20261215.tsv`, `topk-34804-20261215.tsv`,
`wideblock-verify-20261215.tsv`, `solospec-carry-20261215.tsv`.

Baseline at session start on the same file: 69.6 fresh, 77.6 gate (MTP stack).
Today's shipping (DFlash2 drafter + indexer top_k 1024 + fused gather-score indexer +
kv_rows prefill + decode + LoRA-tail/GDN/PLE/conv2seg/WO-gate fusions + slot-restore
LoRA fix): fresh ~83-93, gate 7-8/8 at ~95 mean, prose 54.4@d3 / 60.9@d2. The 150 tok/s target is not met single-stream; measured
decomposition (2026-12-15, table above): the step is **verify-bandwidth bound**, not
dispatch- or ALU-bound - 27.2 ms of the 39.0 ms step is the verify GPU wait streaming
weights+KV at 1.85 bpw. Rows 1->4 cost only +1.5 ms total, but the cost turns superlinear
past 8 rows (each row wakes new streamed experts: ~83.7 ms/step @8 rows, ~168 ms @16), so
wide-block drafting cannot pay here. The remaining lever is draft acceptance
(code ~85%, prose ~32% — a drafter-training property; every alternative checkpoint
measured worse). See `docs/autonomous-log.md` and `docs/methodology.md`.

## Guide — from clone to serving

Everything below was measured on the reference box (RX 6700 10 GB, i7-11700KF,
32 GiB RAM, Windows 11, Vulkan). Weaker/stronger hardware scales the tok/s
figures, not the procedure.

### 0. Prerequisites

- Windows 11, PowerShell 7 (`pwsh`), Git
- AMD GPU with Vulkan support ≥8 GB VRAM recommended (10 GB used for the numbers here;
  8 GB can work with `-Lite`)
- ~55 GB free disk (model shards 47 GB + build tree)
- MSYS2 ucrt64 toolchain for the build step:
  `C:\msys64\ucrt64\bin\pacman.exe -S --needed mingw-w64-ucrt-x86_64-cmake mingw-w64-ucrt-x86_64-ninja mingw-w64-ucrt-x86_64-shaderc`
  (the build script checks for `glslc.exe` and tells you if something is missing)

### 1. Clone both repos

The engine is a fork of llama.cpp, kept at the repo top level in `llama-fuse/`
(gitignored here; tracked on the fork remote):

```powershell
git clone https://github.com/kiazh/tokenmaxxing.git
cd tokenmaxxing
git clone -b tokenmaxxing-overnight-20261212 https://github.com/kiazh/llama.cpp.git llama-fuse
```

### 2. Download the model + LoRA

Default location `E:\models-ablit\stock\` (any path works with `-Model`/`-Lora`):

- `Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf` + `…-00002…` —
  [unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) (`UD-IQ1_S/`), ~47 GB total
- `Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf` —
  [SC117/Qwen4-35B-A3B-abliterated-UD-GGUF](https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF)

Optional: replace shard 2's PLE n-gram table with the BF16 version
(`Qwen4-35B-A3B-ngram-BF16.gguf` from the same Unsloth repo) via hardlink — measured
neutral locally, kept in the reference setup for fidelity.

### 3. Build the engine

```powershell
pwsh -File tools\build-fuse.ps1
```

Configures + builds `llama-server` into `llama-fuse\build-vulkan\bin\` (~10–15 min).
Fallback binary: `tools\build-qwen4-llama.ps1` (build-tree source in `build\llama-qwen4\`).

### 4. Serve

```powershell
# Desktop shortcut "Turn On Qwen Server" (host-mode), or directly:
pwsh -File tools\qwen-serve.ps1 -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey <secret>
pwsh -File tools\qwen-serve.ps1 -Lite    # 3,080 MiB expert cache, for a busy desktop
pwsh -File tools\qwen-serve.ps1 -Max     # 4,000 MiB cache + depth 6 — headless host only (≈8,415 MiB)
pwsh -File tools\qwen-serve.ps1 -Frugal -SpecDraftMax 1   # prose mode (see Results)
pwsh -File tools\qwen-serve.ps1 -Frugal -ConfigOnly       # preview exact argv/env, no side effects
```

Endpoints: web UI + OpenAI-compatible API on `:8099` (loopback by default;
non-loopback binds require `-ApiKey`). Explicit `-Model <path>` / `-Lora <path>`
override defaults; `-Lora ''` serves the stock (censored) weights.

The launcher sets the measured host fixes for you — static expert pinning
(`tools\moe-pin.txt`), `GGML_LORA_DEVICE=1`, `GGML_SCHED_SYNC_ONCE=1`,
`GGML_VK_SUBGROUP32=1`, `GGML_VK_MUL_MAT_ID_GLU=1` (fused gate+up+swiglu vec-id GLU,
adopted; also opt-out), `GGML_QSA_KVROWS_PREFILL=1`, `GGML_QSA_KVROWS_DECODE=1`,
`GGML_QSA_CONV2SEG=1`, temperature clamp 0.2, thinking off. Do not set
`GGML_VK_GRAPH_REPLAY`, `GGML_VK_FUSION_CACHE` or `GGML_VK_DMMV_LARGE` — all measured
neutral-to-regressing here (see Methodology).

### 5. Verify

```powershell
pwsh -File tests\test-qwen-profile.ps1            # launcher argv contract (15 checks)
python tools\code-eval.py --tag verify --n-predict 700   # executable 8-task gate vs :8099 (loopback, no key)
```

Expect (reference box): code gate 7–8/8 at ~95 tok/s mean, from-scratch code
85–93 tok/s, prose 53–65 tok/s (per-request depth 1–2 helps prose slightly).
Single gate runs at temp 0.2 swing ±1 task — judge on repeats; palindrome
greedy (temp 0) is the deterministic check.

### 6. Tuning by workload

| Your workload | Settings | Expected |
|---|---|---|
| Code generation/editing | `-Frugal` (depth 3 default is balanced; per-request `"speculative_n_max": 5` measured flat on multi-prompt sweep) | 85–93 tok/s |
| Prose / chat writing | `"speculative_n_max": 1` or `2` per request (no restart) | ~55–62 tok/s vs ~53 @ n3 |
| Busy desktop / small VRAM | `-Lite` | lower cache, slower occupancy |
| Headless max throughput | `-Max` (no desktop) | gate ~82, occ@21K ~68 |

### Fast first response at 250K filled

Cold prefill is linear since the QSA kv_rows fix (measured 2026-12-13 at shipping
config: 32.9K in 43s (42.7s with the PLE conv-direct port), full 249K fill in 370s at
~675 tok/s flat - previously ~92 min
projected under the old dense-mask scan). A prebuilt deep checkpoint
(`slots/deep249k.bin`, 2.12 GB) ships in the slots dir: restore it for an instant
249K-filled session:

1. **Same session:** the RAM prefix cache makes follow-ups prefill only the new
   tokens when the request resends the matching prompt/history prefix.
2. **After a restart:** restore takes 6.1 s at 249K filled (2.12 GB file, measured),
   then the server replays from the latest usable context checkpoint: measured
   3.1-3.5 s for 1,562-1,587 tokens when the prompt diverges just before the last
   checkpoint, instead of the 370 s cold fill. The request token prefix must match
   the saved slot's tokens (chat template included); the fork's 2026-12-14 fix also
   restores the server's LoRA config so the shipped `--lora` adapter no longer clears
   the restored cache.

   ```powershell
   # save (once, at deep fill)
   Invoke-RestMethod -Method Post -ContentType application/json `
     -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=save
   # restore (after restart with the SAME launcher config)
   Invoke-RestMethod -Method Post -ContentType application/json `
     -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=restore
   ```

   Caveat: a checkpoint is only valid under the identical server config
   (KV type / window / binary / speculative depth — the hybrid rollback-window state
   is saved in the slot); a mismatched file fails cleanly with HTTP 400.
   The checkpoint-thinning port (#34101) keeps multi-turn slots compact: measured
   12-turn/24K-token chat went from 31 to 14 checkpoints, slot file 2.43 to 1.22 GiB,
   and save 1.93 to 1.12 s (`ckpt-thin-20261214.tsv`).

### 7. Troubleshooting

- *"A llama-server is already running"* — the launcher refuses a second instance.
  Stop the existing server first (maintenance window), then relaunch.
- Build fails on stale toolchain paths — `tools\build-fuse.ps1` pins MSYS2
  cmake/ninja explicitly; if configure complains about a missing ninja, check
  `C:\msys64\ucrt64\bin\ninja.exe` exists.
- OOM on load — drop to `-Lite` (3,080 MiB cache) or close GPU-heavy apps;
  Frugal needs ≈8,000 MiB free.
- Slow first tokens — normal: slot settle + expert cache warm-up; sustained
  numbers start after ~10 s.

## Shipping configuration (current best)

| | |
|---|---|
| Model | Stock Unsloth **UD-IQ1_S** (256 experts, unpruned; `E:\models-ablit\stock\`) + **SC117 P3 rank-2 LoRA** at runtime — abliteration is a graph-level LoRA edit, not baked weights |
| Window | 250,112 tokens allocated |
| VRAM | ≈8,000 MiB class (Frugal); Max profile (4,000 MiB cache + d6) ≈8,415 MiB — headless host only |
| KV | q4_0 target + draft (≈1.7 GiB at 250K; only 10 of 40 layers carry KV — the other 30 are gated-delta-net with fixed 71 MiB recurrent state) |
| Experts | moe-cache 3,072 MiB GPU cache over host-pinned experts + static top-48/layer pinning; draft layer (`blk.40`) experts GPU-resident; CPU share 0 |
| Speculation | **DFlash2** drafter (`attn_mix` tap, Q8_0 431 MiB, depth **3** Frugal; depth **2** for prose-only use) - measured acceptance length **3.27 code / 1.96 prose** (75.6% / 31.9%); MTP fallback via `-SpecType draft-mtp` |
| Indexer | `indexer.top_k=1024` (Frugal/Lite): flips flash-attention dense->sparse above ~16K filled; 16K QA identical 9/10 vs trained 2048; fused gather+score indexer (exact scores, -93% indexer traffic at 250K) |
| Sampling | Temp clamped to 0.2 server-side, thinking off by default, `--min-p 0.05 --repeat-penalty 1.05` |
| Binary | [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp) `tokenmaxxing-overnight-20261212` (llama-fuse), incl. command-buffer capture/replay (PR #34011 port), QSA kv_rows prefill + decode row lists, LoRA-tail/GDN/PLE/WO epilogue fusions, two-segment SSM conv custom op, fused gather+score indexer, slot-restore LoRA fix, checkpoint thinning (PR #34101 port), env-gated phase timers (`GGML_SPEC_TIMING`/`GGML_SRV_TIMING`) and FA tuning trace (`GGML_VK_FA_TRACE`) |

## Method (what actually produces the numbers above)

**Budget first.** At 250K on 10 GB the question is where every megabyte goes: experts
(32B params — cannot all be resident), KV (10 layers only), the PLE n-gram table (mmap'd on
CPU, ~72 bytes/token), recurrent state (fixed). Context is a *capacity* problem, not a
bandwidth problem: decode is nearly flat 16K→250K filled at Frugal occupancy.

**moe-cache instead of whole-layer offload.** Experts stay pinned in host RAM; a 3,584 MiB
GPU cache holds the hot set; misses upload on demand. Assign/book/fill run **in-graph**
(upstream PR #33963 ported to Vulkan in my fork): measured +20% vs the host-lookup path
(66.5 vs 55.3 tok/s A/B). Stream-K splits long expert rows. CPU share is 0 — every expert
computes on the GPU.

**Phase timers before kernel work.** The current split (2026-12-15, table above) puts
27.2 ms/step in the verify GPU wait, 8.2 ms in target record+submit, 4.7 ms in
accept/rollback, and 4.5 ms in the draft pass - measured with env-gated timers in
the fork (`GGML_SPEC_TIMING`, `GGML_CTX_TIMING`, `GGML_SCHED_TIMING`, `GGML_SRV_TIMING`,
`GGML_VK_*_TIMING`, `GGML_VK_FA_TRACE`). That attribution found and fixed, in order:

1. **LoRA re-copy bug** — adapter tensors inherited the streamed experts' host buffer type,
   so the scheduler re-copied 68 MB host→device *every graph*. `GGML_LORA_DEVICE=1` places
   the adapter on the device buft. Copy inputs eliminated (156 → 0).
2. **Per-input backend synchronizes** — with pipeline-parallel off (moe-cache), every split
   input copy did a full `ggml_backend_synchronize`. `GGML_SCHED_SYNC_ONCE=1` hoists to one
   sync per backend per phase (bit cleared after each split's compute submission; the naive
   version dropped acceptance to 42% and was caught by the timers).
   Together: **fresh 64.3 → 75.1 tok/s (+17%), gate 8/8 mean 69.3 → 79.6**, same session.
3. **Wave32 subgroups** (`GGML_VK_SUBGROUP32=1`) — RDNA2 native wave width vs the Windows
   driver's wave64 default. Two A/Bs: fresh +3–9%, gate +3%, 8/8.

Kernel fixes that predate the timers: bit-exact 1×N IQ1_S `mul_mat_vec_id` (0 ULP, +3–4%),
16-column path fixing the 8-row Vulkan cliff (47.6 → 79.3 at depth 8), vec-id token cap
(`GGML_VK_VEC_ID_MAX_TOKENS=32` measured +13% at verify batches ≥12 — banked, no effect at d3).

**Speculation tuned by content.** Acceptance is the decode ceiling (~85% copy/edit, ~62%
unconditional from-scratch at depth). Depth 3 wins on code (83.7 vs 79.7 @d2, 2026-12-15
sweep); prose prefers depth 2 (60.9 vs 54.4 @d3) - use `speculative_n_max` per request.
Synthetic perfect-acceptance
sweeps (`--spec-synth-rates`) prove the sequential chain caps at ~104 tok/s even at 100%
acceptance (K=24) — the draft passes themselves are the wall. Depth re-swept after every
host fix; d3 remains optimal for code, d2 for prose.

**Sampling is a speed knob.** Thinking tokens draft at 20–40% acceptance vs ~85% direct —
thinking off by default (explicit `reasoning_effort=xhigh` still works), temperature clamped
server-side because the web UI otherwise overrides it to 1.0 (acceptance ~48%).

**Model choice by elimination, locally measured.** Four same-size abliterated candidates,
identical config (palindrome probe + executable gate + sustained speed): huihui palindrome
greedy 0/4; hletrd greedy 4/4 but LRU-case fails deterministically 0/3 (gate 6–7/8); CHiPS
gate 6–7/8 and draft acceptance collapses to 30% (edited target vs stock MTP draft);
**stock + SC117 P3 LoRA wins** (greedy 4/4, gate 7/8+8/8) because the LoRA applies in-graph
to target *and* draft — no mismatch.

**Drafter swap (the 2026-12-12 win).** The embedded MTP head drafts one token per pass;
a trained **DFlash2** block drafter (395M, 5 layers) drafts the block in one forward and
the target verifies it. Measured on the shipping binary at depth 3: fresh 79 -> 90 tok/s,
gate ~82 -> ~101, prose ~50 -> ~61, occupancy@21K ~51 -> ~58. Depth sweep: n1 too shallow
to pay verify cost, n5+ bleeds prose. The tap matters: the `attn_mix` feature (PR #33695
port) beats the `hc_mean` stock tap on code; `hc_mean` is better on prose at depth 2.
No DSpark checkpoint exists for this model (checked HF/GitHub 2026-12-12); an EAGLE-3
checkpoint exists for other bases but its sequential draft is projected below DFlash2
here (see Methodology).

**Step cost, re-measured.** Single-row decode costs 16.8 ms/token; a 4-row verify graph
fences at 18.3 ms - rows 1->4 add only 1.5 ms. ALU is ~4-5 ms of the step; the rest is
~2,859 dispatches, ~1,400 pipeline barriers, and host feed. The 2026-12-15 split (table
above) puts 27.2 ms of a 39 ms step in the verify wait and 8.2 ms in record+submit, which
is why kernel-level wins on gate+up/down+sum (`#33745`, measured neutral) do not move the
number: the bytes still have to arrive. Measured negatives (all
reverted): submit batching (neutral), GPU token embedding (neutral), sched splits
(2.9/graph, sync ~0), narrow/skip barriers (neutral / crash), allocator no-reuse
(16.5 GiB workspace), codegen epilogue fusion (slower: churn + AMD pipeline-create cost),
HC_UP_PRE Q4_K variant (neutral-negative; the Q8_0 original never fired - `w_up` is Q4_K),
fused MoE expert kernels (`#33745`, neutral), FA f32 output accumulator (`#33725`, -10.5%
short code), Vulkan top-k rework (`#34804`, -7.5% deep), scheduler compute-buffer sharing
(`#34202`, -2.9% for 128 MiB), SoloSpec wide-block schedule + untrained carry-seeding
(verify superlinear in rows; carry acceptance 75.6% -> 55.4%). Adopted: command-buffer capture/replay
(replay engages, +1-3%, greedy-identical).

**Benchmark hygiene.** Settle ~10 s after load, one GPU job at a time, desktop/Parsec state
recorded with every number, and quality judged by *executable* tests — a retrieval harness
cannot see token-level damage.

## Run it

See the Guide above (steps 3–5).

## Companion documents

- **`docs/methodology.md`** — the harvest record: every external method considered, what it
  measured elsewhere, which of my constraints it touches, and my measured verdict
  (adopted / rejected / blocked), including DSpark, DFlash2, TurboQuant, Ada-KV and friends.
- `docs/autonomous-log.md` — dated measurement log; every claim above traces to an entry + TSV.
- `docs/cap-proof-2026-12-12.md` — step decomposition vs the 150 tok/s target.
- `docs/sub-8500-wall.md` — earlier wall-by-wall history (large archive in `docs/`).

## Repo map

- `tools/qwen-serve.ps1` — shipping launcher (Frugal/Lite/Max; sets pinning, LoRA-device,
  sync-once, wave32 envs; temp clamp; force-no-thinking)
- `tools/build-fuse.ps1` — builds the llama-fuse fork binary the launcher prefers
- `tools/code-eval.py` — executable 8-task gate (the quality bar)
- `tools/moe-pin.txt` — shipped top-48/layer static pin set
- `tests/test-qwen-profile.ps1` — launcher contract tests

## Credits

Qwen team (model, Apache-2.0) · Unsloth (UD quants) · SC117 (P3 abliteration LoRA) ·
ggml-org llama.cpp (upstream moe-cache PR #33963; Vulkan backend) · sigmaSd (fuse fusions) ·
Baseten (sa_spec, Apache-2.0). Fork: [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp),
branch `tokenmaxxing-overnight-20261212`.
