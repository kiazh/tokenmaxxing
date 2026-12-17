#!/usr/bin/env node
// Strict diagnostics grader for the V8 simulator eval.
// The frozen grade.mjs remains the functional contract gate; this companion
// grader measures default-load behaviour, control semantics, HUD/mechanics
// consistency, layout, WebGL workload, and reference-video visual metrics.
//
// Usage:
//   node strict-grade.mjs --dir <project-dir> --out <out-dir> [--port 4180]
//                        [--base-url http://127.0.0.1:8151] [--skip-build]
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = (i + 1 < argv.length && !argv[i + 1].startsWith('--')) ? argv[++i] : true;
      args[k] = v;
    }
  }
  return args;
}
const args = parseArgs(process.argv);
if (!args.dir && !args['base-url']) {
  console.error('usage: node strict-grade.mjs --dir <project-dir> --out <out-dir> [--port 4180] [--base-url http://...] [--skip-build]');
  process.exit(2);
}
const projectDir = args.dir ? path.resolve(args.dir) : process.cwd();
const outDir = path.resolve(args.out || path.join(__dirname, 'runs', 'strict-latest'));
const shotsDir = path.join(outDir, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });
const port = Number(args.port || 4180);
const baseUrl = args['base-url'] || null;
const skipBuild = !!args['skip-build'] || !!baseUrl;

function trunc(s, n = 8000) {
  if (s == null) return s;
  s = String(s);
  return s.length > n ? s.slice(-n) : s;
}
function runCmd(cmd, cwd, timeoutMs = 240000, env = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', timeout: timeoutMs, env: { ...process.env, CI: '1', NO_COLOR: '1', ...env }, maxBuffer: 32 * 1024 * 1024 });
  return { cmd, exit: r.status, ms: Date.now() - t0, stdout: trunc(r.stdout || ''), stderr: trunc(r.stderr || ''), error: r.error ? String(r.error.message || r.error) : null };
}
function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}

// ---------------- report helpers ----------------
const report = {
  started: new Date().toISOString(), projectDir, outDir, port, baseUrl,
  build: null, typecheck: null, tests: null, serve: null, browser: null,
  runtime: null, source: null, reference: null,
  checks: [], failures: [], metrics: {}, interactions: {}, layout: {}, visual: {}, hud: {}, screenshots: {},
};
function addCheck(id, category, severity, pass, detail, measured, threshold) {
  const c = { id, category, severity, pass: !!pass, detail: detail || '', measured: measured ?? null, threshold: threshold ?? null };
  report.checks.push(c);
  if (!c.pass) report.failures.push({ id, category, severity, detail: c.detail, measured: c.measured, threshold: c.threshold });
  return c;
}

// ---------------- static source scan ----------------
function scanSource(dir) {
  const files = [];
  const skipDirs = new Set(['node_modules', 'dist', '.git', 'build', '.vite', 'coverage']);
  function walk(d, rel = '') {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const ent of ents) {
      if (skipDirs.has(ent.name)) continue;
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) { if (files.length < 5000) walk(p, r); }
      else if (/\.(ts|tsx|js|mjs|jsx|html|css|json|md)$/i.test(ent.name)) files.push(r);
    }
  }
  walk(dir);
  const srcFiles = files.filter(f => f.startsWith('src/'));
  const codeFiles = files.filter(f => /\.(ts|tsx|js|mjs|jsx|html)$/i.test(f) && !/package-lock\.json$/i.test(f));
  let text = '';
  for (const f of codeFiles) { try { text += '\n' + fs.readFileSync(path.join(dir, f), 'utf8'); } catch {} }
  const lowerBase = (f) => path.basename(f).toLowerCase().replace(/\.[^.]+$/, '');
  const bases = new Set(srcFiles.map(lowerBase));
  const required = ['enginesimulation', 'enginekinematics', 'fourstrokecycle', 'engineblock', 'piston', 'connectingrod', 'crankshaft', 'camshaft', 'valveassembly', 'combustioneffect', 'enginecontrols', 'enginehud', 'scenemanager', 'cameracontroller'];
  const modulesFound = required.filter(m => bases.has(m));
  const missingModules = required.filter(m => !bases.has(m));
  const has = (re) => re.test(text);
  const firingMatch = text.match(/1\s*[,\-→>\s]\s*8\s*[,\-→>\s]\s*4\s*[,\-→>\s]\s*3\s*[,\-→>\s]\s*6\s*[,\-→>\s]\s*5\s*[,\-→>\s]\s*7\s*[,\-→>\s]\s*2/) || text.match(/\b18436572\b/);
  const sqrtRod = /Math\.sqrt\s*\([^;\n]{0,180}(?:rod|Rod|conrod|connecting|crankRadius|\bL\b)/.test(text) || /sqrt\([^\n]*(?:connectingRodLength|rodLength|crankRadius)/i.test(text);
  const camHalf = [
    /crank(?:Angle)?\s*[*\/]\s*0?\.5/i, /0?\.5\s*\*\s*crank/i, /crank(?:Angle)?\s*\/\s*2\b/i,
    /(?:cam|camshaft)(?:Angle|Rotation)?\s*=\s*[^;\n]{0,80}(?:0\.5|\/\s*2|crank)/i,
    /(?:cam|camshaft)[^;\n]{0,60}(?:0\.5|\/\s*2|crank\s*(?:angle)?\s*\/\s*2)/i,
  ].some(re => re.test(text));
  const clipping = has(/clippingPlanes|localClippingEnabled|clipPlane|ClipPlane/i);
  const tests = files.filter(f => /\.(test|spec)\.[cm]?[jt]sx?$/i.test(f) || /(?:^|\/)(?:tests?|__tests__)\//i.test(f));
  const evidence = {
    fileCount: files.length, srcFileCount: srcFiles.length, codeLines: text.split('\n').length,
    srcFiles, modulesFound, missingModules,
    firingOrder: !!firingMatch, sliderCrank: sqrtRod || (/Math\.sqrt\s*\(/.test(text) && /Math\.(sin|cos)\s*\(/.test(text) && /crank|crankAngle/i.test(text)),
    cycle720: /\b720\b/.test(text), camHalf, clipping,
    orbitControls: /OrbitControls/.test(text), pbr: /MeshStandardMaterial|MeshPhysicalMaterial/.test(text),
    shadows: /castShadow|receiveShadow|AmbientOcclusion|aoMap|GTAO/.test(text),
    particles: /Points|Particle|InstancedMesh/.test(text), raf: /requestAnimationFrame/.test(text), resizeObserver: /ResizeObserver/.test(text),
    valve: /valve|lift|spring|밸브/i.test(text), section: /section|cutaway|절개|단면/i.test(text),
    audio: /AudioContext|OscillatorNode|AudioWorklet/i.test(text), screenshot: /toDataURL|screenshot|PNG|스크린샷/i.test(text),
    recorder: /MediaRecorder|captureStream/i.test(text), autoRotate: /autoRotate|자동\s*회전|auto-?rotate/i.test(text),
    teaching: /teaching|교육\s*모드|single\s*cylinder\s*mode/i.test(text),
    testFiles: tests,
  };
  return { evidence, text };
}

// ---------------- image metrics ----------------
function cropBounds(W, H, r) {
  return { x0: Math.max(0, Math.min(W - 1, Math.floor(W * r.x0))), x1: Math.max(1, Math.min(W, Math.floor(W * r.x1))), y0: Math.max(0, Math.min(H - 1, Math.floor(H * r.y0))), y1: Math.max(1, Math.min(H, Math.floor(H * r.y1))) };
}
function diffPng(a, b, region) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  if (A.width !== B.width || A.height !== B.height) return { meanAbs: 0, changedFrac: 0, error: 'size-mismatch' };
  const { x0, x1, y0, y1 } = cropBounds(A.width, A.height, region);
  let n = 0, sum = 0, changed = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * A.width + x) * 4;
    const d = (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])) / 3;
    sum += d; n++; if (d > 8) changed++;
  }
  return { meanAbs: +(sum / Math.max(1, n)).toFixed(3), changedFrac: +(changed / Math.max(1, n)).toFixed(4) };
}
function metricPng(buf, region) {
  const p = PNG.sync.read(buf);
  const W = p.width, H = p.height;
  const { x0, x1, y0, y1 } = cropBounds(W, H, region);
  // Area-average the crop into a fixed 480x480 grid so edge/feature metrics
  // are resolution-independent when comparing our render with the reference video.
  const S = 480;
  const lum = new Float64Array(S * S), rr = new Float64Array(S * S), gg = new Float64Array(S * S), bb = new Float64Array(S * S);
  for (let gy = 0; gy < S; gy++) {
    const sy0 = y0 + Math.floor(gy * (y1 - y0) / S), sy1 = Math.max(sy0 + 1, y0 + Math.floor((gy + 1) * (y1 - y0) / S));
    for (let gx = 0; gx < S; gx++) {
      const sx0 = x0 + Math.floor(gx * (x1 - x0) / S), sx1 = Math.max(sx0 + 1, x0 + Math.floor((gx + 1) * (x1 - x0) / S));
      let r = 0, g = 0, b = 0, cnt = 0;
      for (let sy = sy0; sy < Math.min(H, sy1); sy++) for (let sx = sx0; sx < Math.min(W, sx1); sx++) {
        const i = (sy * W + sx) * 4; r += p.data[i]; g += p.data[i + 1]; b += p.data[i + 2]; cnt++;
      }
      cnt = Math.max(1, cnt);
      const k = gy * S + gx; rr[k] = r / cnt; gg[k] = g / cnt; bb[k] = b / cnt;
      lum[k] = 0.2126 * rr[k] + 0.7152 * gg[k] + 0.0722 * bb[k];
    }
  }
  let n = 0, sum = 0, sum2 = 0, bright = 0, dark = 0, cov = 0, silver = 0, sat = 0, edge = 0, clip = 0;
  let bx0 = S, by0 = S, bx1 = 0, by1 = 0;
  let bbx0 = S, bby0 = S, bbx1 = 0, bby1 = 0, bcov = 0;
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x; const l = lum[i];
    n++; sum += l; sum2 += l * l;
    const r = rr[i], g = gg[i], b = bb[i];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx > 0 ? (mx - mn) / mx : 0;
    if (l > 110) bright++;
    if (l < 20) dark++;
    if (l > 28) { cov++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    // Brighter "core" mask (lum > 50) ignores faint floor-grid lines that otherwise inflate the silhouette bbox.
    if (l > 50) { bcov++; if (x < bbx0) bbx0 = x; if (x > bbx1) bbx1 = x; if (y < bby0) bby0 = y; if (y > bby1) bby1 = y; }
    if (l > 245) clip++;
    if (l >= 70 && l <= 235 && s < 0.12) silver++;
    if (s > 0.28 && l > 35) sat++;
    const gx = lum[i + 1] - lum[i - 1], gy = lum[i + S] - lum[i - S];
    if (Math.sqrt(gx * gx + gy * gy) > 24) edge++;
  }
  const mean = sum / Math.max(1, n); const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  const cx = bx0 <= bx1 ? (bx0 + bx1) / 2 : S / 2, cy = by0 <= by1 ? (by0 + by1) / 2 : S / 2;
  const bw = bbx1 >= bbx0 ? (bbx1 - bbx0 + 1) : 0, bh = bby1 >= bby0 ? (bby1 - bby0 + 1) : 0;
  return {
    meanLum: +mean.toFixed(2), stdLum: +std.toFixed(2), brightFrac: +(bright / Math.max(1, n)).toFixed(4),
    darkFrac: +(dark / Math.max(1, n)).toFixed(4), coverage: +(cov / Math.max(1, n)).toFixed(4),
    brightCoverage: +(bcov / Math.max(1, n)).toFixed(4),
    silverFrac: +(silver / Math.max(1, n)).toFixed(4), saturatedFrac: +(sat / Math.max(1, n)).toFixed(4),
    edgeDensity: +(edge / Math.max(1, n)).toFixed(4), clipFrac: +(clip / Math.max(1, n)).toFixed(4),
    bboxAreaFrac: +(((bx1 - bx0 + 1) * (by1 - by0 + 1)) / (S * S)).toFixed(3),
    bboxWidthFrac: +((bx1 - bx0 + 1) / S).toFixed(3),
    bboxHeightFrac: +((by1 - by0 + 1) / S).toFixed(3),
    bboxAspect: +(((bx1 - bx0 + 1) / Math.max(1, by1 - by0 + 1))).toFixed(3),
    brightBboxWidthFrac: +(bw / S).toFixed(3),
    brightBboxHeightFrac: +(bh / S).toFixed(3),
    brightBboxAspect: +(bw / Math.max(1, bh)).toFixed(3),
    centerOffsetX: +(((cx - S / 2) / (S / 2))).toFixed(3),
    centerOffsetY: +(((cy - S / 2) / (S / 2))).toFixed(3),
  };
}

