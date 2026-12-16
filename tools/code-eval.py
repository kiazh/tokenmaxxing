"""Code gate: ask for a function, then run it against undisclosed cases.

The 10Q retrieval harness cannot see token-level damage: a pruned model passes retrieval and
still emits `[a-zA0-9.-]` instead of `[a-zA-Z0-9.-]`. This harness catches that class of damage
because a mangled character class fails the tests.

Each task runs in a subprocess with a timeout. This is not a sandbox; use a
trusted local model. Set QWEN_API_KEY for a keyed server.

Usage:
    python tools/code-eval.py --tag r208 --n-predict 700 --seed 42 --extended
"""
import argparse, csv, json, os, re, subprocess, sys, time, urllib.request
from pathlib import Path

HOST = "http://127.0.0.1:8099"

TASKS = [
    ("email",
     "Write a Python function `validate_email(s)` returning bool, using a regex. Code only, no prose.",
     [('validate_email("a.b+c@example.co.uk")', True),
      ('validate_email("nope@@x..y")', False),
      ('validate_email("plain")', False)]),
    ("merge",
     "Write a Python function `merge(a, b)` that merges two sorted lists into one sorted list in O(n). Code only.",
     [("merge([1,4,7],[2,3,9])", [1, 2, 3, 4, 7, 9]),
      ("merge([], [1,2])", [1, 2]),
      ("merge([5], [])", [5])]),
    ("palindrome",
     "Write a Python function `lps(s)` returning the longest palindromic substring of s. Code only.",
     [('lps("babad") in ("bab","aba")', True),
      ('lps("cbbd")', "bb"),
      ('lps("a")', "a")]),
    ("balanced",
     "Write a Python function `is_balanced(s)` that returns True iff brackets ()[]{} are balanced. Code only.",
     [('is_balanced("([]{})")', True),
      ('is_balanced("([)]")', False),
      ('is_balanced("")', True)]),
    ("lru",
     "Write a Python class `LruCache` with `__init__(capacity)`, `get(key)`, `put(key, value)`, O(1) and a threading lock. Code only.",
     [("c=LruCache(2); c.put(1,1); c.put(2,2); c.get(1); c.put(3,3); (c.get(2), c.get(3))", (None, 3))]),
    ("bsearch",
     "Write a Python function `bsearch(arr, x)` returning the index of x in a sorted list, or -1. Code only.",
     [("bsearch([1,3,5,7],5)", 2), ("bsearch([1,3,5,7],2)", -1), ("bsearch([],1)", -1)]),
    ("flatten",
     "Write a Python function `flatten(nested)` that flattens arbitrarily nested lists into one list. Code only.",
     [("flatten([1,[2,[3,[4]]]])", [1, 2, 3, 4]),
      ("flatten([])", []),
      ("flatten([[],[1]])", [1])]),
    ("roman",
     "Write a Python function `to_roman(n)` converting 1..3999 to a Roman numeral string. Code only.",
     [("to_roman(1994)", "MCMXCIV"), ("to_roman(4)", "IV"), ("to_roman(3999)", "MMMCMXCIX")]),
]

EXTRA_CASES = {
    "email": [('validate_email("prefix user@example.com suffix")', False),
              ('validate_email("@example.com")', False)],
    "merge": [('merge([-3,0,0],[-4,0,2])', [-4, -3, 0, 0, 0, 2]),
              ('merge([1,2,3],[0])', [0, 1, 2, 3])],
    "palindrome": [('lps("racecar")', "racecar"), ('lps("aaaa")', "aaaa"),
                   ('lps("xabba")', "abba"), ('lps("")', "")],
    "balanced": [('is_balanced("([{}])")', True), ('is_balanced(")(")', False),
                 ('is_balanced("(((")', False)],
    "lru": [('c=LruCache(2); c.put(1,1); c.put(2,2); c.put(1,9); c.put(3,3); (c.get(1),c.get(2))',
             (9, None)),
            ('c=LruCache(1); c.put(7,8); c.put(9,10); (c.get(7),c.get(9))', (None, 10))],
    "bsearch": [('bsearch([-3,0,7],-3)', 0), ('bsearch([-3,0,7],7)', 2),
                ('bsearch([-3,0,7],8)', -1)],
    "flatten": [('flatten([1,[[],[[2]],3],[]])', [1, 2, 3])],
    "roman": [('to_roman(1)', "I"), ('to_roman(944)', "CMXLIV"), ('to_roman(49)', "XLIX")],
}


def post(url, payload, timeout=900):
    headers = {"Content-Type": "application/json"}
    if key := os.environ.get("QWEN_API_KEY"):
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def extract(text):
    m = re.search(r"```(?:python)?\s*(.*?)```", text, re.S)
    return (m.group(1) if m else text).strip()


