"""Run the extended executable code gate over multiple fixed seeds and summarise.

Wraps tools/code-eval.py (same 8 tasks + extra cases, subprocess timeout, fixed seeds) so
configs are compared on the repo's 12-seed protocol (seeds 51-62) instead of one seed.

Usage:
    python tools/code-gate-multiseed.py --tag stock-nomlf --seeds 51-62
Writes results/raw/qwen/gate-<tag>/combined.tsv and summary.tsv
"""
import argparse
import csv
import json
import subprocess
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ROOT = Path(__file__).resolve().parent.parent


def parse_seeds(spec):
    seeds = []
    for part in spec.split(","):
        if "-" in part:
            a, b = part.split("-")
            seeds.extend(range(int(a), int(b) + 1))
        elif part.strip():
            seeds.append(int(part))
    return seeds


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", required=True)
    ap.add_argument("--seeds", default="51-62")
    ap.add_argument("--n-predict", type=int, default=700)
    ap.add_argument("--temp", type=float, default=0.2)
    ap.add_argument("--thinking", default="off")
    ap.add_argument("--thinking-budget", type=int, default=None)
    ap.add_argument("--outdir", default="")
    args = ap.parse_args()
    seeds = parse_seeds(args.seeds)
    outdir = Path(args.outdir) if args.outdir else ROOT / "results/raw/qwen" / f"gate-{args.tag}"
    outdir.mkdir(parents=True, exist_ok=True)
    all_rows = []
    header = None
    per_seed = {}
    for seed in seeds:
        out = outdir / f"seed-{seed}.tsv"
        cmd = [
            sys.executable, str(ROOT / "tools/code-eval.py"), "--tag", f"{args.tag}-s{seed}",
            "--seed", str(seed), "--n-predict", str(args.n_predict), "--extended",
            "--temp", str(args.temp), "--thinking", args.thinking, "--out", str(out),
        ]
        if args.thinking_budget is not None:
            cmd += ["--thinking-budget", str(args.thinking_budget)]
        p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if not out.exists():
            print(f"seed {seed}: no output (exit {p.returncode}) {p.stdout[-200:]} {p.stderr[-200:]}")
            continue
        with out.open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f, delimiter="\t"))
        n_pass = sum(1 for r in rows if r["result"] == "PASS")
        per_seed[seed] = (n_pass, len(rows))
        print(f"  seed {seed}: {n_pass}/{len(rows)}", flush=True)
        for r in rows:
            r["tag"] = args.tag
            all_rows.append(r)
            if header is None:
                header = list(r.keys())
    combined = outdir / "combined.tsv"
    fields = ["tag"] + [k for k in (header or []) if k != "tag"]
    with combined.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter="\t", lineterminator="\n")
        w.writeheader()
        w.writerows(all_rows)
    tasks = []
    for r in all_rows:
        if r["task"] not in tasks:
            tasks.append(r["task"])
    # Normalise the palindrome task id typo present in one earlier run's detail text.
    summary = {
        "tag": args.tag,
        "seeds": f"{seeds[0]}-{seeds[-1]}" if len(seeds) > 1 else str(seeds[0]),
        "mean_passed": round(sum(v[0] for v in per_seed.values()) / max(1, len(per_seed)), 3),
        "total_passed": sum(v[0] for v in per_seed.values()),
        "total_tasks": sum(v[1] for v in per_seed.values()),
    }
    for t in tasks:
        rows = [r for r in all_rows if r["task"] == t]
        summary[t] = sum(1 for r in rows if r["result"] == "PASS")
    tok = [float(r["tok_s"]) for r in all_rows if r.get("tok_s")]
    summary["gate_tok_s_mean"] = round(sum(tok) / len(tok), 2) if tok else 0.0
    summary["gate_tok_s_median"] = round(sorted(tok)[len(tok) // 2], 2) if tok else 0.0
    sum_path = outdir / "summary.tsv"
    with sum_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(summary.keys()), delimiter="\t", lineterminator="\n")
        w.writeheader()
        w.writerow(summary)
    print("\n" + json.dumps(summary, ensure_ascii=False))
    print(f"wrote {combined} and {sum_path}")


if __name__ == "__main__":
    main()