// ---------------- in-page helpers ----------------
function hudInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const all = Array.from(document.querySelectorAll('body *'));
  function candidates(labelRe) {
    const out = [];
    for (const el of all) {
      const rawOwn = clean(el.innerText || el.textContent || '');
      const own = rawOwn.replace(/[:：]\s*$/, '');
      if (!own || rawOwn.length > 48) continue;
      labelRe.lastIndex = 0;
      if (!labelRe.test(own)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const row = el.parentElement ? clean(el.parentElement.innerText || '') : own;
      let rest = row.startsWith(own) ? row.slice(own.length).trim() : row.replace(own, '').trim();
      if (!rest && el.nextElementSibling) rest = clean(el.nextElementSibling.innerText || el.nextElementSibling.textContent || '');
      out.push({ own, rest, row });
    }
    return out;
  }
  function pick(labelRe, valRe, preferDeg) {
    const cs = candidates(labelRe);
    let best = null;
    for (const c of cs) {
      const m = c.rest.match(valRe);
      if (!m) continue;
      let score = 0;
      if (preferDeg) { if (/°/.test(c.rest)) score += 3; if (/\./.test(c.rest)) score += 1; if (/도\s*$/.test(c.rest) && !/°/.test(c.rest)) score -= 1; }
      if (c.rest.length > 0 && c.rest.length < 40) score += 1;
      if (!best || score > best.score) best = { ...c, score, value: (m[1] !== undefined ? m[1] : m[0]) };
    }
    return best ? { raw: best.row, value: clean(best.value), rest: best.rest } : null;
  }
  function num(v) { if (!v) return null; const n = Number(String(v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : null; }
  const rpm = pick(/^(?:현재\s*)?(?:회전\s*수\s*\(\s*RPM\s*\)|RPM|회전\s*수|회전\s*속도)$/i, /(-?[\d,]+(?:\.\d+)?)/, false);
  const crank = pick(/^(?:크랭크\s*(?:회전\s*)?각(?:도)?|crank\s*angle)$/i, /(-?\d+(?:\.\d+)?)/, true);
  const cam = pick(/^(?:캠\s*샤프트|캠샤프트|캠축|camshaft|camshat|cam\s*shaft|캠\s*shaft)\s*(?:회전\s*)?(?:각(?:도)?|angle)?$/i, /(-?\d+(?:\.\d+)?)/, true);
  const fire = pick(/^(?:현재\s*)?(?:(?:점화|발화)\s*(?:중인\s*)?(?:실린더|기통)|(?:firing|ignition)\s*(?:중인\s*)?(?:cylinder|실린더|기통))$|^(?:current\s*)?(?:firing|ignition)\s*cylinder$/i, /(?:#|제)?\s*([1-8])/, false);
  const ppos = pick(/^피스톤\s*(?:위치|변위|높이)\s*(?:\([^)]*\))?[\s\],.;:)]*$|^piston\s*position(?:\s*\([^)]*\))?[\s\],.;:)]*$/i, /(-?\d+(?:\.\d+)?)/, false);
  const pvel = pick(/^피스톤\s*(?:왕복\s*)?속도\s*(?:\([^)]*\))?[\s\],.;:)]*$|^piston\s*(?:velocity|speed)(?:\s*\([^)]*\))?[\s\],.;:)]*$/i, /(-?\d+(?:\.\d+)?)/, false);
  const body = document.body.innerText || '';
  const norm = clean(body);
  const order = norm.match(/1\D{0,4}8\D{0,4}4\D{0,4}3\D{0,4}6\D{0,4}5\D{0,4}7\D{0,4}2/);
  const tiles = [];
  const strokeRe = /(?:^|\s)#?\s*([1-8])\s*(?:번)?\s*(흡기|흡입|압축|폭발(?:\s*\(?\s*동력\s*\)?)?|연소(?:\s*\/\s*동력)?|동력|배기|intake|compression|power|exhaust)/i;
  for (const el of all) {
    const own = clean(el.innerText || el.textContent || '');
    if (own.length > 64) continue;
    if (!strokeRe.test(own)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    const cs = getComputedStyle(el);
    // skip parents whose descendants also look like state tiles
    const childMatch = Array.from(el.children).some(ch => strokeRe.test(clean(ch.innerText || ch.textContent || '')));
    if (childMatch) continue;
    tiles.push({ text: own.slice(0, 60), bg: cs.backgroundColor, color: cs.color });
  }
  // Per-cylinder telemetry rows: "1번 압축 0.140 m -5.168 m/s" (units normalized to mm / mm/s).
  const pistonRows = [];
  const rowRe = /^#?\s*([1-8])\s*(?:번)?\s*(흡기|흡입|압축|폭발(?:\s*\(?\s*동력\s*\)?)?|연소(?:\s*\/\s*동력)?|동력|배기|intake|compression|power|exhaust)\s+(-?\d+(?:\.\d+)?)\s*(mm|m|%)\s+(-?\d+(?:\.\d+)?)\s*(mm\/s|m\/s)/i;
  const simpleRowRe = /^#?\s*([1-8])\s*[:.]?\s*pos(?:ition)?\s+(-?\d+(?:\.\d+)?)\s*(mm|m)\s*\/\s*vel(?:ocity)?\s+(-?\d+(?:\.\d+)?)\s*(mm\/s|m\/s)/i;
  for (const el of all) {
    const own = clean(el.innerText || el.textContent || '');
    if (own.length > 110) continue;
    let m = own.match(rowRe);
    let cyl = 0, stroke = '', posMm = 0, velMmS = 0, matched = false;
    if (m) {
      const u = m[4].toLowerCase();
      // Normalize: m -> mm; "%" of stroke kept as 0-100 pseudo-mm (range/periodicity/correlation still valid).
      posMm = u === 'm' ? Number(m[3]) * 1000 : Number(m[3]);
      velMmS = Number(m[5]) * (m[6].toLowerCase() === 'm/s' ? 1000 : 1);
      cyl = Number(m[1]); stroke = m[2]; matched = true;
    } else if ((m = own.match(simpleRowRe))) {
      const u = m[3].toLowerCase();
      posMm = u === 'm' ? Number(m[2]) * 1000 : Number(m[2]);
      velMmS = Number(m[4]) * (m[5].toLowerCase() === 'm/s' ? 1000 : 1);
      cyl = Number(m[1]); matched = true;
    }
    if (!matched) continue;
    if (Array.from(el.children).some(ch => { const c = clean(ch.innerText || ch.textContent || ''); return rowRe.test(c) || simpleRowRe.test(c); })) continue;
    if (!pistonRows.some(r => r.cyl === cyl)) pistonRows.push({ cyl, stroke, posMm: +posMm.toFixed(2), velMmS: +velMmS.toFixed(2), text: own.slice(0, 90) });
  }
  pistonRows.sort((a, b) => a.cyl - b.cyl);
  const tileNums = new Set(tiles.map(t => (t.text.match(/^#?\s*([1-8])/) || [])[1]).filter(Boolean));
  // If the app shows per-cylinder telemetry rows instead of one labelled piston field, use cylinder 1's row.
  const rowForPiston = pistonRows.find(r => r.cyl === 1) || pistonRows[0] || null;
  const koreanChars = (body.match(/[가-힣]/g) || []).length;
  return {
    rpm: num(rpm?.value), crank: num(crank?.value), cam: num(cam?.value), firingCyl: fire && fire.value ? num(fire.value) : null,
    pistonPos: num(ppos?.value) ?? (rowForPiston ? rowForPiston.posMm : null),
    pistonVel: num(pvel?.value) ?? (rowForPiston ? rowForPiston.velMmS : null),
    pistonRows,
    raw: { rpm, crank, cam, fire, ppos, pvel },
    firingOrderMatch: order ? order[0].slice(0, 80) : null,
    tiles: tiles.slice(0, 12), tileNumbers: Array.from(tileNums).sort(), koreanChars,
    strokeWords: { intake: /흡기|흡입|intake/i.test(body), compression: /압축|compression/i.test(body), power: /폭발|동력|연소|power|combustion/i.test(body), exhaust: /배기|exhaust/i.test(body) },
    textSample: norm.slice(0, 1500),
  };
}

function collectControlsInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const SEL = 'button, input, select, [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [aria-pressed], [aria-checked]';
  document.querySelectorAll('[data-sg-index]').forEach(e => e.removeAttribute('data-sg-index'));
  const out = [];
  let idx = 0;
  for (const el of document.querySelectorAll(SEL)) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'input' && type === 'hidden') continue;
    let kind = '';
    if (tag === 'select') kind = 'select';
    else if (tag === 'input') {
      if (type === 'range') kind = 'range';
      else if (type === 'checkbox') kind = 'checkbox';
      else if (type === 'radio') kind = 'radio';
      else if (type === 'number') kind = 'number';
      else if (type === 'button' || type === 'submit' || type === 'reset') kind = 'button';
      else kind = 'text';
    } else if (tag === 'button') kind = 'button';
    else if ((el.getAttribute('role') || '').toLowerCase() === 'slider') kind = 'role-slider';
    else if (el.hasAttribute('aria-pressed')) kind = 'pressed';
    else if (el.hasAttribute('aria-checked') || (el.getAttribute('role') || '').toLowerCase() === 'switch' || (el.getAttribute('role') || '').toLowerCase() === 'checkbox') kind = 'role-check';
    else continue;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const visible = r.width >= 1 && r.height >= 1 && s.display !== 'none' && s.visibility !== 'hidden';
    const parts = [];
    const own = clean(el.innerText || el.textContent || '');
    if (own) parts.push(own);
    for (const a of ['aria-label', 'title', 'name', 'id', 'data-testid']) { const v = el.getAttribute(a); if (v) parts.push(clean(v)); }
    if (el.labels) for (const l of el.labels) parts.push(clean(l.innerText || l.textContent || ''));
    if (el.id) { try { document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`).forEach(l => parts.push(clean(l.innerText || l.textContent || ''))); } catch {} }
    const closestLabel = el.closest('label'); if (closestLabel) parts.push(clean(closestLabel.innerText || closestLabel.textContent || ''));
    const prev = el.previousElementSibling; if (prev && !/^(input|select|textarea|button)$/i.test(prev.tagName)) parts.push(clean(prev.innerText || prev.textContent || ''));
    const parent = el.parentElement; const parentText = parent ? clean(parent.innerText || parent.textContent || '') : '';
    const row = parentText.length <= 220 ? parentText : clean((parent?.parentElement?.innerText || '').slice(0, 220));
    el.setAttribute('data-sg-index', String(idx));
    let options;
    if (tag === 'select') options = Array.from(el.options || []).map(o => ({ value: o.value, text: clean(o.text || o.textContent || '') })).slice(0, 60);
    const name = clean(Array.from(new Set(parts.filter(Boolean))).join(' | '));
    out.push({
      idx, kind, tag, type, id: el.id || '', visible, own: own.slice(0, 120), name, label: clean(name + ' ' + row),
      row: row.slice(0, 220), value: ['input', 'select', 'textarea'].includes(tag) ? String(el.value ?? '') : '',
      min: el.getAttribute('min'), max: el.getAttribute('max'), step: el.getAttribute('step'),
      checked: (type === 'checkbox' || type === 'radio') ? !!el.checked : el.getAttribute('aria-checked') === 'true' ? true : el.getAttribute('aria-checked') === 'false' ? false : (el.hasAttribute('aria-pressed') ? el.getAttribute('aria-pressed') === 'true' : undefined),
      cls: clean(typeof el.className === 'string' ? el.className : ''), disabled: !!el.disabled, options, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      inViewport: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
    });
    idx++;
  }
  return out;
}

function layoutInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const W = innerWidth, H = innerHeight;
  const SEL = 'button, input, select, [role="button"], [role="switch"], [role="checkbox"], [role="slider"]';
  const clipped = [];
  for (const el of document.querySelectorAll(SEL)) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width < 1 || r.height < 1 || s.display === 'none' || s.visibility === 'hidden') continue;
    const out = r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;
    if (out) clipped.push({ tag: el.tagName, id: el.id || '', text: clean(el.innerText || el.getAttribute('aria-label') || el.getAttribute('type') || '').slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
  }
  // find overlay side panels (fixed/absolute, tall, on left or right)
  let leftRight = 0, rightLeft = W, leftFound = false, rightFound = false;
  for (const el of document.querySelectorAll('body *')) {
    const tag = el.tagName.toLowerCase(); if (tag === 'canvas' || tag === 'html' || tag === 'body') continue;
    const s = getComputedStyle(el);
    if (s.position !== 'fixed' && s.position !== 'absolute') continue;
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 140 || r.width > W * 0.45 || r.height < H * 0.3 || r.height > H) continue;
    if (r.right <= W * 0.5) { leftFound = true; leftRight = Math.max(leftRight, r.right); }
    else if (r.left >= W * 0.5) { rightFound = true; rightLeft = Math.min(rightLeft, r.left); }
  }
  // Also recognize grid/flex side panels (static positioning), e.g. <aside class="panel-left">.
  if (!leftFound || !rightFound) {
    let lBest = 0, rBest = W;
    for (const el of document.querySelectorAll('aside, .panel, [class*="panel"], [id*="panel"], [id*="hud"], [id*="controls"]')) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.width > W * 0.45 || r.height < H * 0.3 || r.height > H + 1) continue;
      if (r.left <= W * 0.08 && r.right <= W * 0.45) lBest = Math.max(lBest, r.right);
      if (r.right >= W * 0.92 && r.left >= W * 0.55) rBest = Math.min(rBest, r.left);
    }
    if (!leftFound && lBest > 0) { leftFound = true; leftRight = lBest; }
    if (!rightFound && rBest < W) { rightFound = true; rightLeft = rBest; }
  }
  if (!leftFound) leftRight = W * 0.28;
  if (!rightFound) rightLeft = W * 0.72;
  if (leftRight > W * 0.45) leftRight = W * 0.28;
  if (rightLeft < W * 0.55) rightLeft = W * 0.72;
  return {
    width: W, height: H, clippedCount: clipped.length, clipped: clipped.slice(0, 25),
    leftPanelRight: Math.round(leftRight), rightPanelLeft: Math.round(rightLeft),
    freeWidthFrac: +((rightLeft - leftRight) / W).toFixed(3), panelWidthFrac: +(1 - (rightLeft - leftRight) / W).toFixed(3),
    scrollHeights: Array.from(document.querySelectorAll('aside, .panel, [class*="panel"]')).slice(0, 8).map(e => ({ id: e.id, ch: e.clientHeight, sh: e.scrollHeight })),
  };
}

// ---------------- browser helpers ----------------
let page;
async function getControls() { return await page.evaluate(collectControlsInPage).catch(() => []); }
async function findCtrl(pred) {
  const ctrls = await getControls();
  return ctrls.find(c => !c.disabled && pred(c)) || null;
}
async function clickCtrl(ctrl) {
  if (!ctrl) return { clicked: false, reason: 'no control' };
  const loc = page.locator(`[data-sg-index="${ctrl.idx}"]`).first();
  try { await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {}); await loc.click({ timeout: 2500 }); return { clicked: true, label: ctrl.name.slice(0, 120) }; }
  catch (e1) { try { await loc.evaluate(el => el.click()); return { clicked: true, label: ctrl.name.slice(0, 120), fallback: 'dom-click' }; } catch (e2) { return { clicked: false, label: ctrl.name.slice(0, 120), error: String(e1?.message || e1).slice(0, 200) }; } }
}
async function clickBy(pred) { const c = await findCtrl(pred); if (!c) return { clicked: false, reason: 'not found' }; return await clickCtrl(c); }
async function setCtrlValue(ctrl, value) {
  if (!ctrl) return { ok: false, reason: 'no control' };
  const loc = page.locator(`[data-sg-index="${ctrl.idx}"]`).first();
  try {
    const r = await loc.evaluate((el, v) => {
      if (el.tagName === 'SELECT') {
        const opt = Array.from(el.options).find(o => o.value === v || o.text === v || (o.text || '').trim() === v) || Array.from(el.options).find(o => (o.value || '').toLowerCase() === String(v).toLowerCase() || (o.text || '').toLowerCase().includes(String(v).toLowerCase()));
        const target = opt ? opt.value : v;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, target);
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
        return { tag: 'select', value: el.value, text: opt ? opt.text : null };
      }
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      return { tag: 'input', value: el.value };
    }, String(value));
    return { ok: true, ...r };
  } catch (e) { return { ok: false, error: String(e?.message || e).slice(0, 200) }; }
}
async function readHud() { return await page.evaluate(hudInPage).catch(e => ({ error: String(e) })); }
async function shot(name) { const b = await page.screenshot({ type: 'png' }); if (name) fs.writeFileSync(path.join(shotsDir, name), b); return b; }
async function wait(ms) { await page.waitForTimeout(ms); }
async function waitFrames(n = 2) { await page.evaluate((n) => new Promise(res => { let i = 0; const step = () => { if (++i >= n) res(); else requestAnimationFrame(step); }; requestAnimationFrame(step); }), n).catch(() => {}); }

const RE = {
  start: /시작|가동|재생|계속|실행|스타트|start|play|resume|run/i,
  stop: /정지|중지|일시\s*정지|멈춤|stop|pause|halt/i,
  exploded: /분해|해체|폭발도|폭발\s*뷰|exploded|explode|explosion\s*view|disassembl|teardown/i,
  xray: /x\s*-?\s*ray|엑스레이|투시|투명|transparent|transparency/i,
  section: /section|cutaway|cut\s*-?away|절개|단면|섹션|섀션|슬라이스|slice/i,
  camView: /엔진\s*전체|전체\s*(?:보기|뷰|시점)|전체|전면|정면|측면|상단|탑\s*뷰|크랭크\s*(?:샤프트)?\s*(?:확대|보기|뷰|클로즈)|크랭크|실린더\s*추적|front\s*(?:view)?|side\s*(?:view)?|top\s*(?:view)?|overview|reset\s*(?:view|camera)|crank\s*(?:shaft)?\s*(?:zoom|view)|cylinder\s*(?:track|follow)/i,
  camExclude: /rpm|회전\s*수|각도|angle|표시|숨김|투명|분해|x\s*-?\s*ray|절개|단면|녹화|스크린샷|사운드|소리|음소거|시작|정지|슬로|step|스텝|exploded|section|view\s*$|모드/i,
};

async function getMotionRegion() {
  const L = await page.evaluate(layoutInPage);
  const x0 = Math.max(0.05, L.leftPanelRight / L.width);
  const x1 = Math.min(0.95, L.rightPanelLeft / L.width);
  return { x0, x1, y0: 0.08, y1: 0.98, layout: L };
}

// ---------------- main ----------------
async function main() {
  const scan = scanSource(projectDir);
  report.source = scan.evidence;
  const ev = scan.evidence;

  addCheck('source_modules', 'source', 'major', ev.missingModules.length === 0,
    ev.missingModules.length ? `missing required modules: ${ev.missingModules.join(', ')}` : `all ${ev.modulesFound.length} required component modules present`,
    { found: ev.modulesFound.length, required: ev.modulesFound.length + ev.missingModules.length, missing: ev.missingModules }, 'all 14 modules present');
  addCheck('source_kinematics_formula', 'source', 'major', ev.sliderCrank && ev.cycle720,
    ev.sliderCrank && ev.cycle720 ? 'slider-crank sqrt formula and 720-degree cycle evidence found' : `missing evidence: sliderCrank=${ev.sliderCrank}, cycle720=${ev.cycle720}`, { sliderCrank: ev.sliderCrank, cycle720: ev.cycle720 }, 'both true');
  addCheck('source_firing_order', 'source', 'critical', ev.firingOrder, ev.firingOrder ? 'firing order 1-8-4-3-6-5-7-2 evidence found' : 'firing order 1-8-4-3-6-5-7-2 not found in source', ev.firingOrder, true);
  addCheck('source_cam_half_speed', 'source', 'major', ev.camHalf, ev.camHalf ? 'cam = crank/2 evidence found' : 'no cam = crank/2 computation evidence found', ev.camHalf, true);
  addCheck('source_section_clipping', 'source', 'major', ev.clipping, ev.clipping ? 'geometric clipping evidence found' : 'no clippingPlanes/localClippingEnabled evidence; Section may only hide parts', ev.clipping, true);
  addCheck('source_pbr_shadows', 'source', 'minor', ev.pbr && ev.shadows, `PBR=${ev.pbr}, shadows/AO=${ev.shadows}`, { pbr: ev.pbr, shadows: ev.shadows }, 'both true');
  addCheck('source_optional_features', 'source', 'minor', ev.audio && ev.screenshot && ev.recorder && ev.autoRotate,
    `audio=${ev.audio}, screenshot=${ev.screenshot}, recorder=${ev.recorder}, autoRotate=${ev.autoRotate}`, { audio: ev.audio, screenshot: ev.screenshot, recorder: ev.recorder, autoRotate: ev.autoRotate }, 'all true');
  addCheck('source_teaching_mode', 'source', 'minor', ev.teaching, ev.teaching ? 'teaching/single-cylinder mode evidence found' : 'teaching mode / single-cylinder mode not found', ev.teaching, true);
  addCheck('project_test_files', 'source', 'major', ev.testFiles.length > 0, ev.testFiles.length ? `test files: ${ev.testFiles.join(', ')}` : 'no projects tests found', ev.testFiles, '>=1');

  // ---- build & tests ----
  let pkg = {};
  try { pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8')); } catch {}
  const hasNodeModules = fs.existsSync(path.join(projectDir, 'node_modules'));
  if (!skipBuild) {
    if (!hasNodeModules) report.install = runCmd('npm install --no-audit --no-fund', projectDir, 300000);
    if (pkg.scripts && pkg.scripts.build) report.build = runCmd('npm run build', projectDir, 240000);
    else report.build = { exit: 1, stderr: 'no build script' };
  } else {
    report.build = { skipped: true, exit: 0, reason: baseUrl ? 'external --base-url' : '--skip-build' };
  }
  const localTsc = path.join(projectDir, 'node_modules', 'typescript', 'bin', 'tsc');
  if (fs.existsSync(path.join(projectDir, 'tsconfig.json')) && (fs.existsSync(localTsc) || !skipBuild)) {
    report.typecheck = runCmd(fs.existsSync(localTsc) ? `node "${localTsc}" --noEmit` : 'npx --no-install tsc --noEmit', projectDir, 180000);
  } else report.typecheck = { skipped: true, reason: 'no tsconfig/node_modules available' };
  const testScript = (pkg.scripts && pkg.scripts.test) || '';
  if (testScript && !/no test specified/i.test(testScript) && (hasNodeModules || !skipBuild)) {
    const cmd = /vitest/i.test(testScript) && !/\brun\b/i.test(testScript) ? 'npm test -- --run' : 'npm test';
    report.tests = runCmd(cmd, projectDir, 180000, { CI: '1' });
  } else report.tests = { skipped: true, reason: testScript ? 'no node_modules' : 'no test script' };
  if (report.build && !report.build.skipped) addCheck('build_ok', 'functional', 'critical', report.build.exit === 0, report.build.exit === 0 ? 'build passed' : `build failed (exit ${report.build.exit})`, report.build.exit, 0);
  if (report.typecheck && !report.typecheck.skipped) addCheck('typecheck_ok', 'functional', 'critical', report.typecheck.exit === 0, report.typecheck.exit === 0 ? 'typecheck passed' : `typecheck failed (exit ${report.typecheck.exit})`, report.typecheck.exit, 0);
  else if (report.typecheck && report.typecheck.skipped) report.metrics.typecheckNote = report.typecheck.reason;
  if (report.tests && !report.tests.skipped) {
    const passed = report.tests.exit === 0;
    addCheck('project_tests_pass', 'functional', 'major', passed, passed ? 'model-authored tests passed (not independent verification)' : 'model-authored tests failed', report.tests.exit, 0);
  } else addCheck('project_tests_pass', 'functional', 'major', false, report.tests?.reason === 'no node_modules' ? 'tests skipped: no node_modules in workspace' : 'no project test script', report.tests, 'test script exists');

  // ---- serve ----
  let serverProc = null;
  if (!baseUrl) {
    if (!report.build || report.build.exit === 0) {
      const previewCmd = (pkg.scripts && pkg.scripts.preview) ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort` : (fs.existsSync(path.join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js')) ? `node "${path.join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js')}" preview --host 127.0.0.1 --port ${port} --strictPort` : `npx --no-install vite preview --host 127.0.0.1 --port ${port} --strictPort`);
      serverProc = spawn(previewCmd, { cwd: projectDir, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let up = false;
      for (let i = 0; i < 80; i++) {
        try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.ok) { up = true; break; } } catch {}
        await new Promise(r => setTimeout(r, 500));
      }
      report.serve = { up, url: `http://127.0.0.1:${port}/` };
    } else report.serve = { up: false, reason: 'build failed' };
  } else report.serve = { up: true, url: baseUrl, external: true };
  addCheck('serve_ok', 'functional', 'critical', !!(report.serve && report.serve.up), report.serve?.up ? `served at ${report.serve.url}` : 'preview server not reachable', report.serve?.url || null, true);
  if (!report.serve?.up) return;

  const browser = await chromium.launch({
    executablePath: findBrowser(), headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio'],
  });
  report.browser = { name: 'chrome-headless-swiftshader' };
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page = await context.newPage();
  const pageErrors = [], consoleErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/404|favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 400)); });
  await page.addInitScript(() => {
    const S = window.__sg = { calls: 0, prims: 0, raf: 0, audioContexts: 0, audioResumes: 0, audioSuspends: 0, oscillators: 0, dataUrls: 0, blobs: 0, captureStreams: 0 };
    window.__sgReset = () => { S.calls = 0; S.prims = 0; S.raf = 0; };
    const prims = (mode, count) => { switch (mode) { case 4: return count / 3; case 5: case 6: return Math.max(0, count - 2); case 1: return count / 2; case 3: case 2: return Math.max(0, count - 1); default: return count; } };
    const wrap = (proto, name) => {
      if (!proto || !proto[name]) return;
      const orig = proto[name];
      proto[name] = function (...a) {
        try {
          S.calls++;
          if (name === 'drawArrays' || name === 'drawArraysInstanced') { const inst = name === 'drawArraysInstanced' ? (a[3] || 1) : 1; S.prims += prims(a[0], a[2]) * inst; }
          else if (name === 'drawElements' || name === 'drawElementsInstanced') { const inst = name === 'drawElementsInstanced' ? (a[4] || 1) : 1; S.prims += prims(a[0], a[1]) * inst; }
        } catch {}
        return orig.apply(this, a);
      };
    };
    for (const P of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (P) for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) wrap(P.prototype, n);
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => { S.raf++; return cb(t); });
    for (const nm of ['AudioContext', 'webkitAudioContext']) {
      const Orig = window[nm];
      if (Orig) { const W = function (...a) { S.audioContexts++; return new Orig(...a); }; W.prototype = Orig.prototype; window[nm] = W; }
    }
    try {
      const AP = (window.AudioContext || window.webkitAudioContext || {}).prototype;
      for (const [m, key] of [['resume', 'audioResumes'], ['suspend', 'audioSuspends'], ['createOscillator', 'oscillators']]) {
        if (AP && AP[m]) { const orig = AP[m]; AP[m] = function (...a) { try { S[key]++; } catch {} return orig.apply(this, a); }; }
      }
      const CP = HTMLCanvasElement.prototype;
      for (const [m, key] of [['toDataURL', 'dataUrls'], ['toBlob', 'blobs'], ['captureStream', 'captureStreams']]) {
        if (CP && CP[m]) { const orig = CP[m]; CP[m] = function (...a) { try { S[key]++; } catch {} return orig.apply(this, a); }; }
      }
    } catch {}
  });

  try {
    const t0 = Date.now();
    await page.goto(baseUrl || `http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('canvas', { timeout: 20000 }).catch(() => {});
    await wait(3500);
    report.browser.loadMs = Date.now() - t0;

    // Canvas / runtime basics
    const canvasInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      let gl = null; try { gl = c.getContext('webgl2') || c.getContext('webgl'); } catch {}
      return { w: Math.round(r.width), h: Math.round(r.height), bufferW: c.width, bufferH: c.height, hasWebGL: !!gl };
    }).catch(() => null);
    addCheck('canvas_webgl', 'functional', 'critical', !!(canvasInfo && canvasInfo.hasWebGL && canvasInfo.w > 200 && canvasInfo.h > 200), 'WebGL canvas present and sized', canvasInfo, 'webgl + size > 200');

    const region = await getMotionRegion();
    report.metrics.region = { x0: +region.x0.toFixed(3), x1: +region.x1.toFixed(3), y0: region.y0, y1: region.y1, layout: region.layout };
    report.screenshots.initial = '01-initial.png';

    // ---- default-load animation (no interaction) ----
    const hud0 = await readHud();
    const s0 = await shot('01-initial.png');
    // Use intervals that are not multiples of a revolution period (at 1200 RPM, 1x = 50 ms/rev),
    // otherwise HUD/text and pixels can alias back to the exact same crank phase.
    await wait(617);
    const s1 = await shot('02-default-0.6s.png');
    await wait(711);
    const s2 = await shot('03-default-1.3s.png');
    const hud1 = await readHud();
    const autoDiff = diffPng(s0, s2, region);
    report.interactions.defaultLoad = { hud0, hud1, autoDiff };
    const crankMoved = hud0.crank != null && hud1.crank != null && Math.abs(hud0.crank - hud1.crank) > 0.5;
    const autoOk = autoDiff.meanAbs >= 0.3 && autoDiff.changedFrac >= 0.008 && (hud0.crank == null || crankMoved);
    addCheck('default_autoplay_visible', 'default_behavior', 'critical', autoOk,
      autoOk ? `page animates on load: engine diff ${autoDiff.meanAbs} (${(autoDiff.changedFrac * 100).toFixed(1)}% px), crank ${hud0.crank}->${hud1.crank}` :
        `page does not visibly animate on load: engine diff ${autoDiff.meanAbs} (${(autoDiff.changedFrac * 100).toFixed(1)}%), crank ${hud0.crank}->${hud1.crank}, RPM ${hud0.rpm}`,
      { autoDiff, crankBefore: hud0.crank, crankAfter: hud1.crank, rpm: hud0.rpm }, 'meanAbs>=0.3 & changedFrac>=0.008 & crank changes');

    // ---- firing-cylinder HUD liveness (while running) ----
    try {
      const fvals = [];
      for (let i = 0; i < 4; i++) { const h = await readHud(); fvals.push(h.firingCyl); await wait(150); }
      const n = fvals.filter(v => v != null && v >= 1 && v <= 8).length;
      addCheck('hud_firing_cylinder_live', 'hud', 'major', n >= 3,
        n >= 3 ? `firing-cylinder HUD populated in ${n}/4 running samples (${fvals.map(v => v ?? '-').join(',')})` : `firing-cylinder HUD is empty ('-') in ${4 - n}/4 running samples (${fvals.map(v => v ?? '-').join(',')}) — indicator only lights inside a narrow window or is broken`,
        { samples: fvals, numeric: n }, '>=3/4 numeric samples while running');
    } catch (e) { addCheck('hud_firing_cylinder_live', 'hud', 'major', false, `firing-cylinder liveness error: ${String(e).slice(0, 160)}`, null, null); }

    // ---- visual metrics vs reference ----
    let refVisual = null;
    const refPath = path.join(__dirname, 'reference-video', 'reference-21.1s.png');
    const centralCrop = { x0: 0.28, x1: 0.72, y0: 0, y1: 1 };
    if (fs.existsSync(refPath)) {
      try { refVisual = metricPng(fs.readFileSync(refPath), centralCrop); report.reference = { source: 'reference-21.1s.png', visual: refVisual }; } catch {}
    }
    if (!refVisual) refVisual = { meanLum: 51.9, stdLum: 46.3, brightFrac: 0.1305, darkFrac: 0.353, coverage: 0.5258, silverFrac: 0.2459, edgeDensity: 0.0678 };
    const ourVisual = metricPng(s0, centralCrop);
    report.visual = { ours: ourVisual, reference: refVisual, ratios: {
      meanLum: +(ourVisual.meanLum / refVisual.meanLum).toFixed(3), brightFrac: +(ourVisual.brightFrac / Math.max(1e-6, refVisual.brightFrac)).toFixed(3),
      silverFrac: +(ourVisual.silverFrac / Math.max(1e-6, refVisual.silverFrac)).toFixed(3), coverage: +(ourVisual.coverage / Math.max(1e-6, refVisual.coverage)).toFixed(3),
      edgeDensity: +(ourVisual.edgeDensity / Math.max(1e-6, refVisual.edgeDensity)).toFixed(3), darkFrac: +(ourVisual.darkFrac / Math.max(1e-6, refVisual.darkFrac)).toFixed(3),
    } };
    addCheck('visual_brightness_metal', 'visual', 'major',
      ourVisual.meanLum >= refVisual.meanLum * 0.80 && ourVisual.silverFrac >= refVisual.silverFrac * 0.60 && ourVisual.brightFrac >= refVisual.brightFrac * 0.55,
      `meanLum ${ourVisual.meanLum} vs ref ${refVisual.meanLum} (${(ourVisual.meanLum / refVisual.meanLum * 100).toFixed(0)}%); silverFrac ${ourVisual.silverFrac} vs ref ${refVisual.silverFrac} (${(ourVisual.silverFrac / refVisual.silverFrac * 100).toFixed(0)}%); brightFrac ${ourVisual.brightFrac} vs ref ${refVisual.brightFrac} (${(ourVisual.brightFrac / refVisual.brightFrac * 100).toFixed(0)}%)`,
      { meanLum: ourVisual.meanLum, silverFrac: ourVisual.silverFrac, brightFrac: ourVisual.brightFrac }, `meanLum>=${(refVisual.meanLum * 0.80).toFixed(1)}, silverFrac>=${(refVisual.silverFrac * 0.60).toFixed(3)}, brightFrac>=${(refVisual.brightFrac * 0.55).toFixed(3)}`);
    addCheck('visual_detail_density', 'visual', 'major', ourVisual.edgeDensity >= refVisual.edgeDensity * 0.78,
      `edge density ${ourVisual.edgeDensity} vs ref ${refVisual.edgeDensity} (${(ourVisual.edgeDensity / refVisual.edgeDensity * 100).toFixed(0)}%) — model detail/edges are sparser than reference`,
      { edgeDensity: ourVisual.edgeDensity, stdLum: ourVisual.stdLum }, `>=${(refVisual.edgeDensity * 0.78).toFixed(4)}`);
    addCheck('visual_engine_framing', 'visual', 'major',
      ourVisual.coverage >= 0.45 && Math.abs(ourVisual.centerOffsetX) <= 0.12 && Math.abs(ourVisual.centerOffsetY) <= 0.30,
      `engine coverage ${(ourVisual.coverage * 100).toFixed(1)}% of central view vs ref ${(refVisual.coverage * 100).toFixed(1)}%; centerOffset ${ourVisual.centerOffsetX}/${ourVisual.centerOffsetY}`,
      { coverage: ourVisual.coverage, centerOffsetX: ourVisual.centerOffsetX, centerOffsetY: ourVisual.centerOffsetY, bboxAreaFrac: ourVisual.bboxAreaFrac }, 'coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30');
    addCheck('visual_engine_extent', 'visual', 'major',
      (ourVisual.brightBboxWidthFrac ?? 0) >= 0.62 && (ourVisual.brightBboxHeightFrac ?? 0) >= 0.52 && (ourVisual.brightBboxAspect ?? 0) >= 0.60,
      `bright engine bbox width ${(ourVisual.brightBboxWidthFrac * 100).toFixed(1)}% / height ${(ourVisual.brightBboxHeightFrac * 100).toFixed(1)}% of central crop, aspect ${ourVisual.brightBboxAspect} (ref ${(refVisual.brightBboxWidthFrac * 100).toFixed(1)}% / ${(refVisual.brightBboxHeightFrac * 100).toFixed(1)}%, aspect ${refVisual.brightBboxAspect}; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar`,
      { brightBboxWidthFrac: ourVisual.brightBboxWidthFrac, brightBboxHeightFrac: ourVisual.brightBboxHeightFrac, brightBboxAspect: ourVisual.brightBboxAspect }, 'bright bboxW>=0.62, bright bboxH>=0.52, aspect>=0.60');
    addCheck('visual_not_too_dark', 'visual', 'major', ourVisual.darkFrac <= refVisual.darkFrac + 0.12,
      `dark pixel fraction ${(ourVisual.darkFrac * 100).toFixed(1)}% vs ref ${(refVisual.darkFrac * 100).toFixed(1)}% — scene is darker/emptier than reference`,
      { darkFrac: ourVisual.darkFrac, clipFrac: ourVisual.clipFrac }, `<=${(refVisual.darkFrac + 0.12).toFixed(3)}`);

    // ---- WebGL geometry/draw workload ----
    await page.evaluate(() => window.__sgReset && window.__sgReset());
    const webglStats = await page.evaluate(async () => {
      const t0 = performance.now(); await new Promise(r => setTimeout(r, 1500)); const dt = (performance.now() - t0) / 1000;
      const S = window.__sg || {}; const frames = Math.max(1, S.raf || 0);
      return { dt: +dt.toFixed(2), rafFrames: S.raf || 0, fpsRaf: +((S.raf || 0) / dt).toFixed(1), drawCalls: S.calls || 0, primitives: S.prims || 0, drawCallsPerFrame: +((S.calls || 0) / frames).toFixed(0), primitivesPerFrame: +((S.prims || 0) / frames).toFixed(0), audioContexts: S.audioContexts || 0 };
    }).catch(e => ({ error: String(e) }));
    report.metrics.webgl = webglStats;
    addCheck('webgl_geometry_detail', 'visual', 'major', (webglStats.primitivesPerFrame || 0) >= 50000,
      `~${webglStats.primitivesPerFrame} primitives/frame across ~${webglStats.drawCallsPerFrame} draw calls (scene detail proxy; SwiftShader ${webglStats.fpsRaf} rAF fps)`,
      webglStats, 'primitives/frame >= 50000');
    addCheck('webgl_draw_call_budget', 'performance', 'minor', (webglStats.drawCallsPerFrame || 0) <= 800,
      `~${webglStats.drawCallsPerFrame} draw calls/frame (high draw-call counts hurt real-GPU FPS)`,
      { drawCallsPerFrame: webglStats.drawCallsPerFrame }, '<=800');

    // ---- layout at 1280x720 and 1920x1080 ----
    try {
      const layout720 = await page.evaluate(layoutInPage);
      report.layout['1280x720'] = layout720;
      await page.screenshot({ path: path.join(shotsDir, '04-layout-1280x720.png'), type: 'png' });
      await page.setViewportSize({ width: 1920, height: 1080 });
      await wait(900);
      const layout1080 = await page.evaluate(layoutInPage);
      report.layout['1920x1080'] = layout1080;
      await page.screenshot({ path: path.join(shotsDir, '05-layout-1920x1080.png'), type: 'png' }).catch(() => {});
      await page.setViewportSize({ width: 1280, height: 720 });
      await wait(700);
      const primary = await getControls();
      const primaryVisible = (idRe) => primary.some(c => c.visible && c.inViewport && idRe.test(c.label));
      const primMissing = [];
      // primary controls must be above the fold at 1280x720
      const engineCtrlVisible = primary.some(c => c.visible && c.inViewport && /시작|정지|start|stop|play|resume|pause/i.test(c.label));
      const primTests = [
        ['rpm', /rpm|회전\s*수/i],
        ['slowmo', /슬로|slow/i], ['crank', /크랭크|crank/i], ['exploded', /분해|exploded/i],
        ['xray', /x-ray|엑스레이|투시/i], ['section', /section|cutaway|절개|단면/i],
      ];
      if (!engineCtrlVisible) primMissing.push('start/stop');
      for (const [name, re] of primTests) if (!primary.some(c => c.visible && c.inViewport && re.test(c.label))) primMissing.push(name);
      addCheck('ui_primary_controls_visible_720p', 'layout', 'major', primMissing.length === 0,
        primMissing.length ? `primary controls below fold or missing at 1280x720: ${primMissing.join(', ')}` : 'all primary controls visible above the fold at 1280x720', { missing: primMissing }, 'none missing');
      addCheck('ui_panel_width_budget', 'layout', 'major', (layout720.panelWidthFrac ?? 1) <= 0.45,
        `side panels occupy ${(layout720.panelWidthFrac * 100).toFixed(1)}% of width at 1280x720 (reference ~37%); free centre ${layout720.leftPanelRight}..${layout720.rightPanelLeft}px`,
        { panelWidthFrac720: layout720.panelWidthFrac, panelWidthFrac1080: layout1080.panelWidthFrac, clipped720: layout720.clippedCount, clipped1080: layout1080.clippedCount }, '<=45%');
      addCheck('ui_no_clipped_controls_1080p', 'layout', 'major', (layout1080.clippedCount || 0) === 0,
        layout1080.clippedCount ? `${layout1080.clippedCount} interactive controls are clipped/outside the 1920x1080 viewport (e.g. ${layout1080.clipped.slice(0, 4).map(c => c.text || c.id).join(', ')})` : 'no interactive controls are clipped at 1920x1080',
        { clipped: layout1080.clipped.slice(0, 10) }, '0 clipped');
      if (layout720.clippedCount) addCheck('ui_no_clipped_controls_720p', 'layout', 'minor', false, `${layout720.clippedCount} interactive controls are below the fold at 1280x720 (${layout720.clipped.slice(0, 5).map(c => c.text || c.id).join(', ')}); scrollable panel may hide them`, { clipped: layout720.clipped.slice(0, 10) }, '0 clipped');
      else addCheck('ui_no_clipped_controls_720p', 'layout', 'minor', true, 'no interactive controls clipped at 1280x720', { clipped: 0 }, '0 clipped');
    } catch (e) { addCheck('layout_checks', 'layout', 'major', false, `layout check failed: ${String(e).slice(0, 200)}`, null, null); }

    // ---- control discovery ----
    const RECORD_RE = /녹음|녹화|record|recording|webm|저장/i;
    const isEngineBtn = c => c.kind === 'button' && !c.disabled && !RECORD_RE.test((c.own || '') + ' ' + (c.id || ''));
    const isCombinedStartStop = c => isEngineBtn(c) && RE.start.test(c.own || '') && RE.stop.test(c.own || '') && !/녹|record|자동|auto|사운드|sound|회전|rotate/i.test((c.own || '') + ' ' + (c.id || ''));
    const findPureStart = async () => {
      const ctrls = await getControls();
      return ctrls.find(c => isEngineBtn(c) && RE.start.test(c.own || '') && !RE.stop.test(c.own || '')) || null;
    };
    const findStart = async () => {
      const ctrls = await getControls();
      const pure = c => isEngineBtn(c) && RE.start.test(c.own || '') && !RE.stop.test(c.own || '');
      return ctrls.find(c => pure(c) && /^(?:▶\s*)?(?:시작|start|play|resume)$/i.test((c.own || '').trim())) || ctrls.find(pure) || ctrls.find(isCombinedStartStop) || null;
    };
    const findStop = async () => {
      const ctrls = await getControls();
      const pure = c => isEngineBtn(c) && RE.stop.test(c.own || '') && !RE.start.test(c.own || '');
      return ctrls.find(c => pure(c) && /^(?:■\s*)?(?:정지|중지|stop|pause)$/i.test((c.own || '').trim())) || ctrls.find(pure) || ctrls.find(isCombinedStartStop) || null;
    };
    const findRange = async (re) => {
      const ctrls = await getControls();
      const ranges = ctrls.filter(c => c.kind === 'range');
      // Prefer the control's own label/prev-sibling name over the whole parent-section text,
      // which can contain other labels (e.g. RPM and crank-angle sliders in the same section).
      return ranges.find(c => re.test(c.name || '')) || ranges.find(c => re.test(c.label || '')) || null;
    };
    async function setSlowMotion(factor) {
      const sel = await findCtrl(c => c.kind === 'select' && (/slow|슬로|배속|배율/i.test((c.label || '') + ' ' + (c.id || '')) || ((c.options || []).some(o => /0\.1/.test(o.text || '')) && (c.options || []).some(o => /0?\.25/.test(o.text || '')))));
      if (sel) {
        const fEsc = factor.replace('.', '\\.');
        const opt = (sel.options || []).find(o => new RegExp('^\\s*' + fEsc + '\\s*[x×]?\\s*$', 'i').test(o.text || '')) || (sel.options || []).find(o => String(o.value) === String(factor)) || (sel.options || []).find(o => (o.text || '').toLowerCase().includes(factor + 'x'));
        const r = await setCtrlValue(sel, opt ? opt.value : factor);
        await wait(250); return { ok: !!(r && r.ok), via: 'select', value: r?.value, optionText: opt?.text };
      }
      const btn = await findCtrl(c => ['button', 'radio', 'pressed', 'role-check'].includes(c.kind) && new RegExp('(?:^|[^\\d.])' + factor.replace('.', '\\.') + '\\s*[x×](?:\\s|$)', 'i').test((c.own || c.name || '').trim()));
      if (btn) { const r = await clickCtrl(btn); await wait(250); return { ok: r.clicked, via: 'button', label: (btn.own || btn.name).slice(0, 80) }; }
      return { ok: false, reason: `no slow-motion control for ${factor}x found` };
    }
    async function sampleCrankSpeed(ms = 1600, period = 720) {
      const samples = []; const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const h = await readHud(); samples.push({ t: Date.now() - t0, v: h.crank });
        await wait(80);
      }
      const valid = samples.filter(s => typeof s.v === 'number');
      if (valid.length < 3) return { speed: null, samples: valid };
      let totalDelta = 0, totalDt = 0; const steps = [];
      for (let i = 1; i < valid.length; i++) {
        const dt = (valid[i].t - valid[i - 1].t) / 1000; if (dt <= 0) continue;
        let d = ((valid[i].v - valid[i - 1].v) % period + period) % period;
        totalDt += dt;
        if (d <= period * 0.55) { totalDelta += d; steps.push(+d.toFixed(1)); } else { steps.push('ambig:' + d.toFixed(1)); }
      }
      return { speed: totalDt > 0 ? +(totalDelta / totalDt).toFixed(1) : null, samples: valid.slice(0, 20), steps: steps.slice(0, 20), first: valid[0].v, last: valid[valid.length - 1].v };
    }

    // ---- stop / start semantics ----
    try {
      const stopCtrl = await findStop();
      const startCtrl = await findStart();
      report.interactions.foundStartStop = { start: startCtrl ? (startCtrl.own || startCtrl.name).slice(0, 80) : null, stop: stopCtrl ? (stopCtrl.own || stopCtrl.name).slice(0, 80) : null };
      addCheck('controls_start_stop_found', 'motion', 'critical', !!(stopCtrl || startCtrl), (stopCtrl || startCtrl) ? `start/stop control found (${stopCtrl ? 'stop=' + (stopCtrl.own || stopCtrl.name).slice(0, 30) : ''}${startCtrl ? ' start=' + (startCtrl.own || startCtrl.name).slice(0, 30) : ''})` : 'no start/stop control found', report.interactions.foundStartStop, 'start or toggle control found');
      if (stopCtrl) {
        await clickCtrl(stopCtrl); await wait(300);
        // Let transient UI toast/fade animations settle (timers can lag at SwiftShader FPS); engine motion must then be frozen.
        for (let i = 0; i < 24; i++) {
          const toastVisible = await page.evaluate(() => Array.from(document.querySelectorAll('.toast,[class*="toast"],[role="status"]')).some(e => {
            const s = getComputedStyle(e); const r = e.getBoundingClientRect();
            return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity || '1') > 0.02;
          })).catch(() => false);
          if (!toastVisible) break;
          await wait(250);
        }
        await wait(350);
        const a = await shot('06-stopped-a.png'); const ha = await readHud();
        await wait(800); const b = await shot('07-stopped-b.png'); const hb = await readHud();
        const stopDiff = diffPng(a, b, region);
        const crankStable = ha.crank != null && hb.crank != null ? Math.abs(ha.crank - hb.crank) <= 0.2 : null;
        const stopOk = stopDiff.meanAbs <= 0.15 && stopDiff.changedFrac <= 0.003 && crankStable !== false;
        report.interactions.stop = { stopDiff, crankBefore: ha.crank, crankAfter: hb.crank };
        addCheck('stop_freezes_engine', 'motion', 'critical', stopOk,
          stopOk ? `Stop freezes motion (diff ${stopDiff.meanAbs}, ${(stopDiff.changedFrac * 100).toFixed(2)}% px, crank ${ha.crank}->${hb.crank})` :
            `engine still changes while stopped: diff ${stopDiff.meanAbs}, ${(stopDiff.changedFrac * 100).toFixed(2)}% px, crank ${ha.crank}->${hb.crank}`,
          report.interactions.stop, 'diff<=0.15, changedFrac<=0.003, crank stable');
      }
      // Re-discover after Stop: single-button toggles relabel from Stop to Start.
      const startCtrl2 = startCtrl || await findStart();
      if (startCtrl2) {
        await clickCtrl(startCtrl2); await wait(350);
        // Frame-synced multi-shot max diff: avoids both SwiftShader screenshot
        // starvation and 360°/720° crank-phase aliasing (mechanical pose repeats
        // every 360° crank, so two fixed-time shots can alias to identical poses).
        const sShots = []; const sHuds = [];
        for (let k = 0; k < 3; k++) {
          if (k > 0) await wait(320);
          await waitFrames(2);
          sShots.push(await shot()); sHuds.push(await readHud());
        }
        let startDiff = { meanAbs: 0, changedFrac: 0 };
        for (let i = 0; i < sShots.length; i++) for (let j = i + 1; j < sShots.length; j++) {
          const d = diffPng(sShots[i], sShots[j], region);
          if (d.meanAbs > startDiff.meanAbs) startDiff = d;
        }
        const ha = sHuds[0]; const hb = sHuds[sHuds.length - 1];
        const moved = ha.crank != null && hb.crank != null && Math.abs(ha.crank - hb.crank) > 0.5;
        const ok = startDiff.meanAbs >= 0.3 && startDiff.changedFrac >= 0.008 && moved;
        report.interactions.start = { startDiff, crankBefore: ha.crank, crankAfter: hb.crank };
        addCheck('start_resumes_motion', 'motion', 'critical', ok,
          ok ? `Start resumes visible motion (diff ${startDiff.meanAbs}, ${(startDiff.changedFrac * 100).toFixed(1)}% px, crank ${ha.crank}->${hb.crank})` :
            `Start did not resume visible motion: diff ${startDiff.meanAbs}, ${(startDiff.changedFrac * 100).toFixed(2)}% px, crank ${ha.crank}->${hb.crank}`,
          report.interactions.start, 'diff>=0.3, changedFrac>=0.008, crank moves');
      } else addCheck('start_resumes_motion', 'motion', 'critical', false, 'no Start control found after Stop', null, 'start control');
    } catch (e) { addCheck('stop_start_test', 'motion', 'critical', false, `stop/start test error: ${String(e).slice(0, 200)}`, null, null); }

    async function waitRpmSettled(target, tol, maxMs = 15000) {
      const t0 = Date.now(); let last = null;
      while (Date.now() - t0 < maxMs) {
        const h = await readHud(); last = h.rpm;
        if (last != null && Math.abs(last - target) <= tol) return { ok: true, rpm: last, ms: Date.now() - t0 };
        await wait(150);
      }
      return { ok: false, rpm: last, ms: Date.now() - t0 };
    }

    // ---- RPM scaling + slow motion ----
    try {
      const rpmCtrl = await findRange(/rpm|회전\s*수|회전\s*속도/i);
      addCheck('control_rpm_slider_found', 'motion', 'critical', !!rpmCtrl, rpmCtrl ? `RPM range control found: ${rpmCtrl.label.slice(0, 90)}` : 'RPM slider not found', rpmCtrl ? { id: rpmCtrl.id, min: rpmCtrl.min, max: rpmCtrl.max } : null, 'range with RPM label');
      addCheck('control_rpm_range_0_8000', 'motion', 'major', !!(rpmCtrl && Number(rpmCtrl.min) <= 0 && Number(rpmCtrl.max) >= 8000),
        rpmCtrl ? `RPM slider range ${rpmCtrl.min}..${rpmCtrl.max} (spec requires 0..8,000)` : 'RPM slider missing', rpmCtrl ? { min: rpmCtrl.min, max: rpmCtrl.max } : null, 'min<=0 and max>=8000');
      const slow01 = await setSlowMotion('0.1');
      addCheck('control_slowmo_found', 'motion', 'major', slow01.ok, slow01.ok ? `slow-motion 0.1x selectable via ${slow01.via}` : slow01.reason, slow01, '0.1x and 1x selectable');
      if (rpmCtrl && slow01.ok) {
        // ensure running
        const startCtrl = await findPureStart(); if (startCtrl) { await clickCtrl(startCtrl); await wait(400); }
        const lowSet = await setCtrlValue(rpmCtrl, 500);
        const lowSettle = await waitRpmSettled(500, 100);
        const lowHud = await readHud(); const lowSpeed = await sampleCrankSpeed(1500, 720);
        const rpmCtrl2 = await findRange(/rpm|회전\s*수|회전\s*속도/i);
        const highSet = await setCtrlValue(rpmCtrl2, 1500);
        const highSettle = await waitRpmSettled(1500, 150);
        const highHud = await readHud(); const highSpeed = await sampleCrankSpeed(1500, 720);
        report.interactions.rpmScaling = { lowSet, lowSettle, lowHudRpm: lowHud.rpm, lowSpeed, highSet, highSettle, highHudRpm: highHud.rpm, highSpeed };
        const ratio = (lowSpeed.speed && highSpeed.speed) ? +(highSpeed.speed / lowSpeed.speed).toFixed(2) : null;
        const ok = lowSuccess(lowSet) && lowSuccess(highSet) && lowSpeed.speed != null && highSpeed.speed != null && highSpeed.speed > lowSpeed.speed * 1.6 && highSpeed.speed > 80;
        addCheck('rpm_speed_scaling', 'motion', 'major', ok,
          ok ? `RPM 500 -> 1500 raised measured crank speed ${lowSpeed.speed} -> ${highSpeed.speed} deg/s (ratio ${ratio}x, expected ~3x)`
            : `RPM change did not scale crank speed as expected: 500->${lowSpeed.speed} deg/s, 1500->${highSpeed.speed} deg/s (ratio ${ratio}x), HUD RPM ${lowHud.rpm}/${highHud.rpm}`,
          { ratio, low: lowSpeed, high: highSpeed, lowHudRpm: lowHud.rpm, highHudRpm: highHud.rpm }, 'ratio>1.6 and high>80 deg/s');
        const rpmDisplayOk = lowHud.rpm != null && highHud.rpm != null && Math.abs(lowHud.rpm - 500) <= 120 && Math.abs(highHud.rpm - 1500) <= 200;
        addCheck('rpm_hud_reflects_slider', 'hud', 'major', rpmDisplayOk, `HUD RPM after setting 500/1500: ${lowHud.rpm}/${highHud.rpm}`, { hud500: lowHud.rpm, hud1500: highHud.rpm }, '500±120 and 1500±200');

        // slow-motion ratio: RPM 100, 1x vs 0.1x
        const rpmCtrl3 = await findRange(/rpm|회전\s*수|회전\s*속도/i);
        await setCtrlValue(rpmCtrl3, 100); await waitRpmSettled(100, 40, 6000);
        const slow1 = await setSlowMotion('1');
        const speed1x = slow1.ok ? await sampleCrankSpeed(1500, 720) : { speed: null };
        const slow01b = await setSlowMotion('0.1');
        const speed01x = slow01b.ok ? await sampleCrankSpeed(1500, 720) : { speed: null };
        let ratioSlow = (speed1x.speed && speed01x.speed) ? +(speed1x.speed / speed01x.speed).toFixed(2) : null;
        // restore 0.1x and reasonable rpm
        const rpmCtrl4 = await findRange(/rpm|회전\s*수|회전\s*속도/i); if (rpmCtrl4) await setCtrlValue(rpmCtrl4, 1200);
        const slowOk = slow1.ok && slow01b.ok && speed1x.speed != null && speed01x.speed != null && speed1x.speed > speed01x.speed * 3 && speed01x.speed >= 0;
        report.interactions.slowMotion = { slow1, speed1x, slow01b, speed01x, ratio: ratioSlow };
        addCheck('slowmo_speed_ratio', 'motion', 'major', slowOk,
          slowOk ? `1x vs 0.1x at 100 RPM: measured ${speed1x.speed} vs ${speed01x.speed} deg/s (ratio ${ratioSlow}x, expected ~10x)`
            : `slow-motion ratio not working as expected at 100 RPM: 1x=${speed1x.speed} deg/s, 0.1x=${speed01x.speed} deg/s (ratio ${ratioSlow}x); select 1x=${slow1.ok}, 0.1x=${slow01b.ok}`,
          report.interactions.slowMotion, '1x speed > 3x 0.1x speed');
      }
    } catch (e) { addCheck('rpm_slowmo_test', 'motion', 'major', false, `RPM/slow-motion test error: ${String(e).slice(0, 200)}`, null, null); }
    function lowSuccess(r) { return !!(r && r.ok); }

    // stop for deterministic manual crank / HUD sampling
    try { const sc = await findStop(); if (sc) { await clickCtrl(sc); await wait(600); } } catch {}

    // ---- manual crank + 1-degree step ----
    try {
      const crankCtrl = await findRange(/crank|크랭크|회전\s*각/i) || await findCtrl(c => c.kind === 'range' && Number(c.max) >= 360 && Number(c.max) <= 720);
      addCheck('control_crank_slider_found', 'motion', 'major', !!crankCtrl, crankCtrl ? `crank range found: ${crankCtrl.label.slice(0, 90)}` : 'crank angle slider not found', crankCtrl ? { id: crankCtrl.id, min: crankCtrl.min, max: crankCtrl.max, step: crankCtrl.step } : null, 'range 0..720');
      addCheck('control_crank_range_0_720', 'motion', 'major', !!(crankCtrl && Number(crankCtrl.min) <= 0 && Number(crankCtrl.max) >= 720 && Number(crankCtrl.max) <= 720),
        crankCtrl ? `crank slider range ${crankCtrl.min}..${crankCtrl.max} (spec requires 0..720)` : 'crank slider missing', crankCtrl ? { min: crankCtrl.min, max: crankCtrl.max, step: crankCtrl.step } : null, 'min=0 and max=720');
      if (crankCtrl) {
        await setCtrlValue(crankCtrl, 90); await wait(300); await waitFrames(1);
        const h90 = await readHud(); const p90 = await shot();
        const c2 = await findRange(/crank|크랭크|회전\s*각/i) || crankCtrl;
        // Use 90° and 270° (not 360° apart): piston positions differ, so the 3D change is observable.
        await setCtrlValue(c2, 270); await wait(300); await waitFrames(1);
        const h270 = await readHud(); const p270 = await shot();
        const diff = diffPng(p90, p270, region);
        const ok = h90.crank != null && h270.crank != null && Math.abs(h90.crank - 90) <= 2 && Math.abs(h270.crank - 270) <= 2 && diff.meanAbs >= 0.3;
        report.interactions.manualCrank = { h90: h90.crank, h270: h270.crank, diff };
        addCheck('manual_crank_slider_works', 'motion', 'major', ok,
          ok ? `crank slider sets HUD ${h90.crank} / ${h270.crank} deg and changes engine render (diff ${diff.meanAbs})`
            : `crank slider failed: HUD ${h90.crank}/${h270.crank} after setting 90/270, engine diff ${diff.meanAbs}`,
          report.interactions.manualCrank, 'HUD 90±2/270±2 and diff>=0.3');
        // 1-degree step
        const stepBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /(?:^|[^0-9.])1\s*(?:°|도|deg)|1\s*degree/i.test(c.own || c.name) && !/frame|프레임/i.test(c.own || c.name) && !/[◀◁←]|back|prev|뒤로|이전|감소/i.test(c.own || c.name));
        if (stepBtn) {
          const hb = await readHud(); const r = await clickCtrl(stepBtn); await wait(300); await waitFrames(1); const ha = await readHud();
          const delta = hb.crank != null && ha.crank != null ? ((ha.crank - hb.crank) % 720 + 720) % 720 : null;
          const okStep = r.clicked && delta != null && Math.abs(delta - 1) <= 0.6;
          report.interactions.step1 = { before: hb.crank, after: ha.crank, delta, button: stepBtn.name.slice(0, 80) };
          addCheck('step_one_degree_works', 'motion', 'major', okStep, okStep ? `1-degree Step moved crank ${hb.crank} -> ${ha.crank} (delta ${delta})` : `1-degree Step failed: ${hb.crank} -> ${ha.crank} (delta ${delta}), button=${stepBtn.name.slice(0, 60)}`, report.interactions.step1, 'delta ≈ +1 deg');
        } else addCheck('step_one_degree_works', 'motion', 'minor', false, 'no 1-degree Step button found', null, true);
      }
    } catch (e) { addCheck('manual_crank_test', 'motion', 'major', false, `manual crank test error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- HUD mechanical sampling at 8 crank angles ----
    try {
      const crankCtrl = await findRange(/crank|크랭크|회전\s*각/i) || await findCtrl(c => c.kind === 'range' && Number(c.max) >= 360 && Number(c.max) <= 720);
      if (crankCtrl) {
        const samples = [];
        let hudShot45 = null, hudShot315 = null;
        for (const ang of [45, 135, 225, 315, 405, 495, 585, 675]) {
          const cc = await findRange(/crank|크랭크|회전\s*각/i) || crankCtrl;
          await setCtrlValue(cc, ang); await wait(260); await waitFrames(1);
          const h = await readHud(); samples.push({ ang, crank: h.crank, cam: h.cam, firingCyl: h.firingCyl, pistonPos: h.pistonPos, pistonVel: h.pistonVel, tiles: h.tiles });
          if (ang === 45) hudShot45 = await shot();
          if (ang === 315) hudShot315 = await shot();
        }
        report.hud.samples = samples;
        const angleErrors = samples.filter(s => s.crank == null || Math.abs(s.crank - s.ang) > 2).map(s => `${s.ang}->${s.crank}`);
        addCheck('hud_manual_angle_applied', 'mechanics', 'critical', angleErrors.length === 0,
          angleErrors.length ? `crank slider did not apply requested angles while stopped: ${angleErrors.join(', ')}` : 'crank slider applied all 8 sampled angles exactly (±2°) while stopped',
          { angleErrors, samples: samples.map(s => [s.ang, s.crank]) }, 'all samples match requested ±2°');
        // firing sequence: must be cyclic rotation of 1-8-4-3-6-5-7-2
        const seq = samples.map(s => s.firingCyl);
        const canonical = [1, 8, 4, 3, 6, 5, 7, 2];
        let orderOk = false, orderNote = '';
        if (seq.every(v => v != null) && new Set(seq).size === 8) {
          const rotations = canonical.map((_, i) => canonical.slice(i).concat(canonical.slice(0, i)).join(''));
          const rev = canonical.slice().reverse();
          const revRot = rev.map((_, i) => rev.slice(i).concat(rev.slice(0, i)).join(''));
          const got = seq.join('');
          orderOk = rotations.includes(got) || revRot.includes(got);
          orderNote = `observed sequence ${seq.join('-')} (${orderOk ? 'cyclic rotation of 1-8-4-3-6-5-7-2' : 'NOT a cyclic rotation of 1-8-4-3-6-5-7-2'})`;
        } else orderNote = `observed firing sequence incomplete/duplicated: ${seq.map(v => v ?? '?').join('-')}`;
        addCheck('hud_firing_order_sequence', 'mechanics', 'critical', orderOk, orderOk ? orderNote : `${orderNote} — current firing cylinder indicator does not follow the V8 firing order`, { seq }, 'cyclic rotation of 1-8-4-3-6-5-7-2');

        // cam half speed: cam = ±crank/2 + const (mod 360)
        const valid = samples.filter(s => s.crank != null && s.cam != null);
        let camOk = valid.length >= 6, camDetail = 'insufficient crank/cam samples', camMaxResidual = null, camSign = null;
        const crankUnwrapped = [];
        if (valid.length >= 3) {
          // Unwrap the displayed crank for the 0..720 sampling sweep: a 0..360 HUD wrap is a
          // separate display bug caught by hud_manual_angle_applied; cam mechanics are still tested.
          let prev = null;
          for (const s of valid) { let x = s.crank; while (prev != null && x < prev - 1) x += 360; prev = x; crankUnwrapped.push(x); }
          let best = null;
          for (const sign of [1, -1]) {
            const offs = valid.map((s, i) => ((s.cam - sign * (crankUnwrapped[i] / 2)) % 360 + 360) % 360);
            const base = offs[0];
            const residuals = offs.map(o => { let d = Math.abs(o - base); if (d > 180) d = 360 - d; return d; });
            const maxRes = Math.max(...residuals);
            if (!best || maxRes < best.maxRes) best = { sign, base, maxRes };
          }
          camSign = best.sign; camMaxResidual = +best.maxRes.toFixed(2);
          camOk = best.maxRes <= 3.0;
          camDetail = camOk ? `cam = ${best.sign > 0 ? '+' : '-'}crank/2 + ${best.base.toFixed(1)}° across ${valid.length} samples (max residual ${best.maxRes.toFixed(2)}°)`
            : `cam angle is not half crank speed: samples ${valid.map((s, i) => `${crankUnwrapped[i]}->${s.cam}`).join(', ')} (best residual ${best.maxRes.toFixed(1)}°)`;
        }
        addCheck('hud_cam_half_speed', 'mechanics', 'critical', camOk, camDetail, { camSign, camMaxResidual, pairs: valid.map((s, i) => [crankUnwrapped[i] ?? s.crank, s.cam]) }, 'cam = ±crank/2 + const mod 360, residual <= 3°');
        // cam sign should be same direction as crank probably; spec says half speed; sign info reported.

        // piston var
        const pvals = samples.map(s => s.pistonPos).filter(v => v != null);
        const pRange = pvals.length ? Math.max(...pvals) - Math.min(...pvals) : 0;
        const vvals = samples.map(s => s.pistonVel).filter(v => v != null);
        const pistonOk = pvals.length === samples.length && pRange > 5 && vvals.length === samples.length;
        addCheck('hud_piston_fields_live', 'hud', 'major', pistonOk, pistonOk ? `piston position varies ${pRange.toFixed(1)} over 8 crank samples; velocity present in all samples` : `piston position/velocity missing or static across crank samples (pos values: ${pvals.join(',')}; vel values: ${vvals.join(',')})`, { positions: samples.map(s => [s.ang, s.pistonPos]), velocities: samples.map(s => [s.ang, s.pistonVel]), range: +pRange.toFixed(2) }, 'pos varies >5 & 8 numeric velocity samples');

        // cylinder tiles / diagram
        const tileCount = Math.max(...samples.map(s => (s.tiles || []).length));
        const nums = samples[0]?.tiles ? Array.from(new Set(samples[0].tiles.map(t => (t.text.match(/^#?\s*([1-8])/) || [])[1]).filter(Boolean))).sort() : [];
        const allStrokeWords = samples[0] ? true : false;
        const stateText0 = samples[0]?.tiles?.map(t => t.text).join(' | ') || '';
        const stateText1 = samples[3]?.tiles?.map(t => t.text).join(' | ') || '';
        const tilesChanged = stateText0 !== stateText1;
        const diagramOk = tileCount >= 8 && nums.length === 8;
        addCheck('hud_cylinder_diagram_8', 'hud', 'major', diagramOk, diagramOk ? `8 cylinder state tiles detected (${stateText0.slice(0, 120)})` : `expected 8 cylinder state tiles labelled 1-8; found ${tileCount} tiles, numbers [${nums.join(',')}]`, { tileCount, nums, sample: stateText0.slice(0, 300) }, '8 tiles numbered 1-8');
        addCheck('hud_diagram_updates', 'hud', 'major', tilesChanged, tilesChanged ? 'cylinder state text changed between crank 45° and 315°' : 'cylinder diagram did not update between crank 45° and 315°', { at45: stateText0.slice(0, 240), at315: stateText1.slice(0, 240) }, 'state updates with crank');
        const sw = (await readHud()).strokeWords;
        const strokeOk = sw.intake && sw.compression && sw.power && sw.exhaust;
        addCheck('hud_stroke_states_distinct', 'hud', 'major', strokeOk, `stroke words in DOM: intake=${sw.intake}, compression=${sw.compression}, power=${sw.power}, exhaust=${sw.exhaust}`, sw, 'all four present');
        // left info panel updates with crank
        const leftRegion = { x0: 0, x1: region.x0, y0: 0, y1: 1 };
        const leftDiff = hudShot45 && hudShot315 ? diffPng(hudShot45, hudShot315, leftRegion) : { meanAbs: 0, changedFrac: 0 };
        addCheck('hud_left_panel_updates', 'hud', 'minor', leftDiff.meanAbs >= 0.05 || tilesChanged, `left panel pixel diff between crank 45° and 315°: ${leftDiff.meanAbs} (${(leftDiff.changedFrac * 100).toFixed(2)}% px)`, leftDiff, 'panel visually updates');
      } else addCheck('hud_sampling', 'mechanics', 'critical', false, 'no crank slider available for sampling', null, null);
    } catch (e) { addCheck('hud_sampling_test', 'mechanics', 'critical', false, `HUD sampling error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- extended kinematics / stroke-cycle sampling (24 angles, 30° steps) ----
    try {
      const crankCtrlX = await findRange(/crank|크랭크|회전\s*각/i) || await findCtrl(c => c.kind === 'range' && Number(c.max) >= 360 && Number(c.max) <= 720);
      if (!crankCtrlX) throw new Error('no crank slider');
      const angles = []; for (let a = 15; a < 720; a += 30) angles.push(a);
      const series = [];
      for (const ang of angles) {
        await setCtrlValue(crankCtrlX, ang); await wait(110); await waitFrames(1);
        const h = await readHud();
        series.push({ ang, crank: h.crank, rows: h.pistonRows || [], pos: h.pistonPos, vel: h.pistonVel, tiles: h.tiles || [] });
      }
      const n = series.length;
      const catOf = s => /흡기|흡입|intake/i.test(s) ? 'intake' : /압축|compression/i.test(s) ? 'compression' : /폭발|연소|동력|power|combustion/i.test(s) ? 'power' : /배기|exhaust/i.test(s) ? 'exhaust' : null;
      const corr = (a, b) => { const m = Math.min(a.length, b.length); if (m < 3) return 0; let sa = 0, sb = 0; for (let i = 0; i < m; i++) { sa += a[i]; sb += b[i]; } const ma = sa / m, mb = sb / m; let num = 0, da = 0, db = 0; for (let i = 0; i < m; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; } return (da > 1e-9 && db > 1e-9) ? num / Math.sqrt(da * db) : 0; };
      const perCyl = [];
      for (let cyl = 1; cyl <= 8; cyl++) perCyl.push({ cyl, pos: [], vel: [], cats: new Set(), missing: 0 });
      for (const s of series) {
        for (const pc of perCyl) {
          const row = s.rows.find(r => r.cyl === pc.cyl);
          if (row) { pc.pos.push(row.posMm); pc.vel.push(row.velMmS); } else { pc.missing++; }
          for (const t of s.tiles) { const m = t.text.match(/^#?\s*([1-8])/); if (m && Number(m[1]) === pc.cyl) { const c = catOf(t.text.slice(m[0].length)); if (c) pc.cats.add(c); } }
        }
      }
      const allRows = perCyl.every(pc => pc.missing === 0 && pc.pos.length === n);
      const curveFails = [], strokeFails = [];
      if (allRows) {
        for (const pc of perCyl) {
          const p = pc.pos, v = pc.vel;
          const range = Math.max(...p) - Math.min(...p);
          let periodDiff = 0; for (let i = 0; i < n / 2; i++) periodDiff += Math.abs(p[i] - p[i + n / 2]); periodDiff /= (n / 2);
          const d = p.map((_, i) => (p[(i + 1) % n] - p[(i - 1 + n) % n]) / 2);
          const c = Math.abs(corr(d, v));
          if (!(range > 10 && range < 200)) curveFails.push(`cyl${pc.cyl} range ${range.toFixed(1)}mm`);
          if (!(periodDiff <= Math.max(5, range * 0.12))) curveFails.push(`cyl${pc.cyl} 360° repeat error ${periodDiff.toFixed(1)}mm`);
          if (!(c >= 0.80)) curveFails.push(`cyl${pc.cyl} position-vs-velocity corr ${c.toFixed(2)}`);
          if (pc.cats.size < 4) strokeFails.push(`cyl${pc.cyl} strokes [${Array.from(pc.cats).join(',')}]`);
          pc.range = +range.toFixed(1); pc.periodDiff = +periodDiff.toFixed(2); pc.corr = +c.toFixed(3); pc.strokeSet = Array.from(pc.cats);
        }
      } else {
        // Fallback: single labelled piston field (not per-cylinder rows)
        const p = series.map(s => s.pos).filter(v => typeof v === 'number');
        const v = series.map(s => s.vel).filter(x => typeof x === 'number');
        if (p.length === n && v.length === n) {
          const range = Math.max(...p) - Math.min(...p); let periodDiff = 0; for (let i = 0; i < n / 2; i++) periodDiff += Math.abs(p[i] - p[i + n / 2]); periodDiff /= (n / 2);
          const d = p.map((_, i) => (p[(i + 1) % n] - p[(i - 1 + n) % n]) / 2); const c = Math.abs(corr(d, v));
          if (!(range > 5 && range < 200)) curveFails.push(`single range ${range.toFixed(1)}mm`);
          if (!(periodDiff <= Math.max(5, range * 0.12))) curveFails.push(`single 360° repeat error ${periodDiff.toFixed(1)}mm`);
          if (!(c >= 0.80)) curveFails.push(`single position-vs-velocity corr ${c.toFixed(2)}`);
          report.hud.curveSummary = { mode: 'single', range: +range.toFixed(1), periodDiff: +periodDiff.toFixed(2), corr: +c.toFixed(3) };
        } else curveFails.push('per-cylinder piston rows incomplete and no single piston field series available');
        const cats = new Set(); for (const s of series) for (const t of s.tiles) { const c = catOf(t.text.replace(/^#?\s*[1-8]\s*(?:번)?\s*/, '')); if (c) cats.add(c); }
        if (cats.size < 4) strokeFails.push(`only stroke categories [${Array.from(cats).join(',')}] observed`);
      }
      if (allRows) report.hud.curveSummary = { mode: 'per-cylinder', cylinders: perCyl.map(pc => ({ cyl: pc.cyl, range: pc.range, periodDiff: pc.periodDiff, corr: pc.corr, strokes: pc.strokeSet })) };
      const curveOk = curveFails.length === 0;
      addCheck('kinematics_curve_consistent', 'mechanics', 'critical', curveOk,
        curveOk ? `24-angle piston curves consistent${allRows ? ' for all 8 cylinders' : ' (single HUD field)'}: 360° periodic, position/velocity derivative correlated (|r|>=0.80), plausible range`
          : `piston curve inconsistency: ${curveFails.slice(0, 6).join('; ')}${curveFails.length > 6 ? ` (+${curveFails.length - 6} more)` : ''}`,
        report.hud.curveSummary || curveFails.slice(0, 10), 'range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80');
      const strokesOk = strokeFails.length === 0;
      addCheck('hud_cycle_all_strokes', 'mechanics', 'major', strokesOk,
        strokesOk ? `every cylinder visits all four strokes across 720°${allRows ? ' (8/8)' : ''}` : `stroke-cycle gaps: ${strokeFails.slice(0, 8).join('; ')}`,
        { strokeFails, allRows }, 'each cylinder shows intake/compression/power/exhaust across 720°');
    } catch (e) { addCheck('kinematics_curve_consistent', 'mechanics', 'critical', false, `extended kinematics sampling error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- paused interaction effects ----
    try {
      // set crank to a constant 225 deg while stopped for deterministic diffs
      const cc = await findRange(/crank|크랭크|회전\s*각/i); if (cc) { await setCtrlValue(cc, 225); await wait(250); await waitFrames(1); }

      // visibility toggles (per component): definitions come first so the default-view pass
      // can run before any other interaction changes X-ray/opacity/part visibility.
      const compMap = [
        ['block', /엔진\s*블록|engine\s*block/i], ['head', /실린[더드]\s*헤드|cylinder\s*head/i], ['pistons', /피스톤|piston/i],
        ['rods', /커넥팅\s*로드|커넥팅|연결봉|연킹\s*로드|connecting\s*rod|conrod|\brods?\b/i], ['crankshaft', /크랭크\s*(?:샤프트|shaft|축)|\bcrankshaft\b/i],
        ['camshaft', /캠\s*샤프트|캠샤프트|캠축|캠\s*shaft|cam\s*shaft|camshaft/i], ['valves', /밸브|valve/i], ['combustion', /연소|combustion/i],
      ];
      const visKinds = ['checkbox', 'switch', 'role-check', 'pressed'];
      const visName = x => visKinds.includes(x.kind) ? (x.name || '') : (x.own || '');
      const findVis = (re) => findCtrl(x => visKinds.includes(x.kind) && re.test(visName(x)) && !/투명도|opacity|focus|포커스|추적/i.test(visName(x)))
        || findCtrl(x => x.kind === 'button' && re.test(visName(x)) && !/투명도|opacity|focus|포커스|추적|단계별|staged/i.test(visName(x)));
      const testVisibilityPass = async () => {
        const res = {};
        for (const [key, re] of compMap) {
          const c = await findVis(re);
          if (!c) { res[key] = { found: false }; continue; }
          // ensure on: if checkbox and not checked, click once; if button pressed false, click once
          const isToggle = visKinds.includes(c.kind);
          if (isToggle && c.checked === false) { await clickCtrl(c); await wait(250); }
          const before = await shot();
          const cOff = await findVis(re);
          const rOff = await clickCtrl(cOff || c); await wait(380);
          const after = await shot();
          const ccOn = await findVis(re);
          await clickCtrl(ccOn || cOff || c); await wait(300);
          const d = diffPng(before, after, region);
          res[key] = { found: true, toggled: rOff.clicked, diff: d, control: (c.own || c.name).slice(0, 70) };
        }
        return res;
      };
      // Pass 1: exact initial default view — are internals actually visible/exposed by default?
      const visDefault = await testVisibilityPass();

      // exploded toggle
      const isStagedCtrl = c => /단계별|staged/i.test((c.own || '') + ' ' + (c.id || ''));
      const expCtrl = await findCtrl(c => ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind) && !isStagedCtrl(c) && (c.id === 'exploded' || (RE.exploded.test(c.own || '') && !/assembled|원상|복구/i.test(c.own || ''))));
      if (expCtrl) {
        const e0 = await shot();
        const r1 = await clickCtrl(expCtrl); await wait(1700);
        const e1 = await shot('08-exploded.png');
        // toggle back: prefer the same DOM control; fall back to a restore-labelled control
        const expBack = await findCtrl(c => ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind) && !isStagedCtrl(c) && ((expCtrl.id && c.id === expCtrl.id) || c.idx === expCtrl.idx))
          || await findCtrl(c => ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind) && !isStagedCtrl(c) && (c.id === 'exploded' || RE.exploded.test(c.own || '') || /원상|복구|restore|reset|assembled/i.test(c.own || '')));
        const r2 = await clickCtrl(expBack || expCtrl);
        const effect = diffPng(e0, e1, region);
        let e2 = null, restore = null;
        // Allow eased restore to finish at low SwiftShader FPS (the app caps dt at 50ms/frame).
        for (let i = 0; i < 8; i++) {
          await wait(900);
          e2 = await shot();
          restore = diffPng(e0, e2, region);
          if (restore.meanAbs <= Math.max(0.8, effect.meanAbs * 0.14)) break;
        }
        await shot('08b-exploded-restored.png');
        report.interactions.exploded = { r1, r2, effect, restore };
        const okEffect = r1.clicked && effect.meanAbs >= 0.8 && effect.changedFrac >= 0.015;
        addCheck('exploded_effect_visible', 'visual_toggle', 'major', okEffect, okEffect ? `Exploded View visibly moves parts (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(1)}% px)` : `Exploded View produced little/no visible change (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(2)}% px)`, report.interactions.exploded, 'diff>=0.8 & changedFrac>=0.015');
        const okRestore = r2.clicked && (restore.meanAbs <= Math.max(0.8, effect.meanAbs * 0.14));
        addCheck('exploded_restores_cleanly', 'visual_toggle', 'major', okRestore, okRestore ? `Exploded View restores near original (residual diff ${restore.meanAbs} vs effect ${effect.meanAbs})` : `Exploded View does not return cleanly: residual diff ${restore.meanAbs} vs effect ${effect.meanAbs}`, restore, `residual <= max(0.8, 14% of effect)`);
      } else addCheck('exploded_effect_visible', 'visual_toggle', 'major', false, 'Exploded View control not found', null, true);

      // xray toggle
      const xCtrl = await findCtrl(c => ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind) && RE.xray.test(c.name) && !/투명도|opacity/i.test(c.name));
      if (xCtrl) {
        const a = await shot(); const r1 = await clickCtrl(xCtrl); await wait(700); const b = await shot('09-xray.png');
        const x2 = await findCtrl(c => ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind) && RE.xray.test(c.name) && !/투명도|opacity/i.test(c.name));
        const r2 = await clickCtrl(x2 || xCtrl); await wait(700); const c = await shot();
        const effect = diffPng(a, b, region), restore = diffPng(a, c, region);
        report.interactions.xray = { r1, r2, effect, restore };
        const ok = r1.clicked && effect.meanAbs >= 0.6 && effect.changedFrac >= 0.012;
        addCheck('xray_effect_visible', 'visual_toggle', 'major', ok, ok ? `X-ray toggle changes render (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(1)}% px, restore ${restore.meanAbs})` : `X-ray toggle produced little/no visible change (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(2)}% px)`, report.interactions.xray, 'diff>=0.6 & changedFrac>=0.012');
      } else addCheck('xray_effect_visible', 'visual_toggle', 'major', false, 'X-ray toggle not found', null, true);

      // section control: button/checkbox toggle OR a select with an off/non-off option
      const sectionPred = c => {
        const text = [c.name, c.own, ...(c.options || []).map(o => o.text + ' ' + o.value)].join(' ');
        if (!RE.section.test(text)) return false;
        if (c.kind === 'select') return (c.options || []).length >= 2 && (c.options || []).some(o => !/^(off|none|0|-|없음|꺼짐)$/i.test(String(o.value).trim()) && !/^(off|none|없음)/i.test(String(o.text).trim()));
        return ['button', 'checkbox', 'pressed', 'role-check'].includes(c.kind);
      };
      const sCtrl = await findCtrl(sectionPred);
      if (sCtrl) {
        const a = await shot();
        let r1, r2;
        if (sCtrl.kind === 'select') {
          const nonOff = (sCtrl.options || []).find(o => !/^(off|none|0|-|없음|꺼짐)$/i.test(String(o.value).trim()) && !/^(off|none|없음)/i.test(String(o.text).trim()));
          const offOpt = (sCtrl.options || []).find(o => /^(off|none|0|-|없음|꺼짐)$/i.test(String(o.value).trim())) || (sCtrl.options || []).find(o => /^(off|none|없음)/i.test(String(o.text).trim()));
          const rr1 = await setCtrlValue(sCtrl, nonOff ? nonOff.value : (nonOff?.text || 'longitudinal')); await wait(700);
          const b = await shot('10-section.png');
          const s2 = await findCtrl(sectionPred);
          let offVal = offOpt ? offOpt.value : 'off';
          if (s2) {
            const o2 = (s2.options || []).find(o => /^(off|none|0|-|없음|꺼짐)$/i.test(String(o.value).trim())) || (s2.options || []).find(o => /^(off|none|없음)/i.test(String(o.text).trim()));
            if (o2) offVal = o2.value;
            const rr2 = await setCtrlValue(s2, offVal); await wait(700);
            r2 = { ok: rr2.ok, clicked: rr2.ok, label: s2.name.slice(0, 120), value: offVal };
          } else r2 = { clicked: false };
          r1 = { ok: rr1.ok, clicked: rr1.ok, label: sCtrl.name.slice(0, 120), value: nonOff ? nonOff.value : null };
          const c = await shot();
          const effect = diffPng(a, b, region), restore = diffPng(a, c, region);
          report.interactions.section = { kind: 'select', r1, r2, effect, restore };
          const ok = r1.clicked && effect.meanAbs >= 0.4 && effect.changedFrac >= 0.008;
          addCheck('section_effect_visible', 'visual_toggle', 'major', ok, ok ? `Section View (select) changes render (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(1)}% px, restore ${restore.meanAbs})` : `Section View produced little/no visible change (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(2)}% px)`, report.interactions.section, 'diff>=0.4 & changedFrac>=0.008');
        } else {
          const rr1 = await clickCtrl(sCtrl); await wait(700); const b = await shot('10-section.png');
          const s2 = await findCtrl(sectionPred);
          const rr2 = await clickCtrl(s2 || sCtrl); await wait(700); const c = await shot();
          r1 = rr1; r2 = rr2;
          const effect = diffPng(a, b, region), restore = diffPng(a, c, region);
          report.interactions.section = { kind: sCtrl.kind, r1, r2, effect, restore };
          const ok = r1.clicked && effect.meanAbs >= 0.4 && effect.changedFrac >= 0.008;
          addCheck('section_effect_visible', 'visual_toggle', 'major', ok, ok ? `Section View changes render (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(1)}% px, restore ${restore.meanAbs})` : `Section View produced little/no visible change (diff ${effect.meanAbs}, ${(effect.changedFrac * 100).toFixed(2)}% px)`, report.interactions.section, 'diff>=0.4 & changedFrac>=0.008');
        }
      } else addCheck('section_effect_visible', 'visual_toggle', 'major', false, 'Section View control not found', null, true);

      // block opacity slider (handle both 0..1 and 0..100 percent ranges; restore original value)
      const opCtrl = await findRange(/투명도|opacity|불투명도/i);
      if (opCtrl) {
        const isPct = Number(opCtrl.max || 100) > 2;
        const saved = opCtrl.value;
        const vLow = isPct ? 20 : 0.2, vHigh = isPct ? 90 : 0.9;
        const a = await shot(); const r1 = await setCtrlValue(opCtrl, vLow); await wait(500); const b = await shot();
        const op2 = await findRange(/투명도|opacity|불투명도/i); await setCtrlValue(op2, vHigh); await wait(500); const c = await shot();
        const opR = await findRange(/투명도|opacity|불투명도/i); if (opR) { await setCtrlValue(opR, saved); await wait(300); }
        const effect = diffPng(a, b, region), effect2 = diffPng(b, c, region);
        report.interactions.opacity = { r1, effect, effect2, saved, min: opCtrl.min, max: opCtrl.max, step: opCtrl.step };
        const ok = effect.meanAbs >= 0.15 || effect2.meanAbs >= 0.15;
        addCheck('opacity_slider_changes_visual', 'visual_toggle', 'minor', ok, ok ? `block opacity slider changes render (diffs ${effect.meanAbs}/${effect2.meanAbs})` : `opacity slider had little visual effect (diffs ${effect.meanAbs}/${effect2.meanAbs}; X-ray may be off/ignored)`, report.interactions.opacity, 'diff>=0.15');
      } else addCheck('opacity_slider_changes_visual', 'visual_toggle', 'minor', false, 'opacity slider not found', null, true);

      // Pass 2: lower opacity so internals are exposed, then test per-part toggle effects.
      let savedOp = null;
      const opForVis = await findRange(/투명도|opacity|불투명도/i);
      if (opForVis) {
        savedOp = { value: opForVis.value };
        const maxN = Number(opForVis.max || 100);
        await setCtrlValue(opForVis, maxN <= 1 ? 0.25 : 25); await wait(500);
      }
      const visResults = await testVisibilityPass();
      if (savedOp) {
        const opRestore = await findRange(/투명도|opacity|불투명도/i);
        if (opRestore) { await setCtrlValue(opRestore, savedOp.value); await wait(300); }
      }
      report.interactions.visibility = { default: visDefault, exposed: visResults };
      const foundCount = Object.values(visResults).filter(v => v.found).length;
      const effCount = Object.values(visResults).filter(v => v.found && v.toggled && (v.diff.meanAbs >= 0.03 || v.diff.changedFrac >= 0.0003)).length;
      const missingParts = Object.entries(visResults).filter(([, v]) => !v.found).map(([k]) => k);
      const noEffParts = Object.entries(visResults).filter(([, v]) => v.found && !(v.toggled && (v.diff.meanAbs >= 0.03 || v.diff.changedFrac >= 0.0003))).map(([k, v]) => `${k}(diff ${v.diff?.meanAbs})`);
      addCheck('visibility_toggles_present', 'visual_toggle', 'major', foundCount === 8, foundCount === 8 ? 'all 8 component visibility toggles found' : `missing visibility toggles: ${missingParts.join(', ')} (found ${foundCount}/8)`, visResults, '8/8 found');
      addCheck('visibility_toggles_effect', 'visual_toggle', 'major', effCount >= 7, effCount >= 7 ? `${effCount}/8 component toggles produce visible canvas change (with block opacity lowered)` : `${effCount}/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: ${noEffParts.join(', ') || 'none'}`, { foundCount, effCount, visResults }, '>=7/8 with visible change');
      const internalKeys = ['pistons', 'rods', 'crankshaft', 'camshaft', 'valves', 'combustion'];
      const internalVisibleDefault = internalKeys.filter(k => visDefault[k]?.found && visDefault[k]?.toggled && (visDefault[k].diff.meanAbs >= 0.03 || visDefault[k].diff.changedFrac >= 0.0003)).length;
      const weakDefault = internalKeys.filter(k => visDefault[k]?.found && !(visDefault[k].toggled && (visDefault[k].diff.meanAbs >= 0.03 || visDefault[k].diff.changedFrac >= 0.0003))).map(k => `${k}(diff ${visDefault[k]?.diff?.meanAbs})`);
      addCheck('default_view_exposes_internals', 'visual', 'major', internalVisibleDefault >= 5,
        internalVisibleDefault >= 5 ? `default view exposes ${internalVisibleDefault}/6 internal component toggles` : `default view hides internals: only ${internalVisibleDefault}/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: ${weakDefault.join(', ')}`,
        { internalVisibleDefault, weakDefault, visDefault }, '>=5/6 internal toggles visible in default view');
      const blockD = visResults.block?.diff?.meanAbs ?? 0, headD = visResults.head?.diff?.meanAbs ?? 0;
      const headIndependent = !(blockD >= 2 && headD >= 2 && Math.abs(blockD - headD) / Math.max(blockD, 0.001) < 0.02);
      addCheck('cylinder_head_toggle_independent', 'visual_toggle', 'major', headIndependent,
        headIndependent ? `block toggle diff ${blockD}, cylinder-head toggle diff ${headD} (distinct effects)` : `cylinder-head toggle diff ${headD} is identical to engine-block toggle diff ${blockD} — the head toggle hides the entire block instead of the heads`,
        { blockDiff: blockD, headDiff: headD }, 'head toggle effect differs from full block hide');

      // cylinder focus
      const focusSel = await findCtrl(c => c.kind === 'select' && (c.options || []).some(o => String(o.value) === '3' || /실린더\s*3|cylinder\s*3/i.test(o.text)));
      let focusOk = false, focusInfo = {};
      if (focusSel) {
        const before = await shot();
        const r = await setCtrlValue(focusSel, '3'); await wait(700); const after = await shot('11-cylinder-focus3.png');
        const diff = diffPng(before, after, region);
        const fs2 = await findCtrl(c => c.kind === 'select' && (c.options || []).some(o => String(o.value) === '3' || /실린더\s*3|cylinder\s*3/i.test(o.text)));
        const hold = fs2 && (fs2.options || []).find(o => /^(?:-1|0|none|없음|all|전체)$/i.test(o.value) || /없음|none|전체|all/i.test(o.text));
        if (fs2 && hold) { await setCtrlValue(fs2, hold.value); await wait(500); }
        focusInfo = { found: true, set: r, diff, selected: focusSel.name.slice(0, 80) };
        focusOk = r.ok && diff.meanAbs >= 0.25;
      } else {
        // try buttons numbered 3 near focus text
        const buttons = await getControls();
        const hasCylBtns = buttons.some(c => ['button', 'pressed'].includes(c.kind) && /^3$|실린더\s*3|cylinder\s*3/i.test(c.name.trim()));
        if (hasCylBtns) {
          const before = await shot();
          const btn = buttons.find(c => ['button', 'pressed'].includes(c.kind) && /^3$|실린더\s*3|cylinder\s*3/i.test(c.name.trim()));
          const r = await clickCtrl(btn); await wait(700); const after = await shot();
          const diff = diffPng(before, after, region);
          focusInfo = { found: true, via: 'button', r, diff };
          focusOk = r.clicked && diff.meanAbs >= 0.25;
        } else focusInfo = { found: false };
      }
      report.interactions.cylinderFocus = focusInfo;
      addCheck('cylinder_focus_works', 'visual_toggle', 'major', focusOk, focusOk ? `Cylinder Focus 3 highlights/filters parts (diff ${focusInfo.diff.meanAbs})` : (focusInfo.found ? `Cylinder Focus 3 produced little/no visible change (diff ${focusInfo.diff?.meanAbs})` : 'Cylinder Focus control with cylinder numbers 1-8 not found'), focusInfo, 'diff>=0.25');
    } catch (e) { addCheck('paused_visual_toggles', 'visual_toggle', 'major', false, `toggle test error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- camera presets ----
    try {
      const camBtns = (await getControls()).filter(c => ['button', 'pressed'].includes(c.kind) && c.visible && RE.camView.test(c.name) && !RE.camExclude.test(c.name));
      const tested = [];
      let prev = await shot();
      for (const ctrl of camBtns.slice(0, 8)) {
        const cur = (await getControls()).find(c => c.idx === ctrl.idx) || ctrl;
        const r = await clickCtrl(cur); await wait(1100);
        const now = await shot(); const d = diffPng(prev, now, region);
        tested.push({ label: ctrl.name.slice(0, 70), clicked: r.clicked, diff: d });
        prev = now;
      }
      report.interactions.cameraPresets = { found: camBtns.map(c => c.name.slice(0, 60)), tested };
      const working = tested.filter(t => t.clicked && t.diff.meanAbs >= 0.15).length;
      addCheck('camera_presets_work', 'visual_toggle', 'major', working >= 3, working >= 3 ? `${working}/${tested.length} camera presets visibly move the view` : `only ${working}/${tested.length} camera presets visibly changed the view (found: ${camBtns.map(c => c.name.slice(0, 30)).join(', ')})`, tested, '>=3 presets with diff>=0.15');
      const fullBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /전체|full\s*(?:view)?|overview|reset\s*view/i.test(c.own || c.name) && !/자동|auto|360/i.test(c.own || ''));
      if (fullBtn) {
        await clickCtrl(fullBtn); await wait(2200);
        const fb = await shot('12-camera-full.png');
        const fm = metricPng(fb, centralCrop);
        const fullOk = fm.coverage >= 0.42 && Math.abs(fm.centerOffsetX) <= 0.12 && (fm.brightBboxWidthFrac ?? 0) >= 0.60 && (fm.brightBboxHeightFrac ?? 0) >= 0.50;
        addCheck('camera_full_view_frames_engine', 'visual', 'major', fullOk,
          fullOk ? `full-view preset frames engine: coverage ${(fm.coverage * 100).toFixed(1)}%, bright bbox ${(fm.brightBboxWidthFrac * 100).toFixed(1)}% x ${(fm.brightBboxHeightFrac * 100).toFixed(1)}%, centerX ${fm.centerOffsetX}`
            : `full-view preset leaves engine poorly framed: coverage ${(fm.coverage * 100).toFixed(1)}% (need 42%), bright bbox ${(fm.brightBboxWidthFrac * 100).toFixed(1)}% x ${(fm.brightBboxHeightFrac * 100).toFixed(1)}% (need 60% x 50%), centerX ${fm.centerOffsetX}`,
          { coverage: fm.coverage, brightBboxWidthFrac: fm.brightBboxWidthFrac, brightBboxHeightFrac: fm.brightBboxHeightFrac, brightBboxAspect: fm.brightBboxAspect, centerOffsetX: fm.centerOffsetX }, 'coverage>=0.42, bright bboxW>=0.60/H>=0.50, |centerX|<=0.12');
      } else addCheck('camera_full_view_frames_engine', 'visual', 'major', false, 'no full/overview camera preset control found', null, true);
    } catch (e) { addCheck('camera_presets_test', 'visual_toggle', 'major', false, `camera preset test error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- optional controls ----
    try {
      // screenshot button -> download or dataURL? just check control exists and click without error
      const shotBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /스크린샷|screenshot|capture|png/i.test(c.name));
      const recBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /녹화|record|webm/i.test(c.name));
      const soundBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /사운드|소리|음소거|sound|audio|mute/i.test(c.name));
      const autoBtn = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && (RE.camView.test(c.name) ? /자동|오토|auto|360|프레젠테이션|presentation/i.test(c.name) : /자동\s*회전|오토|auto\s*-?rotat|360|프레젠테이션|presentation/i.test(c.name)));
      const teach = await findCtrl(c => ['checkbox', 'switch', 'role-check', 'button', 'select'].includes(c.kind) && /교육|teaching|single\s*cylinder|단일\s*실린더/i.test(c.name) && (c.kind !== 'select' || (c.options || []).some(o => /(?:^|\D)[1-8](?:\D|$)/.test(o.value + ' ' + o.text))));
      report.interactions.optionalFound = { screenshot: !!shotBtn, record: !!recBtn, sound: !!soundBtn, autoRotate: !!autoBtn, teaching: !!teach };
      addCheck('optional_controls_present', 'optional', 'minor', !!(shotBtn && recBtn && soundBtn && autoBtn), `screenshot=${!!shotBtn}, record=${!!recBtn}, sound=${!!soundBtn}, autoRotate=${!!autoBtn}, teaching=${!!teach}`, report.interactions.optionalFound, 'screenshot/record/sound/autoRotate all present');
      addCheck('optional_teaching_mode', 'optional', 'minor', !!teach, teach ? 'teaching mode control found' : 'teaching mode / single-cylinder teaching control not found (spec section 12)', !!teach, true);
      if (autoBtn) {
        // ensure engine stopped for camera movement isolation
        const before = await shot();
        const r = await clickCtrl(autoBtn); await wait(900); const after = await shot(); await clickCtrl(await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /자동\s*회전|오토|auto\s*-?rotat|360|프레젠테이션|presentation/i.test(c.name)) || autoBtn); await wait(200);
        const d = diffPng(before, after, region);
        report.interactions.autoRotate = { r, diff: d };
        addCheck('optional_auto_rotate_changes', 'optional', 'minor', d.meanAbs >= 0.15, d.meanAbs >= 0.15 ? `auto-rotate moves camera while stopped (diff ${d.meanAbs})` : `auto-rotate produced no visible view change while stopped (diff ${d.meanAbs})`, d, 'diff>=0.15');
      }
      if (soundBtn) {
        const readAudio = () => page.evaluate(() => ({ ctx: window.__sg?.audioContexts || 0, resume: window.__sg?.audioResumes || 0, suspend: window.__sg?.audioSuspends || 0, osc: window.__sg?.oscillators || 0 }));
        const before = await readAudio();
        const r = await clickCtrl(soundBtn); await wait(600);
        const after = await readAudio();
        const sound2 = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /사운드|소리|음소거|sound|audio|mute/i.test(c.name));
        const uiChanged = !!(sound2 && (sound2.cls !== soundBtn.cls || sound2.checked !== soundBtn.checked || sound2.name !== soundBtn.name));
        const audioChanged = after.ctx > before.ctx || after.resume > before.resume || after.suspend > before.suspend || after.osc > before.osc || (soundBtn.audioPtr && false);
        const okSound = r.clicked && (audioChanged || uiChanged);
        report.interactions.sound = { clicked: r.clicked, before, after, uiChanged };
        addCheck('optional_sound_responds', 'optional', 'minor', okSound, okSound ? `sound toggle responded (audio events: ctx ${before.ctx}->${after.ctx}, resume ${before.resume}->${after.resume}, suspend ${before.suspend}->${after.suspend}, osc ${before.osc}->${after.osc}; UI changed=${uiChanged})` : `sound toggle click had no detectable audio or UI effect — control may be inert`, report.interactions.sound, 'audio event or UI state changes');
        if (r.clicked && sound2) { await clickCtrl(await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /사운드|소리|음소거|sound|audio|mute/i.test(c.name)) || soundBtn); await wait(150); }
      }
      if (recBtn) {
        const r1 = await clickCtrl(recBtn); await wait(600);
        const recState = await readHud().then(h => h.textSample).catch(() => '');
        const btnNow = await findCtrl(c => ['button', 'pressed'].includes(c.kind) && /녹화|record|webm|중지|stop/i.test(c.name));
        report.interactions.record = { r1, btnNow: btnNow ? btnNow.name.slice(0, 80) : null, statusSnippet: recState.slice(-200) };
        const okRec = r1.clicked && btnNow != null;
        addCheck('optional_recording_responds', 'optional', 'minor', okRec, okRec ? 'record control click changed UI state' : 'record click did not produce a detectable state change', report.interactions.record, 'state/button changes');
      }
      if (shotBtn) {
        let downloaded = false;
        page.once('download', () => { downloaded = true; });
        const before = await page.evaluate(() => ({ dataUrls: window.__sg?.dataUrls || 0, blobs: window.__sg?.blobs || 0 }));
        const r = await clickCtrl(shotBtn); await wait(1200);
        const after = await page.evaluate(() => ({ dataUrls: window.__sg?.dataUrls || 0, blobs: window.__sg?.blobs || 0 }));
        const exportInvoked = after.dataUrls > before.dataUrls || after.blobs > before.blobs;
        report.interactions.screenshot = { clicked: r.clicked, downloadEvent: downloaded, before, after, exportInvoked };
        addCheck('optional_screenshot_responds', 'optional', 'minor', r.clicked && (downloaded || exportInvoked), (downloaded || exportInvoked) ? `screenshot button exported canvas (download=${downloaded}, toDataURL ${before.dataUrls}->${after.dataUrls}, toBlob ${before.blobs}->${after.blobs})` : `screenshot click did not invoke canvas export or trigger a download (toDataURL ${before.dataUrls}->${after.dataUrls}, toBlob ${before.blobs}->${after.blobs})`, report.interactions.screenshot, 'toDataURL/toBlob increases or download fires');
      }
    } catch (e) { addCheck('optional_controls_test', 'optional', 'minor', false, `optional controls error: ${String(e).slice(0, 200)}`, null, null); }

    // ---- runtime errors ----
    report.runtime = { pageErrors: pageErrors.slice(0, 20), consoleErrors: consoleErrors.slice(0, 20) };
    addCheck('no_runtime_errors', 'functional', 'critical', pageErrors.length === 0 && consoleErrors.length === 0, pageErrors.length || consoleErrors.length ? `runtime errors: ${pageErrors.concat(consoleErrors).slice(0, 3).join(' | ').slice(0, 400)}` : 'no page or console errors', report.runtime, '0 errors');

    // korean UI chars
    const lastHud = await readHud();
    addCheck('korean_ui', 'functional', 'minor', (lastHud.koreanChars || 0) >= 20, `Korean characters in DOM: ${lastHud.koreanChars}`, lastHud.koreanChars, '>=20');
    // HUD required fields
    const hudFields = { rpm: lastHud.rpm != null, crank: lastHud.crank != null, cam: lastHud.cam != null, firingCyl: lastHud.firingCyl != null, firingOrder: !!lastHud.firingOrderMatch, pistonPos: lastHud.pistonPos != null, pistonVel: lastHud.pistonVel != null, tiles8: (lastHud.tileNumbers || []).length === 8, allStrokes: Object.values(lastHud.strokeWords || {}).every(Boolean) };
    report.hud.requiredFields = hudFields;
    const missingFields = Object.entries(hudFields).filter(([, v]) => !v).map(([k]) => k);
    addCheck('hud_required_fields', 'hud', 'major', missingFields.length === 0, missingFields.length ? `missing/malformed HUD fields: ${missingFields.join(', ')}` : 'all required HUD fields parsed with numeric values and 8 cylinder tiles', hudFields, 'all true');
    if (lastHud.rpm == null) addCheck('hud_rpm_parse', 'hud', 'major', false, 'RPM label/value not parseable from DOM', lastHud.raw, true);
  } catch (e) {
    report.fatal = String(e && e.stack || e).slice(0, 2000);
  } finally {
    try { await browser.close(); } catch {}
    try { if (serverProc) { spawnSync('taskkill', ['/PID', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' }); } } catch {}
  }
}

// ---------------- summary + main ----------------
function summarize() {
  const bySeverity = { critical: { pass: 0, fail: 0 }, major: { pass: 0, fail: 0 }, minor: { pass: 0, fail: 0 } };
  for (const c of report.checks) { if (bySeverity[c.severity]) bySeverity[c.severity][c.pass ? 'pass' : 'fail']++; }
  const counts = { total: report.checks.length, passed: report.checks.filter(c => c.pass).length, failed: report.checks.filter(c => !c.pass).length };
  const weights = { critical: 5, major: 2, minor: 1 };
  let wPass = 0, wTot = 0; for (const c of report.checks) { const w = weights[c.severity] || 1; wTot += w; if (c.pass) wPass += w; }
  report.summary = { counts, bySeverity, weightedScore: +(wPass / Math.max(1, wTot)).toFixed(3), verdict: report.failures.some(f => f.severity === 'critical') ? 'FAIL (critical)' : report.failures.some(f => f.severity === 'major') ? 'FAIL (major)' : report.failures.length ? 'PASS (minor issues)' : 'PASS', generatedAt: new Date().toISOString() };
  return report.summary;
}

try {
  await main();
} catch (e) {
  report.fatal = String(e && e.stack || e).slice(0, 3000);
}
function renderMarkdown() {
  const lines = [];
  lines.push('# Strict V8 eval diagnostics', '');
  lines.push(`Generated: ${report.summary.generatedAt}`);
  lines.push(`Verdict: **${report.summary.verdict}** — weighted score ${report.summary.weightedScore}, checks passed ${report.summary.counts.passed}/${report.summary.counts.total}`, '');
  lines.push(`Critical: ${report.summary.bySeverity.critical.pass} pass / ${report.summary.bySeverity.critical.fail} fail; Major: ${report.summary.bySeverity.major.pass} / ${report.summary.bySeverity.major.fail}; Minor: ${report.summary.bySeverity.minor.pass} / ${report.summary.bySeverity.minor.fail}`, '');
  if (report.visual?.ours) {
    const o = report.visual.ours, r = report.visual.reference, x = report.visual.ratios;
    lines.push('## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)', '');
    lines.push('| Metric | Ours | Reference | Ratio |', '|---|---:|---:|---:|');
    for (const k of ['meanLum', 'silverFrac', 'brightFrac', 'darkFrac', 'coverage', 'edgeDensity', 'saturatedFrac']) lines.push(`| ${k} | ${o[k]} | ${r[k]} | ${x[k]} |`);
    lines.push('');
  }
  lines.push('## Failures (what is wrong)', '');
  const order = { critical: 0, major: 1, minor: 2 };
  const fails = report.failures.slice().sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3) || a.category.localeCompare(b.category));
  if (!fails.length) lines.push('No failures.');
  for (const f of fails) lines.push(`- **[${f.severity}] ${f.id}** (${f.category}): ${f.detail}${f.threshold != null ? ` [threshold: ${typeof f.threshold === 'object' ? JSON.stringify(f.threshold) : f.threshold}]` : ''}`);
  lines.push('', '## All checks', '');
  lines.push('| Result | Severity | Category | Check | Detail |', '|---|---|---|---|---|');
  for (const c of report.checks) lines.push(`| ${c.pass ? 'PASS' : 'FAIL'} | ${c.severity} | ${c.category} | ${c.id} | ${String(c.detail).replace(/\|/g, '/').slice(0, 260)} |`);
  return lines.join('\n') + '\n';
}
const summary = summarize();
fs.writeFileSync(path.join(outDir, 'strict-grade.json'), JSON.stringify(report, null, 2), 'utf8');
fs.writeFileSync(path.join(outDir, 'strict-report.md'), renderMarkdown(), 'utf8');
console.log(JSON.stringify({ outDir, summary, failures: report.failures.map(f => ({ id: f.id, severity: f.severity, category: f.category, detail: f.detail })) }, null, 2));
process.exit(0);
