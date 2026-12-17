import json, os, pathlib, re, sys, time, urllib.request
BASE = pathlib.Path(r'C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-refined-20261217')
OUT = pathlib.Path(r'C:\Users\kiash\inkling-500k\results\raw\qwen\v8-eval-20261217\refinement')
API = 'http://127.0.0.1:8099/v1/chat/completions'
KEY = os.environ.get('QWEN_API_KEY', '')
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
prompt_file = sys.argv[1]
job_id = sys.argv[2] if len(sys.argv) > 2 else 'repair'
files = sys.argv[3:] or ['src/components/EngineBlock.ts', 'src/controls/EngineControls.ts']
instr = pathlib.Path(prompt_file).read_text(encoding='utf-8', errors='replace')
blocks = []
for rel in files:
    txt = (BASE / rel).read_text(encoding='utf-8', errors='replace')
    if rel.endswith('EngineControls.ts'):
        lines = txt.splitlines()
        txt = '\n'.join(f'{i+1}: {lines[i]}' for i in range(200, min(len(lines), 250)))
    else:
        txt = '\n'.join(f'{i+1}: {l}' for i, l in enumerate(txt.splitlines()))
    blocks.append(f'FILE `{rel}`:\n```\n{txt}\n```')
user = instr.strip() + '\n\n' + '\n\n'.join(blocks)
body = {
    'model': 'Qwen4-35B-A3B',
    'messages': [
        {'role': 'system', 'content': 'You are a precise TypeScript repair engineer. Return ONLY a valid JSON object with exact minimal string replacements. No markdown fences, no prose.'},
        {'role': 'user', 'content': user},
    ],
    'temperature': 0.1, 'top_p': 0.9, 'max_tokens': 4000, 'seed': 43, 'stream': False,
    'chat_template_kwargs': {'enable_thinking': True, 'reasoning_effort': 'low'}, 'reasoning_budget_tokens': 512,
}
req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY})
t0 = time.time()
try:
    with urllib.request.urlopen(req, timeout=300) as r:
        raw = r.read().decode('utf-8', errors='replace')
except Exception as e:
    raise SystemExit(f'API error: {e}')
dur = time.time() - t0
j = json.loads(raw)
(OUT / f'{job_id}_response.json').write_text(raw, encoding='utf-8')
content = ((j.get('choices') or [{}])[0].get('message') or {}).get('content') or ''
(OUT / f'{job_id}_content.txt').write_text(content, encoding='utf-8')
m = re.search(r'\{.*\}', content, flags=re.S)
if not m:
    print('NO JSON in response:', content[:500])
    raise SystemExit(1)
obj = json.loads(m.group(0))
applied = 0
for fobj in obj.get('files', []):
    rel = fobj['path']
    p = BASE / rel
    txt = p.read_text(encoding='utf-8', errors='replace')
    for rep in fobj.get('replacements', []):
        old = rep.get('old', '')
        new = rep.get('new', '')
        if old and old in txt:
            txt = txt.replace(old, new, 1)
            applied += 1
        else:
            print('MISS', rel, repr(old[:80]))
    p.write_text(txt, encoding='utf-8')
usage = j.get('usage') or {}
print(json.dumps({'job': job_id, 'finish': (j.get('choices') or [{}])[0].get('finish_reason'), 'seconds': round(dur, 1), 'tokens': usage.get('completion_tokens'), 'replacements_applied': applied, 'files': [f.get('path') for f in obj.get('files', [])]}))
