# Methodology harvest record

Rule (from AGENTS.md): take the abstraction, not the artifact. For every external system:
what they measured, what mechanism produced it, which of my binding constraints it touches,
and my measured verdict here. RX 6700 10 GB, Qwen4-35B-A3B UD-IQ1_S + SC117 P3 LoRA,
moe-cache streaming, 250K context unless noted. Full dated evidence: `docs/autonomous-log.md`.

Binding constraints today: verify GPU execution ~19 ms/step (~100 GB/s effective of 384 peak),
host record ~16 ms/step, draft acceptance (τ≈3.6 at d3), expert streaming over PCIe.

## Adopted (mechanism ported, measured locally)

| Method (source) | Mechanism | Local result |
|---|---|---|
| moe-cache in-graph lookup (ggml-org PR #33963, ported to Vulkan) | assign/book/fill inside the graph; zero per-layer host syncs in decode | +20% vs host lookup (66.5 vs 55.3 fresh A/B) |
| sigmaSd qwen4exp Vulkan fusions (fork) | fused HC/GDN prologues, scale→silu chains | +20–26% vs build-tree binary, same prompt |
| Static expert pinning (local inversion of moe-cache LRU) | top-48 experts/layer by measured usage, never evicted | +6–11% decode, gate-clean |
| BF16 PLE shard swap (external evidence, local A/B neutral) | full-precision per-layer embedding table instead of quantized | Neutral locally; kept (disk-only cost) |
| vec-id token cap raise (ggml knob) | >8-row verify batches stay on MMV path instead of tiled GEMM cliff | +13% @K12, +8% @K24 (synth sweep); banked for long-block drafts |
| Wave32 subgroups (PR #12087 direction) | RDNA2 native wave width instead of driver-default wave64 | +3–9% fresh over two A/Bs, gate 8/8 — adopted (`GGML_VK_SUBGROUP32`) |
| LoRA-on-device + sync-once (local, found by phase timers) | adapter inherits streamed experts' host buft → 68 MB re-copied/graph; per-input full syncs | +17% fresh, gate 8/8 — adopted |

## Rejected after local measurement (mechanism noted; failure is local/regime-specific)

| Method | Their measurement / mechanism | Why it fails here (measured) |
|---|---|---|
| TurboQuant KV turbo3/4 (AtomicBot-ai) | WHT-rotated PolarQuant, ~4.3× smaller KV | Vulkan prefill collapse 42→7.3 tok/s by 5K tokens |
| DFlash2 block draft (+attn_mix port, PR #33695) | parallel block draft, 66–78% acceptance here | **Initially rejected, later adopted (2026-12-12)** — with the stock tap peak was 64.3 fresh < MTP d3 69.6–72.4 (MoE verify wakes more experts per row); with the **attn_mix tap** at depth 3 it became the shipping drafter (fresh ~90, gate ~101, prose ~61) |
| Baseten sa_spec (suffix automaton) | copy-based drafting, zero draft FLOPs | 55–64 tok/s vs MTP 83.6 on edit-class; acceptance too low off-copy |
| External MTP sidecar ± Q2_K head | separate draft process | 47.7/55.0 — process/context overhead dominates; embedded wins |
| CHiPS / hletrd / huihui baked abliterations | edited targets | CHiPS draft mismatch (30% acceptance); hletrd LRU 0/3 deterministic; huihui palindrome 0/4 |
| Jacobi block draft (local build) | guessed block refined by batched MTP passes | Batched draft ~3.2 ms/row (dequant doesn't amortize); guesses don't converge in 1–3 iters on fresh code |
| Adaptive EMA draft depth (local build) | EMA of accepted count sizes next draft | Lags content shifts; fresh 67.1–67.5 < fixed d3 72.4 |
| DMMV large workgroups (vk-evolve, RX 6800 XT/RADV) | bigger MMV workgroups spread work | −10% fresh on Windows proprietary driver (doesn't transfer from RADV) |
| Graphics-queue submissions (RX 7600/RADV +24%) | avoids compute-queue pipeline-change drain | 44.6 tok/s here — Windows driver inverts the result |
| Serialized submissions | submit+wait per batch | 38.8 tok/s (waits move into submit path, overlap lost) |
| Pipeline-parallel sched events | device-side event waits instead of host syncs | Reserve OOM fallback on this box (double compute buffers) |
| Suballocation 4 GiB (7900XTX Windows −78% cliff) | fewer, larger Vulkan buffers | No gain here (77.1→75.5) |
| Full-residency expert cache as speed lever | eliminates uploads | cache6000 (≈98% resident) occ decode unchanged 52.2 vs 51.3 — uploads ≈ 0 at shipping size; F2 prefetch killed by this control |
| Prune-208 experts (router-norm) | fewer expert bytes to stream | Gate cost; also incompatible with SC117 LoRA (assumes 256) |

## Blocked / not yet built (mechanism sound, local blocker named)

| Method | Their measurement | Blocker here |
|---|---|---|
| DSpark (parallel block + Markov head + confidence gate) | τ 3.2–6.2, +18–27% over DFlash/EAGLE-3; 129–136 tok/s on RTX PRO 6000 | No checkpoint for Qwen4-35B-A3B; training needs a 96 GB GPU (runtime already merged upstream) |
| EAGLE-3 linear head | 1.25–2.3× on resident GPUs | Sequential draft scaling; no EAGLE-3 checkpoint for Qwen4-35B-A3B was found in the 2026-12-12 sweep — projected ≤ current DFlash2 d3 on streamed MoE |
| Tree speculation (SpecInfer/JetSpec) | τ up to 10.8 at budget 256 (H100, resident) | No tree attention in llama.cpp; branches maximize distinct experts = worst case for moe-cache |
| Routing-aware draft admission (Cascade/S2-MoE) | +7–14% over static-K; S2-MoE 1.2–2.9× under offload | Unbuilt here; prob-only p-min grids measured noise — routing-priced variant is the untested form |
| Draft-phase expert prefetch (MoE-SpAc) | +42% at 17% cache ratio (4090, extreme constraint) | Full-residency control showed uploads ≈ 0 at my cache size — ceiling ~0 here |
| Ada-KV / DMS / EchoKV / Sim-LLM / KVLink | KV capacity/retention papers | Capacity is not my binder (q4_0 fits 250K in 1.72 GiB); DMS/EchoKV need training; Sim-LLM/KVLink are multi-node/multi-request |
| Fused gate+up+SiLU expert matvec (bc250/SYCL/OpenCL precedents) | gate+up one dispatch, +5.8% tg on RDNA1 | **Built here (IQ1_S variant), measured neutral** — fusion engages (gate 8/8), fresh 77.3 vs 78.5 off: forcing the F32 dual-A path forfeits MMVQ int-dot, eating the −400 dispatch savings. Kept opt-in (`GGML_VK_MUL_MAT_ID_GLU=1`); MMVQ-dual variant is the remaining form |
| Command-buffer replay (upstream PR #34011 port, `643fa60cb`) | capture/replay decode graphs | **Adopted** — replay engages on verify graphs (26 buffers), +1–3%, greedy-identical; later A/B on the fused stack measured ≤1–2% (quantize syncs limit replayability). Opt-out `GGML_VK_DISABLE_GRAPHS` |

## Adopted / rejected 2026-12-13 (prefill + fusion stack)

| Method | Mechanism | Local verdict (measured on RX 6700) |
|---|---|---|
| QSA kv_rows prefill (per-token gathered rows, `flash_attn_ext_rows` with one FA stream per query token) | Dense mask-scan FA in prefill dominates TTFT: sparse FA never engages for prefill shapes (`gqa_ratio==1 && N==1024` fails the Vulkan sparse gate), so every chunk scanned all KV. Gathering the indexer-selected rows per token makes prefill linear. | **Adopted.** 32.9K prefill 203s → 44–48s (~680 tok/s flat); 249K fill 370s at final ub1536 config (397s at ub1024); needle QA correct. Relaxing the sparse gate instead engages a compact path with decode-shaped index layout → wrong attention (needle 1098 vs 412). |
| LoRA-tail epilogue `[MUL_MAT, SCALE, ADD]` | Every LoRA'd matmul ends SCALE+ADD; fold scale into matvec push constant, bias via existing BIAS0 slot. | **Adopted.** 156 fewer dispatches/graph; greedy 2/3 identical (3rd near-tie @804); gate 7/8 ~97 tok/s. |
| GDN gated-norm fusion `[RMS_NORM, MULw, VIEW, SIGMOID, MUL]` | Sigmoid gate multiply as rms_norm epilogue (ADD_FUSION binding reused); gate contiguous at n_seqs=1 so flat indexing matches. | **Adopted.** 60 fewer nodes/graph; greedy **bit-identical** 3/3. |
| SSM conv two-segment + fused rollback store (`qwen4_ssm_conv2seg` custom op) | Read state/x segments directly in conv kernel; second kernel writes rollback slots (windows semantics) — eliminates CONCAT materialization + SET_ROWS store. | **Adopted.** Greedy bit-identical 3/3; needle correct; prefill −2.5%. Requires `n_rs_seq>0` windows path replication in-kernel. |
| PLE signed-sqrt gate into sum_rows epilogue | `sigmoid(sign(t)*sqrt(max(|t|,c)))` computed in the SUM_ROWS epilogue. | **Adopted** after dst bug fix (must write final SIGMOID tensor, not SUM_ROWS intermediate). Greedy 2/3 identical. |
| WO gate into MMVQ quantize | `x*sigmoid(gate)` computed inside Q8_1 activation quantize; prealloc_y cache preset tricks the matmul into skipping its own quantize. | **Adopted.** Bit-identical; fires only on non-LoRA wo layers (use-count). |
| Indexer pooled-key 3D rope adjacency + k_raw partial store | Keep pooled keys 3D so RMS_NORM_MUL_ROPE fires; write only raw half of cache rows via set_rows (pooled halves scattered before any read). | **Adopted.** −30 dispatches/graph combined; needle/gate validated. |
| Query-group indexer sharing (score 1 rep token per G, reuse top-k) | Indexer+topk ÷G during prefill. | **Rejected.** No prefill gain (47.5 vs 48.5s — indexer is not the residual slope) and needle retrieval breaks (1805 vs 412: reps miss needle pools for later group tokens). |
| Relaxed sparse-FA prefill gate (upstream #33836 shape) | Allow mask-compact sparse FA for large N. | **Rejected here.** 2× faster but wrong attention (needle near-miss chunk) — compact index layout assumes decode/GQA shapes. kv_rows is the correct prefill path on this backend. |
| f16 KV @128K | B70 community data: f16 KV 3× prefill vs q8_0. | **Rejected here.** 45.8s vs 44.0s q4_0 (their baseline was dense-mask prefill); VRAM 9,817 MiB at spill cliff. |
| New drafters: foobarbif RadixArk GGUF, incoai RadixArk finetune (direct safetensors→GGUF conversion written for the test) | Acceptance is the tok/s ceiling (code ~85%, prose ~32%). | **Rejected.** foobarbif neutral (83.4 fresh / 53.8 prose); incoai worse prose (49.7 @ 26% acceptance). Shipping attn_mix remains best measured. |
| Draft depth 4/5/6 defaults; probabilistic rejection for DFlash2 | More draft tokens/step; distribution-exact verify. | **Neutral.** Depth means flat across 3 code prompts (81.2/80.5/80.5); probabilistic identical to greedy-match for block-diffusion drafting (MTP gains do not transfer). |
| Trailing-scale MULTI_ADD pipeline selection fix | Latent bug: SCALE dst fetched 2-param pipeline for 12-buffer dispatch (assert). Fires only when optimizer groups ADD+SCALE adjacently. | **Fixed** (upstream-shaped one-line fix in fork). |
| K-store q4_0 in rms_norm kernel | Fuse K norm+rope+cache-store with in-kernel q4 quantization. | **Scoped out.** Requires rope-epilogue restructure for block amax + exact rounding parity vs cpy quantizer (AMD RNE pitfall history); ~10 nodes/graph not worth KV-corruption risk at depth. |

## Adopted / rejected 2026-12-14 (upstream ports + pin investigation)

| Method | Mechanism | Local verdict (measured on RX 6700) |
|---|---|---|
| PLE conv direct (upstream #34164 + #34476 BF16 conv_2d_dw), fork `cc762e095` | One depthwise conv (`ggml_conv_2d_dw_direct`) replaces im2col + mul_mat + permute chain in build_ple; PLE weight is F16 [4,8192]. | **Adopted** (probe-gated default). 32.9K needle prefill 42.7 s (770 tok/s) vs 44.0 s (748 tok/s) baseline = −2.7%; needle 412; 102K needle3 3/3; gate 8/8 at 82-95 tok/s. |
| QSA kv_rows decode env gate `GGML_QSA_KVROWS_DECODE=1`, fork `ffb3996bf` | Reuse build_qsa_sel_rows (per-token row lists + small mask) for decode (`n_tokens <= 32`, single-stream cache), dropping the dense [n_kv, n_tokens] mask. | **Adopted** 2026-12-14 after true-deep retest (earlier "left OFF" was based on a fresh-context probe artifact; corrected). True 249K depth (restored prefix, 500-tok prompt, 2 repeats): dense 72.22/73.14 (mean 72.68, draft 341/473) vs rows 77.43/78.65 (mean 78.04, +7.4%, draft 347/456); steps 159->153, eval step 43.3->41.9 ms (-3.3%). Recent-context retrieval 13033 correct; gate 7/8 twice + palindrome 2/3 reruns (temp-0.2 coinflip); fresh speed 81.8-86.3 in band; 102K needle3 3/3. Enabled by default in launcher. |
| moe-cache in-graph pin mask, branch `fix-pin` (commit `78dbd02fe`, **reverted** `b5d6a3bc9`) | Confirmed static pins were ignored in-graph (device assign had no pin mask; apply_pins only on host path). Fix wired pin mask into device assign (logged 1152/384/384 pinned experts). | **Rejected (reverted).** A/B: pin-on 78.4/75.9 tok/s vs pin-off 86.3/86.9 → honoring the stale top-48/layer pin set costs ~10% (steals 1920 slots of the 3072 MiB cache). Branch kept for reference. |
| Slot-restore LoRA config fix (fork `18bdb2206`) | Restored slot left `prompt.lora` empty; with the shipped `--lora` adapter launch_slot_with_task saw a LoRA change and cleared the restored cache, forcing full re-prefill. Restore now assigns `prompt.lora = params_base.lora_adapters`. | **Fixed + adopted.** True deep probe (exact templated prefix + question): restore 6.1 s then 1,562-1,587 tokens replayed from checkpoint at 247,897 in 3.1-3.5 s vs 350 s fresh prefill; recent-context answer `13033` correct. Corrects earlier "restore prefills only new tokens" claim (that probe was a prefix/LoRA-mismatch fresh run). |
| Unset env levers: `GGML_VK_HC_DOWN_NORM=1`, `GGML_VK_FORCE_MMVQ=1`, `GGML_VK_ENABLE_MEMORY_PRIORITY=1` | Opt-in fusion / MMVQ force / Vulkan memory priority. | **Neutral, none adopted.** Fresh speed-probe means: base 82.4/88.0 vs hcdn 82.5, force_mmvq 84.9, memprio 83.4; prose 50-56 on every arm. |
| Server checkpoint thinning (upstream #34101, fork `1181a3009`) | create_checkpoint only spaced old checkpoints once the list hit `n_ctx_checkpoints` (32); each hybrid checkpoint carries ~70 MiB of recurrent state, so every chat turn added one. Now keep current-task checkpoints, those in the last min-step (8192) tokens, the oldest one, and one per min-step span before that. | **Adopted.** 12-turn/24K-token chat: 31 -> 14 checkpoints, appendix 2,249.98 -> 1,014.56 MiB, slot 2.43 -> 1.22 GiB, save 1.93 -> 1.12 s; deep-slot restore/prefix replay verified (answer 13033). |
| Custom Basalt-style combo: IQ1_S main + IQ4_NL PLE shard | Use Basalt's IQ4_NL PLE choice with my fastest Vulkan expert layout; total model 21.3GB vs 50.7GB. | **Speed neutral, quality worse evidence -> kept BF16 PLE.** Fresh 83.1 tok/s, prose 52.5/55.4, gate 7/8 (coinflip), needle 412, 32.9K prefill 42.75 s. Artifact `code-ple-iq4nl.tsv`. |

## Adopted / rejected 2026-12-15 (MoE top-k reduction; custom model prep)

| Method | Mechanism | Local verdict (measured on RX 6700) |
|---|---|---|
| MoE expert reduction with Watch-Your-Norms calibration (upstream #34752, fork `1cc3a295e`, opt-in `--moe-norm-cal`) | Override `qwen4exp.expert_used_count` r<8; scale routed weights by top-r / top-8 probability mass (Eq. 4 token_alpha). | **Speed win, quality regression -> NOT default (opt-in only).** Fresh tok/s: r8 83.1 -> r7 88.8 (+6.9%), r6 95.4-96.1 (+15-16%), r4 97.9-103.6 (+18-25%). Prose 52.5/55.4 -> 61.8/63.7 at r4. Deep qa3: 78.04 (r8) -> 79.49 (r7) / 77.18 (r6) / 82.68 (r4). Quality: palindrome pass baseline 7/20 vs r7 1/20, r6 0/8, r4 0/5 (+roman fail once); other 7 gate tasks 5/5 at r8/r7/r6. Needle 412 and deep q3 13033 pass all. Artifacts `moe-topk-summary-20261215.tsv`, `moe-topk-gate-5x.tsv`, `moe-topk-pal-20x.tsv`, `moetop/`. |
| Custom RX6700 GGUF recipe (`tools/qwen4-rx6700.types`) | Hardware-optimal Vulkan type layout cloned from shipping IQ1_S + BF16 PLE (experts mixed IQ1_S/IQ1_M/IQ2_XXS/IQ2_XS, dense Q4_K/Q5_K/Q8_0, F32 norms, BF16 PLE); BF16 source shards 1+2 downloaded (SHA-verified) and shard3 assembled from local BF16 PLE tensor (verified byte-identical samples); quantized from BF16 with imatrix_unsloth. | **Built; no speed win -> not adopted as shipping model.** Quantize 12 min (48,353.18 MiB = dry run; 3 shards 4.40/4.68/38.15 GiB; type map 0 diffs vs shipping). Same-session A/B (slow session: shipping fresh 76.1): fresh 76.5 vs 76.1 (equal), prose 46.3/46.4 vs 49.2/52.3, gate 6/8 (pal+lru) vs 7/8 (pal), needle 412 both (prefill 46.2 vs 44.8 s), deep qa3 67.86 vs 72.82 at equal ms/step. Kept at `E:\models-ablit\custom\rx6700`. Artifacts `custom-rx6700-vs-ship-20261215.tsv`, `code-rx6700.tsv`, `code-shipbase.tsv`. |
| Windows quantize write chunking (fork `ca65f44b7`) | UCRT `fwrite`/`WriteFile` 32-bit count truncation makes a single write of an exact 4 GiB multiple spin forever (copy branch PLE slab = 8 GiB). Chunk every `fout.write` in <=1 GiB slices. | **Fixed + adopted in fork.** Custom quantize completed in ~12 min vs hung 4.5 h at tensor 912; output size matched dry-run exactly. Artifact `rx6700-quantize-20261215.log`. |
| DFlash2 reduced draft vocab (`d2t`, Basalt shortlist) | Slice draft `output.weight` to shortlist rows (40,282 base ids / 106,056 ids from Flash-Next draft subset mapped to Qwen4 via token string), add I64 `d2t` scatter to target vocab; engine support already present in fork. | **Measured, not adopted default.** Step time -3.2% (37.65 -> 36.45 ms/step greedy; prose greedy +2.8-4.9%, temp-0.2 prose +1.7-2.3%, gate 7/8 all arms), BUT 249K deep acceptance 347/456 (76.1%) -> 337/486 (69.3%), cancelling the gain (deep qa3 72.82/76.26 full vs 73.22/74.06 short40k, 73.47 short106k) and static shortlist changes fresh code acceptance. Artifacts `draft-vocab-shortlist-20261215.tsv`, `draft-vocab-deep-20261215.tsv`. |
| Per-layer MoE top-r override (`LLAMA_MOE_TOP_R`, fork `0a66c509d`, opt-in) | Env ranges `a-b:r` set `hparams.n_expert_used_arr[il]`; qwen4exp passes per-layer `n_expert_used(il)` into `build_moe_ffn`. Tested whether r7+`--moe-norm-cal` damage can be confined to half the layers. | **Measured, not adopted.** Sanity r4+cal 99.8 tok/s (override active). Base fresh 85.2 / pal 4/20; front7 fresh 88.0 (+3.3%) / pal 5/20; back7 fresh 85.5 (+0.4%) / pal 3/20. Partial gain is small and linear; quality difference is within noise at 20 samples. Artifacts `moe-layersweep-20261215.*`. |

## Adopted / rejected 2026-12-15 evening (decode-step instrumentation, depth curve, fused MoE)

| Method | Mechanism | Local verdict (measured on RX 6700) |
|---|---|---|
| Host phase timers for the DFlash2 draft override (fork `7fa22a1ad`, `GGML_SPEC_TIMING`) | `tm_guard` scopes around `draft()`, the block decode and the lattice walk; printed every 64 steps; complements `GGML_SRV_TIMING` (target process/sync/accept). | **Adopted (default off, diagnostics only).** Fresh code step 39.0 ms = target process 8.19 + target sync 27.16 + accept 4.65 + draft 4.45 (decode 1.16 + lattice sample 3.29) + hook 0.38. Verify compute, not host record, is the largest term. Artifact `decode-step-split-20261215.tsv`. |
| Depth sweep re-run on the shipping stack, temp 0.2, 2 runs/arm (`--spec-draft-n-max` 1/2/3) | tok/s = mean tokens per step / step time; step time is nearly depth-invariant on code, so each extra verify row is nearly free there. | **Curve, not a config change.** Code 66.3 / 79.7 / 83.7 at d1/d2/d3; prose 54.6 / **60.9** / 54.4. Prose prefers d2 (+11.8%), code prefers d3 (-4.9% at d2). Use `speculative_n_max` per request for prose-only clients. Artifact `depth-adaptive-moefused-20261215.tsv`. |
| Per-sequence adaptive draft depth (`GGML_SPEC_ADAPTIVE`, fork `7fa22a1ad`, opt-in) | EMA of tokens/step (`1 + n_accepted`); when it falls below `frac*n_max` the deepest slot is dropped for that sequence, so prose drafts d2 while code keeps d3. | **Measured, not adopted (neutral).** v1 (EMA of accepted count, decay 0.5) clipped code to 70.2 tok/s -> rejected. v2 (EMA of tokens/step, decay 0.9, frac 0.80): code 83.2-83.3, prose 55.7-56.0 vs 54.4 fixed d3. Prose sat at d2 for 64/66 blocks yet gained only 2.5% because a mid-request depth switch changed acceptance (mean len 1.77 vs 1.91 at fixed d2). Opt-in and off by default. |
| Upstream #33745 fused Vulkan MoE expert kernels (branch `moe-fused-33745`, `05b7ec531`) | One kernel per FFN half: gate+up with the GLU in-kernel, down with the expert sum; covers F32/F16/BF16/F8/Q1_0..IQ4_NL incl. my IQ1_S/IQ1_M/IQ2_XXS/IQ2_XS (25 type variants), env kill switch `GGML_VK_DISABLE_MOE_FUSION`. | **Ported; speed-neutral here -> not merged to the shipping branch.** No-spec decode (content-independent): 56.5/57.7 tok/s fused vs 56.7/57.7/57.6/57.7 unfused. With speculation: code 83.9/84.8 fused vs 83.7 baseline. Greedy output differs from the unfused path (different summation order) but is valid, so the kernel really runs. On RDNA2 at 1.85 bpw the step is verify-bandwidth bound, and the fused shader does not reduce bytes. Port required resolving a real merge hazard: the PR's shared `unary_ops.glsl` dropped this fork's `PRE_SCALE` term in `op_silu`, which silently corrupted every model output (fixed on the branch). |
| Upstream #33725 FA f32 O accumulator (branch `fa-f32acc-33725`, `9c68a4009` + trace `06cd3b372`) | `O_TYPE` follows `ACC_TYPE` so the unnormalized P*V running sum is f32 in f32acc builds (scalar and coopmat1), matching the `GGML_PREC_F32` the graph forces; shmem accounting updated; env-gated `GGML_VK_FA_TRACE` added to dump the chosen FA path/tile. | **Ported, measured, NOT adopted (speed cost, no measured quality gain).** My path is always f32acc, so the f16 O accumulator was live. Two binaries, same session, interleaved: short code d3 **83.3/83.7 base vs 74.6/74.9 f32-O (-10.5%)**; 500-token arms 86.3/87.2 vs 73.5/74.2 (-15%); no-spec decode neutral (58.2/58.9 vs 58.0/58.5); deep 249K qa3 **73.7 vs 75.6** (draft 347/456 vs 351/443) with equivalent output. `GGML_VK_FA_TRACE` shows both arms pick the same tuning (`FA_SCALAR`, Br4/Bc32/rs4/gqa4), so this is the f32 PV register/shared footprint in the decode shader, not a path fallback. Precision mattered theoretically (f16 running sum), not measurably here: V is q4_0-dequantized and bounded, so no saturation in my regime. Kept on the branch as an artifact; trace commit kept on the shipping branch. Artifact `fa-f32acc-33725-20261215.tsv`. |


| Upstream #34202 shared scheduler compute buffers (branch `bufshare-34202`, tip `3dc271343`; includes dependency #34398 `3ce19c8af`) | Draft context becomes a child scheduler allocating its graphs in the target's compute buffers (gallocr buf-pool sharing, generation counter); only one scheduler uses the buffers at a time, switching synchronizes the previous user. All 14 commits cherry-picked clean onto shipping; my `GGML_SCHED_SYNC_ONCE` hoist verified intact. | **Ported, measured, NOT adopted (-2.9% speed for 128 MiB).** Compute buffers (`-lv 4` sched_reserve lines): base Vulkan0 736.37 + 62.92 + 62.92 MiB (target + two draft ctxs) growing to 796.37+125.84; bufshare 736.37 shared growing to 796.37 — saving **127.8 MiB** total (not upstream's ~645 MiB; my draft graph is small). Same-session interleaved A/B, acceptance identical (346/457, mean len 3.26): **11.35 ms/tok base vs 11.68-11.69 ms/tok bufshare, both pairs, both calls** (+1.1 ms/step from the partner-sync on each target<->draft alternation). 128 MiB does not buy anything at my headroom (~2 GiB free) and a +128 MiB moe-cache is unmeasurable. Kept on branch as artifact. Artifact `bufshare-34202-20261215.tsv`. |


## Standing rules learned

- Every number needs a raw artifact + log entry; single-run gate swings at temp 0.2 are expected
  (judge on repeats). Label Parsec/desktop state with every benchmark.
- Linux/RADV and Windows proprietary-driver results routinely invert sign (DMMV_LARGE,
  graphics queue). Measure on this box or don't claim it.
- Resident-GPU speculation results (verify marginal ≈ 0) do not transfer to streamed MoE,
  where each verify row wakes new experts. Measure the K-sweep before believing τ projections.
- Perf-logger dispatch sums in ggml-Vulkan sample one node per graph — never use them as
  GPU-time totals. Phase timers in the actual loop (env-gated in `llama-fuse`) are the truth.
