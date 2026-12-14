# Research sweep 2026-12-14 — portable upstream PRs, unset env levers, slowdown hunt

Fork HEAD `8dc046032`; fork base upstream commit `7a7142b20` dated **2026-12-04**, so PRs merged
2026-12-07..14 are NOT in the tree. Everything below is from the 2026-12-14 subagent scan
(GitHub search API + code reading) and the slowdown investigation.

## 1. Upstream llama.cpp PRs merged >= 2026-12-07 worth porting

| PR | What | Relevance | Effort |
|---|---|---|---|
| #34164 | `qwen4exp: use ggml_conv_2d_dw_direct for the PLE conv` — replaces im2col+mul_mat with one depthwise conv. Upstream Vulkan: ub512 2197→20 µs, ub2048 8873→91 µs (5090); 3643→62 / 14824→311 µs (4070). Fork still at `src/models/qwen4exp.cpp:1693-1715` `ggml_im2col + ggml_mul_mat`, called every ubatch and every decode/draft step. | **HIGH** for prefill/TTFT (PLE conv runs every ubatch) + a few fewer dispatches per decode step | S–M (Vulkan `CONV_2D_DW` exists: `ggml-vulkan.cpp:11652,14865,15689`) |
| #34476 | `vulkan: add bfloat16 support for conv_2d_dw` (needed if PLE conv weight is BF16) | MED–HIGH with #34164 | S |
| #33007 | `qwen4exp: attend to the QSA selection through K/V row lists` — internal `top_k_rows` op emits per-token row lists + small per-row mask for decode AND drafts; constant graph nodes at any cache size. Upstream decode: 65K 115.3→120.7, 131K 107.7→114.9 tok/s (RTX PRO 6000). Fork has kv_rows **prefill only** (`n_tokens > 32`); decode still writes a `[n_kv, n_tokens]` mask per QSA layer per step via `ggml_top_k_mask` (`qwen4exp.cpp:916-922`). | **HIGH** at 250K decode (traffic + dispatch) | M–L (Vulkan custom-op port; fork has infra) |
| #34101 | `server: thin out old context checkpoints by min-step spacing` — fork default 32 checkpoints (`common.h:670-673`), spacing only once full (`server-context.cpp:2727-2730`); checkpoints are appended to slot save files. Upstream cites Qwen4-35B-A3B hybrid state bloat. | MED–HIGH for multi-turn TTFT / RAM prompt cache / slot file size | S (1 file, +25/-17) |
| #30738 | `vulkan: dequant+transpose fast path for Q4_0 KV in FA` — only helps dense non-kv_rows quantized-KV layers with large N (conditional; decode/short rows unaffected) | LOW–MED | S |
| #34398 | `ggml: grow the scheduler in place` — fewer graph-realloc churn (serve log shows `graph reallocs = 1/1` per request, 21 during 32.9K prefill) | LOW–MED | S |
| #33704 | `vulkan: dequantize once per row in mul_mat_vec` (K_PER_ITER==8 path; IQ1_S experts take MMVQ int-dot, so only other matvecs) | LOW–MED | S |
| #33170 | topk_moe expert count power-of-two (256 experts ≈ -0.9%..+0.1%) | LOW | – |
| #33639 / #34679 / #33024 / #34371 | shader on-demand compile / misaligned vector MUL_MAT_ID / BF16 MUL_MAT result / Q5_* KV transpose | LOW or N/A | – |

## 2. Unset env levers in the fork (qwen-serve.ps1 does not set these)

| Env | Meaning / anchor | Why try |
|---|---|---|
| `GGML_VK_HC_DOWN_NORM=1` | opt-in `[RMS_NORM, MUL, MUL_MAT(Q8_0)]` fusion (`ggml-vulkan.cpp:16937-16960`) | old noisy +6.7 fresh measurement, never retested on current fused stack |
| `GGML_VK_KEEPALIVE=<sec>` | thread doing tiny device-local memset periodically (`:20118-20140`) | keeps GPU clocks/power state up between requests |
| `GGML_MOE_CACHE_STATS=<file>` | per-layer/expert usage dump every 64 plan() calls + prints `moe-cache: N pinned experts in this group` (`llama-moe-cache.cpp:118-126,155`) | verify pins actually load/apply; measure cache hit rate |
| `LLAMA_MOE_CACHE_IN_GRAPH=0` | forces host lookup path (`:1251-1252,1423-1456`) — the only path where the static pin mask is consulted in `candidate()` (`:278`) | A/B whether pinning is active today |
| `GGML_VK_FORCE_MMVQ=1` / `GGML_VK_DISABLE_MMVQ=1` | MMVQ auto-selection override (`ggml-vulkan.cpp:6042-6045`) | likely neutral; IQ1_S experts already MMVQ |
| `GGML_VK_HC_DOWN_ROWS=N` | rows/WG for hc_down_norm_q8_0 (default 4) | occupancy tuning |
| `GGML_VK_ENABLE_MEMORY_PRIORITY=1` | VK_EXT_memory_priority (`:5099-5103`, `ggml-vulkan-buffers.cpp:99`) | keep cache resident vs desktop allocations |
| `LLAMA_ATTN_ROT_DISABLE=1` | drops Hadamard attention rotation on quantized K/V (`llama-kv-cache.cpp:303-333`; applied in `qwen4exp.cpp:963-980,1160-1178`) | removes dispatches per attention layer — **quality trade on q4_0 KV**, gate before speed |
| Timing (diagnostics): `GGML_SPEC_TIMING`, `GGML_SRV_TIMING`, `GGML_CTX_TIMING`, `GGML_VK_SYNC_TIMING`, `GGML_VK_RECORD_TIMING`, `GGML_VK_FENCE_TIMING`, `GGML_VK_REPLAY_DEBUG`, `GGML_VK_CAPTURE_DEBUG` | phase timers (`common/speculative.cpp:2092`, `llama-context.cpp:1857`, `ggml-vulkan.cpp:16564,18654,351,15928,18704`) | split the step (yesterday: process 4.6 / draft 10.8 / verify 34 / accept 4.5 ms; fence ~19 ms) |
| Opt-outs (A/B controls): `GGML_VK_GDN_GATE_DISABLE`, `GGML_VK_PLE_GATE_DISABLE`, `GGML_VK_WO_GATE_DISABLE`, `GGML_VK_LORA_TAIL_DISABLE`, `GGML_VK_DISABLE_GRAPHS`, `LLAMA_DFLASH_DEV=0`, `LLAMA_FUSED_INDEXER_DISABLE`, `LLAMA_GRAPH_REUSE_DISABLE` | … | regression isolation |