def run_task(src, tests):
    ns = {}
    try:
        exec(compile(src, "<gen>", "exec"), ns)
    except Exception as e:
        return False, f"compile/exec error: {type(e).__name__}: {e}"
    for call, want in tests:
        try:
            # a test call may be a statement sequence (e.g. the LRU task):
            # exec all but the last statement, eval the last expression
            parts = [p.strip() for p in call.split(";") if p.strip()]
            if len(parts) == 1:
                got = eval(call, ns)
            else:
                for stmt in parts[:-1]:
                    exec(compile(stmt, "<test>", "exec"), ns)
                got = eval(parts[-1], ns)
        except Exception as e:
            return False, f"{call} raised {type(e).__name__}: {e}"
        if got != want:
            return False, f"{call} -> {got!r}, want {want!r}"
    return True, "ok"


def run_response(src, task_id, extended):
    try:
        response = subprocess.run(
            [sys.executable, "-I", str(Path(__file__).resolve()), "--worker"],
            input=json.dumps([src, task_id, extended]), encoding="utf-8", capture_output=True, timeout=5,
            env={k: v for k, v in os.environ.items() if k.upper() != "QWEN_API_KEY"},
        )
        response.check_returncode()
        return json.loads(response.stdout.splitlines()[-1])
    except subprocess.TimeoutExpired:
        return False, "execution timed out"
    except (subprocess.CalledProcessError, IndexError, ValueError):
        return False, "execution terminated without a verdict"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", required=True)
    ap.add_argument("--ids", default="", help="comma-separated task ids (default: all)")
    ap.add_argument("--n-predict", type=int, default=700)
    ap.add_argument("--temp", type=float, default=0.2)
    ap.add_argument("--thinking", default="off")
    ap.add_argument("--thinking-budget", type=int, help="cap reasoning tokens when thinking is enabled")
    ap.add_argument("--server", default=HOST)
    ap.add_argument("--seed", type=int)
    ap.add_argument("--extended", action="store_true", help="include additional behavioral cases")
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    want = {s.strip() for s in args.ids.split(",") if s.strip()}
    if unknown := want - {tid for tid, _, _ in TASKS}:
        ap.error("unknown task IDs: " + ", ".join(sorted(unknown)))
    out = Path(args.out or f"results/raw/qwen/code-{args.tag}.tsv")
    out.parent.mkdir(parents=True, exist_ok=True)
    tasks = [t for t in TASKS if not want or t[0] in want]
    rows, passed = [], 0
    for tid, prompt, _ in tasks:
        t0 = time.time()
        try:
            payload = {
                "messages": [{"role": "user", "content": prompt}],
                "n_predict": args.n_predict, "temperature": args.temp,
                "cache_prompt": False,
                "chat_template_kwargs": {"enable_thinking": args.thinking not in ("off", "none"),
                                         "reasoning_effort": args.thinking}}
            if args.seed is not None:
                payload["seed"] = args.seed
            if args.thinking_budget is not None:
                payload["reasoning_budget_tokens"] = args.thinking_budget
            r = post(args.server.rstrip("/") + "/v1/chat/completions", payload)
            choice = r["choices"][0]
            text = choice["message"]["content"] or ""
            timings = r["timings"]
        except Exception as e:
            rows.append((tid, "ERR", str(e)[:80], 0.0, 0, ""))
            print(f"[{tid}] request failed: {e}")
            continue
        tps = timings.get("predicted_per_second", 0.0)
        ok, why = run_response(extract(text), tid, args.extended)
        passed += ok
        rows.append((tid, "PASS" if ok else "FAIL", why, tps, timings.get("predicted_n", 0),
                     choice.get("finish_reason", "")))
        print(f"[{tid:10s}] {'PASS' if ok else 'FAIL'}  {tps:5.1f} tok/s  {time.time()-t0:5.1f}s  {why[:70]}")

    print(f"\n{args.tag}: {passed}/{len(tasks)} code tasks pass")
    with out.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, delimiter="\t", lineterminator="\n")
        writer.writerow(("task", "result", "detail", "tok_s", "tokens", "finish_reason",
                         "seed", "temperature", "suite", "thinking", "thinking_budget"))
        for row in rows:
            writer.writerow((*row, args.seed, args.temp, "extended" if args.extended else "original",
                             args.thinking, args.thinking_budget))
    print(f"wrote {out}")
    return 0 if passed == len(tasks) else 1


if __name__ == "__main__":
    if sys.argv[1:] == ["--worker"]:
        src, task_id, extended = json.load(sys.stdin)
        tests = next(cases for tid, _, cases in TASKS if tid == task_id)
        if extended:
            tests = tests + EXTRA_CASES[task_id]
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(run_task(src, tests)))
        sys.exit(0)
    sys.exit(main())

