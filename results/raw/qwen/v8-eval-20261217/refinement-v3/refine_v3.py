import argparse, datetime, json, os, pathlib, re, sys, time, urllib.request

BASE = pathlib.Path(r'C:\v8-eval\run-qwen4-fresh-xhigh-budget-r2-refined-20261217')
OUT = pathlib.Path(r'C:\Users\kiash\inkling-500k\results\raw\qwen\v8-eval-20261217\refinement-v3')
API = 'http://127.0.0.1:8099/v1/chat/completions'
KEY = os.environ.get('QWEN_API_KEY', '')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('id')
    ap.add_argument('relpath')
    ap.add_argument('prompt_file')
    ap.add_argument('--effort', default='low')
    ap.add_argument('--max-tokens', type=int, default=12000)
    ap.add_argument('--apply', action='store_true')
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    OUT.mkdir(parents=True, exist_ok=True)
    target = BASE / args.relpath
    target.parent.mkdir(parents=True, exist_ok=True)
    ext = target.suffix.lower()
    fence_lang = {'.ts': 'ts', '.html': 'html', '.css': 'css', '.mjs': 'js', '.js': 'js'}.get(ext, '')
    original = target.read_text(encoding='utf-8', errors='replace') if target.exists() else ''
    instructions = pathlib.Path(args.prompt_file).read_text(encoding='utf-8', errors='replace')
    system = ('You are a senior TypeScript / Three.js / WebGL engineer. Return the COMPLETE modified file only, '
              'inside one single fenced code block. Preserve all existing functionality that the instructions do '
              'not ask you to change. Do not include explanations, markdown headings, or an interview.')
    user = (instructions.strip() + '\n\nCURRENT FILE: `' + args.relpath + '`\n```' + fence_lang + '\n' + original + '\n```\n\n'
            'Rewrite the complete file with the requested fixes. End the response after the closing code fence.')
    body = {
        'model': 'Qwen4-35B-A3B',
        'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': user}],
        'temperature': 0.2,
        'top_p': 0.9,
        'max_tokens': args.max_tokens,
        'seed': 42,
        'stream': False,
        'chat_template_kwargs': {'enable_thinking': True, 'reasoning_effort': args.effort},
        'reasoning_budget_tokens': 1536,
    }
    data = json.dumps(body).encode('utf-8')
    req = urllib.request.Request(API, data=data, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=900) as r:
            raw = r.read().decode('utf-8', errors='replace')
    except Exception as e:
        raise SystemExit(f'API error after {time.time()-t0:.1f}s: {e}')
    dur = time.time() - t0
    j = json.loads(raw)
    (OUT / f'{args.id}_response.json').write_text(raw, encoding='utf-8')
    choice = (j.get('choices') or [{}])[0]
    msg = choice.get('message') or {}
    content = msg.get('content') or ''
    reasoning = msg.get('reasoning_content') or msg.get('reasoning') or ''
    finish = choice.get('finish_reason')
    usage = j.get('usage') or {}
    comp_tokens = usage.get('completion_tokens') or usage.get('output_tokens') or 0
    (OUT / f'{args.id}_reasoning.txt').write_text(str(reasoning), encoding='utf-8')
    (OUT / f'{args.id}_content.txt').write_text(str(content), encoding='utf-8')
    blocks = re.findall(r'```[^\n`]*\n(.*?)```', str(content), flags=re.S)
    code = max(blocks, key=len) if blocks else None
    if code is None:
        stripped = str(content).strip()
        head = stripped[:80].lower()
        ok = any(h in head for h in ['import ', '<!doctype', '<!doctype', ':root', 'export ', 'function '])
        if ok:
            code = stripped + '\n'
    applied = False
    if code is not None and code.strip():
        code_out = OUT / f'{args.id}_code{ext}'
        code_out.write_text(code.rstrip() + '\n', encoding='utf-8')
        if args.apply:
            target.write_text(code.rstrip() + '\n', encoding='utf-8')
            applied = True
    else:
        code_out = None
    tps = (comp_tokens / dur) if dur > 0 and comp_tokens else 0.0
    line = '\t'.join([args.id, args.relpath, args.effort, str(finish), str(comp_tokens), f'{tps:.1f}', f'{dur:.1f}', 'yes' if applied else 'no', 'fence' if blocks else 'raw'])
    with (OUT / 'refinement-log.tsv').open('a', encoding='utf-8') as f:
        f.write(line + '\n')
    print(json.dumps({'id': args.id, 'file': args.relpath, 'finish': finish, 'completion_tokens': comp_tokens, 'tok_s': round(tps, 1), 'seconds': round(dur, 1), 'content_chars': len(content), 'code_chars': len(code) if code else 0, 'fence_blocks': len(blocks), 'applied': applied}, ensure_ascii=False))

if __name__ == '__main__':
    main()