## 3. Ranked bigger ideas (not previously rejected)

1. **Static pinning may be inactive in the in-graph path — potential +6–11% decode.**
   `llama-moe-cache.cpp:278` excludes pinned keys only in host `candidate()` (called from host `plan()`, `apply_pins()` at `:326`). Device-side in-graph ops (`ggml_internal_cache_assign/book/fill`, `ggml-vulkan.cpp:9631-9765`; `internal_cache_assign.comp`) have **no pin mask**. In-graph is used for every ubatch with `n_tokens <= 256` (`:1084,1794-1798`) — i.e. decode/draft/verify and short prefills. Tests: `GGML_MOE_CACHE_STATS`, grep stderr for `moe-cache: N pinned experts` after a >256-token prefill; A/B `LLAMA_MOE_CACHE_IN_GRAPH=0`; if confirmed, add pin protection to the device assign shader.
2. **Port #34101 checkpoint thinning + tune prompt-state defaults** — fork default 32 checkpoints, spacing only when full; checkpoints appended to slot saves. Test `-CtxCheckpoints 0/1/4`, `--cache-ram`, `--cache-idle-slots`; measure slot file size + restore.
3. **Extend QSA row-list attention to decode/drafts (#33007 form)** — today decode builds a full `[n_kv, n_tokens]` F16 mask per QSA layer per step + FA sparse compact scan; upstream decode +5–7% at 65–131K.
4. **PLE conv direct (#34164 + #34476)** — one depthwise conv instead of im2col+mul_mat chain, every ubatch + every decode/draft step.
5. **Requantize the shipped dymoo attn_mix Q8_0 drafter itself** (Q6_K/Q5_K_M/Q4_K_M via `llama-quantize` on a copy) — only *other* drafter checkpoints were quantized before. Draft weights 431 MiB read per draft pass; expected 0–2%, S effort; gate acceptance + prose.
6. **QSA kv_rows small-N threshold** — live log shows follow-ups with 39–60 new tokens taking 0.51–0.67 s prompt eval (76–90 tok/s, 11–13 ms/token) vs 675 tok/s at ub1536 — small ubatches run the `n_tokens > 32` kv_rows path (one FA stream/token) which is inefficient at small N. Raising threshold (64/128/256) is a one-line A/B (needle/correctness at boundary).
7. **`LLAMA_ATTN_ROT_DISABLE=1` env A/B** — trade q4_0 KV rotation for fewer dispatches; gate quality.
8. **Residual hand-fusions** — after the adopted fusion stack, remaining classes logged: UNARY_EW 646/graph, ADD 295, MUL 159, CONCAT 59, FILL 42, REPEAT 35, PAD 28 (pre-stack census, log 9668).

## 4. Slowdown hunt 2026-12-14 — unresolved (status at time of writing)

Measured today: fresh speed-probe 67.7–70.7 (several restarts), Fib spot 69.7–78.6 vs yesterday
85–91; prefill 32.9K needle 49.1 s vs 44.0 s yesterday (−11%); gate 8/8 mean 75.67 (audit) vs
95.1 yesterday. Acceptance only slightly lower (70–82% vs ~82–85%).

Ruled out (measured):
- VRAM pressure: after closing Chrome/Spotify/Discord + explorer restart: still 68–70; ctx 131K
  (server 6790 MiB, ~1.8 GiB free): 70.5; cache 2048: 64.8 (confounded but no gain).
- Priority: Normal 67.9 vs High 70.5 (noise). Power plan Ultimate; CPU turbo ~5 GHz (140%).
- Capture/replay off (`GGML_VK_DISABLE_GRAPHS=1`): 68.9 (same). 
- curl downloads: paused → 74.5 once then 68.7 (noise). Sustained-load warmup: 67.5.
- Raw GPU kernel: test-backend-ops TOP_K 128x1024 k=8 = 6.44 µs today vs 6.39–6.41 yesterday (same).
- Not HVCI (0). VBS running (status 2, services 0). Driver unchanged: 32.0.21045.29003 (2026-11-16), HAGS on (HwSchMode=2).
- Not the launcher `-ot` merge or High-priority edit (slowdown predates both; audit measured 67.8 before the edits).
- ADL (atiadlxx.dll) context creates OK but OverdriveN perf/temperature returns -8 (unsupported) — couldn't read GPU clocks/temp directly.

Still open: after-boot OS/driver/GPU-clock state (awaiting a user reboot test); static-pin/in-graph
hypothesis (§3.1); ADL unsupported → no direct clock reading.

Reboot test pending (last boot 2026-12-14 08:51:32; slowdown present at 13:52 audit).
