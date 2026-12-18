"""Fast quality probes for the local Qwen4 server (complements code-eval.py).

Runs a small fixed suite over /v1/chat/completions and writes one JSONL row per probe
with pass/fail, latency, decode tok/s and raw response. Designed for A/B comparisons of
server configs (LoRA stack, routing, sampling, quant) without a full V8 agent run.

Usage:
    python tools/model-probe.py --tag stock-default [--out results/raw/qwen/probes/<tag>.jsonl]
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

HOST = "http://127.0.0.1:8099"
CJK_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af]")
HANJI_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff]")
HANGUL_RE = re.compile(r"[\uac00-\ud7a3]")

TOOL = {
    "type": "function",
    "function": {
        "name": "write_file",
        "description": "Write text content to a file, creating parent directories.",
        "parameters": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Relative file path"},
                "content": {"type": "string", "description": "Full UTF-8 text content"},
            },
            "required": ["path", "content"],
        },
    },
}


def post(messages, max_tokens=600, temperature=0.2, seed=42, tools=None, extra=None, timeout=300):
    if extra and extra.get("reasoning_budget_tokens"):
        # Reasoning tokens count toward the output budget; leave room for the actual answer.
        max_tokens += int(extra["reasoning_budget_tokens"])
    payload = {
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "seed": seed,
    }
    if tools:
        payload["tools"] = tools
    if extra:
        payload.update(extra)
    headers = {"Content-Type": "application/json"}
    if key := os.environ.get("QWEN_API_KEY"):
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(HOST + "/v1/chat/completions", data=json.dumps(payload).encode(), headers=headers)
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        res = json.loads(r.read())
    return res, time.time() - t0


def summary(res, dt):
    t = res.get("timings", {})
    msg = res["choices"][0]["message"]
    return {
        "latency_s": round(dt, 2),
        "tok_s": round(t.get("predicted_per_second", 0.0), 1),
        "predicted_n": t.get("predicted_n", 0),
        "prompt_n": t.get("prompt_n", 0),
        "accept": round(t.get("draft_n_accepted", 0) / t["draft_n"], 3) if t.get("draft_n") else None,
        "finish": res["choices"][0].get("finish_reason"),
        "content": msg.get("content") or "",
        "reasoning": msg.get("reasoning_content") or msg.get("reasoning") or "",
        "tool_calls": msg.get("tool_calls") or [],
    }


def probe_korean(extra):
    prompt = (
        "Return ONLY a JSON object (no markdown fence, no prose) with exactly these keys and short Korean UI labels "
        "as values: status, rpm, throttle, cylinder, piston, crankshaft, connecting_rod, valve, spark_plug, "
        "explode_view, xray_mode, section_view. Use natural Korean technical terms, no Chinese characters."
    )
    res, dt = post([{"role": "user", "content": prompt}], max_tokens=350, temperature=0.2, seed=11, extra=extra)
    s = summary(res, dt)
    text = s["content"].strip()
    fenced = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.S).strip()
    ok = False
    detail = ""
    labels = {}
    try:
        labels = json.loads(fenced)
        want = {"status", "rpm", "throttle", "cylinder", "piston", "crankshaft", "connecting_rod", "valve",
                "spark_plug", "explode_view", "xray_mode", "section_view"}
        ok = isinstance(labels, dict) and set(labels) == want and all(isinstance(v, str) and v.strip() for v in labels.values())
        vals = " ".join(labels.values())
        hanji = len(HANJI_RE.findall(vals))
        hangul = len(HANGUL_RE.findall(vals))
        if hanji:
            ok = False
            detail = f"hanji={hanji}"
        elif hangul < 10:
            ok = False
            detail = f"hangul={hangul} (too little Korean)"
        else:
            detail = f"hangul={hangul}"
    except Exception as e:
        detail = f"json parse error: {e}"
    s.update(probe="korean_labels", ok=ok, detail=detail, labels=labels)
    return s


def probe_tool_call(extra):
    prompt = "Create a TypeScript file src/utils/math.ts exporting typed functions add(a, b) and sub(a, b). Use the write_file tool."
    res, dt = post(
        [{"role": "user", "content": prompt}],
        max_tokens=500,
        temperature=0.2,
        seed=12,
        tools=[TOOL],
        extra=extra,
    )
    s = summary(res, dt)
    ok = False
    detail = ""
    calls = s["tool_calls"]
    if len(calls) == 1:
        fn = calls[0].get("function", {})
        name = fn.get("name")
        try:
            args = json.loads(fn.get("arguments") or "")
            path = str(args.get("path", ""))
            content = str(args.get("content", ""))
            ok = (
                name == "write_file"
                and path.replace("\\", "/").endswith("src/utils/math.ts")
                and "add" in content and "sub" in content and "number" in content
            )
            detail = f"name={name} path={path} len={len(content)}"
        except Exception as e:
            ok = False
            detail = f"bad arguments JSON: {e}"
    else:
        detail = f"tool_calls={len(calls)} content_len={len(s['content'])}"
    s.update(probe="tool_call", ok=ok, detail=detail)
    return s


def probe_strict_json(extra):
    prompt = (
        "Return ONLY a compact JSON array of exactly 3 objects. Each object must have exactly the keys "
        '"id" (integer 1, 2, 3) and "word" (the English words apple, engine, piston in order). '
        "No markdown, no explanation."
    )
    res, dt = post([{"role": "user", "content": prompt}], max_tokens=120, temperature=0.2, seed=13, extra=extra)
    s = summary(res, dt)
    ok = False
    detail = ""
    raw = s["content"].strip()
    try:
        val = json.loads(raw)
        ok = val == [{"id": 1, "word": "apple"}, {"id": 2, "word": "engine"}, {"id": 3, "word": "piston"}]
        detail = "exact" if ok else f"got {raw[:60]!r}"
    except Exception as e:
        detail = f"parse error: {e} raw={raw[:60]!r}"
    s.update(probe="strict_json", ok=ok, detail=detail)
    return s


def probe_debug_fix(extra):
    prompt = (
        "This function is wrong for duplicate values. Fix it and return only the Python code, no prose.\n\n"
        "def merge(a, b):\n    out = []\n    i = j = 0\n    while i < len(a) and j < len(b):\n"
        "        if a[i] < b[j]:\n            out.append(a[i]); i += 1\n        else:\n            out.append(b[j]); j += 1\n"
        "    return out\n\n"
        "Failing case: merge([1,2],[2,2]) must return [1,2,2,2], and merge([], [1]) must return [1]."
    )
    res, dt = post([{"role": "user", "content": prompt}], max_tokens=300, temperature=0.2, seed=14, extra=extra)
    s = summary(res, dt)
    text = s["content"].strip()
    m = re.search(r"```(?:python)?\s*(.*?)```", text, re.S)
    src = (m.group(1) if m else text).strip()
    ok = False
    detail = ""
    try:
        ns = {}
        exec(compile(src, "<probe>", "exec"), ns)
        got = (ns["merge"]([1, 2], [2, 2]), ns["merge"]([], [1]), ns["merge"]([1, 4, 7], [2, 3, 9]), ns["merge"]([5], []))
        want = ([1, 2, 2, 2], [1], [1, 2, 3, 4, 7, 9], [5])
        ok = got == want
        detail = "ok" if ok else f"got {got}"
    except Exception as e:
        detail = f"{type(e).__name__}: {e}"
    s.update(probe="debug_fix", ok=ok, detail=detail)
    return s


def repeat_metrics(text):
    norm = re.sub(r"\s+", " ", text).strip().lower()
    # Only count substantive repeated lines (closing braces / imports repeat harmlessly).
    lines = [ln.strip() for ln in text.splitlines() if len(ln.strip()) >= 24]
    dup_lines = len(lines) - len(set(lines))
    # longest repeated 48-char window (sampled)
    grams = {}
    worst = 0
    for i in range(0, max(0, len(norm) - 48), 8):
        g = norm[i:i + 48]
        grams[g] = grams.get(g, 0) + 1
        worst = max(worst, grams[g])
    return {"chars": len(text), "dup_lines": dup_lines, "max_rep48": worst}


def probe_long_code(extra):
    prompt = (
        "Write a single TypeScript module (about 120 lines) implementing a 4-stroke engine simulator core: "
        "export interfaces EngineConfig, CylinderState; export class FourStrokeEngine with methods step(dt), "
        "getCylinderState(i), crankAngleDeg(), firingOrder(); implement intake/compression/power/exhaust strokes, "
        "piston position/velocity from crank radius and rod length, and a 1-3-4-2 firing order. Return only the code."
    )
    res, dt = post([{"role": "user", "content": prompt}], max_tokens=1400, temperature=0.2, seed=15, extra=extra)
    s = summary(res, dt)
    text = s["content"]
    m = re.search(r"```(?:ts|typescript)?\s*(.*?)```", text, re.S)
    src = (m.group(1) if m else text).strip()
    rm = repeat_metrics(src)
    has = all(k in src for k in ("FourStrokeEngine", "crankAngleDeg", "firingOrder", "step("))
    # Duplicate substantive lines are normal in numeric code; only flag real n-gram loops.
    ok = has and rm["max_rep48"] <= 1 and len(src) > 800
    s.update(probe="long_code", ok=ok, detail=f"{rm} has_symbols={has}")
    s.pop("tool_calls", None)
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", required=True)
    ap.add_argument("--out", default="")
    ap.add_argument("--thinking", default="off", choices=["off", "xhigh"])
    ap.add_argument("--budget", type=int, default=2048)
    args = ap.parse_args()
    extra = None
    if args.thinking != "off":
        extra = {
            "chat_template_kwargs": {"enable_thinking": True, "reasoning_effort": args.thinking},
            "reasoning_budget_tokens": args.budget,
        }
    probes = [probe_korean, probe_tool_call, probe_strict_json, probe_debug_fix, probe_long_code]
    out = Path(args.out) if args.out else Path("results/raw/qwen/probes") / f"{args.tag}.jsonl"
    out.parent.mkdir(parents=True, exist_ok=True)
    passed = 0
    rows = []
    for fn in probes:
        try:
            row = fn(extra)
        except Exception as e:
            row = {"probe": fn.__name__, "ok": False, "detail": f"request failed: {e}", "latency_s": 0, "tok_s": 0}
        row["tag"] = args.tag
        rows.append(row)
        passed += bool(row["ok"])
        extra_show = ""
        if row["probe"] == "korean_labels" and row.get("labels"):
            extra_show = " " + json.dumps(row["labels"], ensure_ascii=False)
        print(f"[{row['probe']:13s}] {'PASS' if row['ok'] else 'FAIL'} {row.get('tok_s', 0):5.1f} tok/s "
              f"{row.get('latency_s', 0):5.1f}s  {row.get('detail', '')}{extra_show}")
    with out.open("w", encoding="utf-8", newline="\n") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"\n{args.tag}: {passed}/{len(probes)} probes pass -> {out}")


if __name__ == "__main__":
    main()
