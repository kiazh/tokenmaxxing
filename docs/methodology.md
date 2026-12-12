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
| DFlash2 block draft (+attn_mix port, PR #33695) | parallel block draft, 66–78% acceptance here | Peak 64.3 fresh < MTP d3 69.6–72.4 (MoE verify wakes more experts per row) |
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
| EAGLE-3 linear head | 1.25–2.3× on resident GPUs | Sequential draft scaling; AngelSlim checkpoint exists — projected ≤ current d3 on streamed MoE |
| Tree speculation (SpecInfer/JetSpec) | τ up to 10.8 at budget 256 (H100, resident) | No tree attention in llama.cpp; branches maximize distinct experts = worst case for moe-cache |
| Routing-aware draft admission (Cascade/S2-MoE) | +7–14% over static-K; S2-MoE 1.2–2.9× under offload | Unbuilt here; prob-only p-min grids measured noise — routing-priced variant is the untested form |
| Draft-phase expert prefetch (MoE-SpAc) | +42% at 17% cache ratio (4090, extreme constraint) | Full-residency control showed uploads ≈ 0 at our cache size — ceiling ~0 here |
| Ada-KV / DMS / EchoKV / Sim-LLM / KVLink | KV capacity/retention papers | Capacity is not our binder (q4_0 fits 250K in 1.72 GiB); DMS/EchoKV need training; Sim-LLM/KVLink are multi-node/multi-request |
| Fused gate+up+SiLU expert matvec (bc250/SYCL/OpenCL precedents) | gate+up one dispatch, +5.8% tg on RDNA1 | **Built here (IQ1_S variant), measured neutral** — fusion engages (gate 8/8), fresh 77.3 vs 78.5 off: forcing the F32 dual-A path forfeits MMVQ int-dot, eating the −400 dispatch savings. Kept opt-in (`GGML_VK_MUL_MAT_ID_GLU=1`); MMVQ-dual variant is the remaining form |
| Command-buffer replay (upstream PR #24720 direction) | capture/replay decode graphs | Not in this tree; record is ~5.3 ms/graph (fusion checks 1.4 ms cacheable now) |

## Standing rules learned

- Every number needs a raw artifact + log entry; single-run gate swings at temp 0.2 are expected
  (judge on repeats). Label Parsec/desktop state with every benchmark.
- Linux/RADV and Windows proprietary-driver results routinely invert sign (DMMV_LARGE,
  graphics queue). Measure on this box or don't claim it.
- Resident-GPU speculation results (verify marginal ≈ 0) do not transfer to streamed MoE,
  where each verify row wakes new experts. Measure the K-sweep before believing τ projections.
- Perf-logger dispatch sums in ggml-Vulkan sample one node per graph — never use them as
  GPU-time totals. Phase timers in the actual loop (env-gated in `llama-fuse`) are the truth.
