#!/usr/bin/env node
// Strict V3 "reference-tier" grader for the V8 simulator eval.
//
// v2 (strict-grade.mjs) answered "does the app work and roughly resemble the
// reference video?". v3 asks the harder question the operator raised: "does it
// look and feel like a professionally produced interactive V8 simulator, at the
// level of aydintb/v8-engine / the reference-tier screenshot?".
//
// It layers MUCH stricter black-box checks on top of the v2 spirit:
//  - full-bleed studio canvas + dark-glass overlay panels + tight width budget
//  - central-crop visual fidelity thresholds derived from the measured
//    reference implementation (aydintb/v8-engine@90d8262; see REF below)
//  - color/material richness, dark studio balance, geometry workload
//  - assembly evidence: test stand, timing drive, throttle/intake, headers,
//    fasteners, quality lighting rig (point/hemi light + shadows + PMREM env),
//    raycast part inspection, post effects
//  - product-tier UI richness: >=12 component toggles, >=3 display sliders,
//    analog tach/dial, >=2 live plots, >=3 in-canvas callout labels,
//    click-to-inspect part card, audio control, unclipped controls
//  - behavior: default autoplay, pause/hold + resume, manual crank, RPM range
//    0..8000, slow motion + 1-degree step, exploded restore, x-ray + cutaway,
//    >=5 camera presets with framing, component toggle effects.
//
// Frozen grade.mjs / rubric.md / SPEC.md are untouched; this is a companion
// diagnostic grader. Run v2 + v3 together.
//
// Usage:
//   node strict-grade-v3.mjs --dir <project-dir> --out <out-dir> [--port 4192]
//                            [--base-url http://127.0.0.1:4190/] [--skip-build]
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
  console.error('usage: node strict-grade-v3.mjs --dir <project-dir> --out <out-dir> [--port 4192] [--base-url http://...] [--skip-build]');
  process.exit(2);
}
const projectDir = args.dir ? path.resolve(args.dir) : process.cwd();
const outDir = path.resolve(args.out || path.join(__dirname, 'runs', 'strict-v3-latest'));
const shotsDir = path.join(outDir, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });
const port = Number(args.port || 4192);
const baseUrl = args['base-url'] || null;
const skipBuild = !!args['skip-build'] || !!baseUrl;

function trunc(s, n = 8000) { if (s == null) return s; s = String(s); return s.length > n ? s.slice(-n) : s; }
function runCmd(cmd, cwd, timeoutMs = 240000, env = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', timeout: timeoutMs, env: { ...process.env, CI: '1', NO_COLOR: '1', ...env }, maxBuffer: 32 * 1024 * 1024 });
  return { cmd, exit: r.status, ms: Date.now() - t0, stdout: trunc(r.stdout || ''), stderr: trunc(r.stderr || ''), error: r.error ? String(r.error.message || r.error) : null };
}
function findBrowser() {
  const candidates = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}

// ---------------- reference-tier constants ----------------
// Measured from aydintb/v8-engine@90d8262 (Qwen4-35B-A3B Basalt MXFP8 1M build)
// rendered by this harness under headless Chrome SwiftShader at 1280x720.
// central = crop x[0.28,0.72] y[0,1] on the initial load screenshot (same crop
// as strict-grade.mjs / reference-21.1s.png); full = whole 1280x720 frame.
const REF = {
  source: 'aydintb/v8-engine@90d8262 (reference implementation, measured 2026-12-17)',
  central: {
    meanLum: 71.42, stdLum: 66.89, brightFrac: 0.2319, darkFrac: 0.2658, coverage: 0.7006,
    brightCoverage: 0.5182, silverFrac: 0.1452, saturatedFrac: 0.1494, edgeDensity: 0.1676,
    clipFrac: 0.0007, bboxWidthFrac: 0.996, bboxHeightFrac: 0.965, bboxAspect: 1.032,
    brightBboxWidthFrac: 0.996, brightBboxHeightFrac: 0.965, brightBboxAspect: 1.032,
    centerOffsetX: -0.002, centerOffsetY: 0.029,
    midFrac: 0.343, strongEdgeDensity: 0.087, gradMean: 15.9, lapMean: 13.7,
    localContrast: 28.4, localContrastP90: 70.7,
  },
  full: {
    meanLum: 52.33, stdLum: 53.65, brightFrac: 0.1213, darkFrac: 0.4019, coverage: 0.5457,
    silverFrac: 0.0749, saturatedFrac: 0.1418, edgeDensity: 0.1567, clipFrac: 0.0002,
    midFrac: 0.3215, bright200Frac: 0.0391, strongEdgeDensity: 0.08, gradMean: 14.5,
    lapMean: 14.8, localContrast: 22.8, localContrastP90: 62.5,
  },
  webgl: { primitivesPerFrame: 205568, drawCallsPerFrame: 821 },
  panels: { overlayWidthFrac: 0.234 },
};

// ---------------- report helpers ----------------
const report = {
  grader: 'strict-v3.1-reference-tier-hardened',
  started: new Date().toISOString(), projectDir, outDir, port, baseUrl,
  reference: REF,
  build: null, typecheck: null, tests: null, serve: null,
  source: null, layout: {}, visual: {}, features: {}, behavior: {}, webgl: {},
  checks: [], screenshots: {},
};
function addCheck(id, category, severity, pass, detail, measured, threshold) {
  const c = { id, category, severity, pass: !!pass, detail: detail || '', measured: measured ?? null, threshold: threshold ?? null };
  report.checks.push(c);
  return c;
}
function hasCheck(id) { return report.checks.some(c => c.id === id); }
function errText(e) { return String((e && (e.stack || e.message)) || e || 'unknown error').slice(0, 320); }
function catchAdd(id, category, severity, prefix, e) { if (!hasCheck(id)) addCheck(id, category, severity, false, prefix + ': ' + errText(e), null, null); }

// ---------------- static source scan (comments stripped) ----------------
function stripComments(t) {
  return String(t).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function scanSource(dir) {
  const srcDir = fs.existsSync(path.join(dir, 'src')) ? path.join(dir, 'src') : dir;
  const files = [];
  (function walk(d) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (/\.(ts|tsx|js|mjs|jsx)$/.test(e.name)) files.push(p);
    }
  })(srcDir);
  const code = files.map(f => stripComments(fs.readFileSync(f, 'utf8'))).join('\n');
  const count = (re) => { const m = code.match(re); return m ? m.length : 0; };
  const ev = {
    files: files.length,
    stand: count(/\bstand\b|\btestStand\b|\bdyno(?:mometer)?\b|\bchassis\b/gi),
    timingDrive: count(/\bchain\b|\bsprocket(?:s)?\b|\bbelt\b|timingChain/gi),
    throttle: count(/throttle/gi),
    intake: count(/\bintake\b|\bplenum\b|intakeManifold/gi),
    exhaust: count(/\bheader\b|\bheaders\b|exhaustHeader|\bexhaust\s*manifold\b|exhaustManifold|\bexhaust\b/gi),
    fasteners: count(/bolt|fastener|screw|\bstuds?\b|\bnuts?\b/gi),
    pointOrHemiLights: count(/new\s+(?:THREE\.)?(?:PointLight|SpotLight|HemisphereLight|RectAreaLight)\b/g),
    dirLights: count(/new\s+(?:THREE\.)?DirectionalLight\b/g),
    castShadow: count(/castShadow\s*=\s*true|castShadow\s*:\s*true/g),
    pmrem: count(/PMREMGenerator|RoomEnvironment|\.environment\s*=|scene\.environment/gi),
    raycaster: count(/\bRaycaster\b/g),
    postFx: count(/UnrealBloom|EffectComposer|emissiveIntensity/gi),
    instancing: count(/InstancedMesh/g),
    floorOrGrid: count(/\bfloor\b|\bground\b|GridHelper|testCell/gi),
    pbr: count(/MeshStandardMaterial|MeshPhysicalMaterial/gi),
  };
  return { files, evidence: ev };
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
  let n = 0, sum = 0, sum2 = 0, bright = 0, dark = 0, cov = 0, silver = 0, sat = 0, edge = 0, edge60 = 0, gsum = 0, lap = 0, clip = 0, mid = 0, bright200 = 0;
  let bx0 = S, by0 = S, bx1 = 0, by1 = 0, bbx0 = S, bby0 = S, bbx1 = 0, bby1 = 0, bcov = 0;
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x; const l = lum[i];
    n++; sum += l; sum2 += l * l;
    const r = rr[i], g = gg[i], b = bb[i];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx > 0 ? (mx - mn) / mx : 0;
    if (l > 110) bright++;
    if (l < 20) dark++;
    if (l >= 40 && l < 110) mid++;
    if (l > 200) bright200++;
    if (l > 28) { cov++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (l > 50) { bcov++; if (x < bbx0) bbx0 = x; if (x > bbx1) bbx1 = x; if (y < bby0) bby0 = y; if (y > bby1) bby1 = y; }
    if (l > 245) clip++;
    if (l >= 70 && l <= 235 && s < 0.12) silver++;
    if (s > 0.28 && l > 35) sat++;
    const gx = lum[i + 1] - lum[i - 1], gy = lum[i + S] - lum[i - S];
    const gm = Math.sqrt(gx * gx + gy * gy);
    gsum += gm;
    if (gm > 24) edge++;
    if (gm > 60) edge60++;
    lap += Math.abs(lum[i - 1] + lum[i + 1] + lum[i - S] + lum[i + S] - 4 * l);
  }
  // Local contrast: std of luminance inside 16x16 blocks of the 480-grid.
  const _bs = 16; const _blocks = [];
  for (let by = 0; by + _bs <= S; by += _bs) for (let bx = 0; bx + _bs <= S; bx += _bs) {
    let s = 0, s2 = 0, c = 0;
    for (let y = by; y < by + _bs; y++) for (let x = bx; x < bx + _bs; x++) { const v = lum[y * S + x]; s += v; s2 += v * v; c++; }
    const m = s / c; _blocks.push(Math.sqrt(Math.max(0, s2 / c - m * m)));
  }
  const _lcMean = _blocks.reduce((a, b) => a + b, 0) / Math.max(1, _blocks.length);
  _blocks.sort((a, b) => a - b);
  const _lcP90 = _blocks[Math.floor(_blocks.length * 0.9)] || 0;
  const mean = sum / Math.max(1, n), std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  const cx = bx0 <= bx1 ? (bx0 + bx1) / 2 : S / 2, cy = by0 <= by1 ? (by0 + by1) / 2 : S / 2;
  const bw = bbx1 >= bbx0 ? (bbx1 - bbx0 + 1) : 0, bh = bby1 >= bby0 ? (bby1 - bby0 + 1) : 0;
  return {
    meanLum: +mean.toFixed(2), stdLum: +std.toFixed(2), brightFrac: +(bright / Math.max(1, n)).toFixed(4),
    darkFrac: +(dark / Math.max(1, n)).toFixed(4), midFrac: +(mid / Math.max(1, n)).toFixed(4),
    bright200Frac: +(bright200 / Math.max(1, n)).toFixed(4),
    coverage: +(cov / Math.max(1, n)).toFixed(4), brightCoverage: +(bcov / Math.max(1, n)).toFixed(4),
    silverFrac: +(silver / Math.max(1, n)).toFixed(4), saturatedFrac: +(sat / Math.max(1, n)).toFixed(4),
    edgeDensity: +(edge / Math.max(1, n)).toFixed(4), clipFrac: +(clip / Math.max(1, n)).toFixed(4),
    strongEdgeDensity: +(edge60 / Math.max(1, n)).toFixed(4), gradMean: +(gsum / Math.max(1, n)).toFixed(2), lapMean: +(lap / Math.max(1, n)).toFixed(2),
    localContrast: +_lcMean.toFixed(2), localContrastP90: +_lcP90.toFixed(2),
    bboxWidthFrac: +((bx1 - bx0 + 1) / S).toFixed(3), bboxHeightFrac: +((by1 - by0 + 1) / S).toFixed(3),
    bboxAspect: +(((bx1 - bx0 + 1) / Math.max(1, by1 - by0 + 1))).toFixed(3),
    brightBboxWidthFrac: +(bw / S).toFixed(3), brightBboxHeightFrac: +(bh / S).toFixed(3),
    brightBboxAspect: +(bw / Math.max(1, bh)).toFixed(3),
    centerOffsetX: +(((cx - S / 2) / (S / 2))).toFixed(3), centerOffsetY: +(((cy - S / 2) / (S / 2))).toFixed(3),
  };
}
const CENTRAL_CROP = { x0: 0.28, x1: 0.72, y0: 0, y1: 1 };
function maxDiffAmong(imgs) {
  let best = { meanAbs: 0, changedFrac: 0 };
  for (let i = 0; i < imgs.length; i++) for (let j = i + 1; j < imgs.length; j++) {
    const d = diffPng(imgs[i], imgs[j], motionRegion);
    if (d.meanAbs > best.meanAbs) best = d;
  }
  return best;
}
const FULL_CROP = { x0: 0, x1: 1, y0: 0, y1: 1 };

// ---------------- in-page collectors ----------------
function collectControlsInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const SEL = 'button, input, select, [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [aria-pressed], [aria-checked]';
  document.querySelectorAll('[data-sg-index]').forEach(e => e.removeAttribute('data-sg-index'));
  const out = []; let idx = 0;
  for (const el of document.querySelectorAll(SEL)) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'input' && type === 'hidden') continue;
    let kind = '';
    if (tag === 'select') kind = 'select';
    else if (tag === 'input') {
      if (type === 'range') kind = 'range'; else if (type === 'checkbox') kind = 'checkbox'; else if (type === 'radio') kind = 'radio';
      else if (type === 'number') kind = 'number'; else if (type === 'button' || type === 'submit' || type === 'reset') kind = 'button'; else kind = 'text';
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
      idx, kind, tag, type, id: el.id || '', visible, own: own.slice(0, 120), name, label: clean(name + ' ' + row), row: row.slice(0, 220),
      value: ['input', 'select', 'textarea'].includes(tag) ? String(el.value ?? '') : '',
      min: el.getAttribute('min'), max: el.getAttribute('max'), step: el.getAttribute('step'),
      checked: (type === 'checkbox' || type === 'radio') ? !!el.checked : el.getAttribute('aria-checked') === 'true' ? true : el.getAttribute('aria-checked') === 'false' ? false : (el.hasAttribute('aria-pressed') ? el.getAttribute('aria-pressed') === 'true' : undefined),
      cls: clean(typeof el.className === 'string' ? el.className : ''), disabled: !!el.disabled, options,
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      inViewport: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
    });
    idx++;
  }
  return out;
}

function layoutV3InPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const W = innerWidth, H = innerHeight;
  const SEL = 'button, input, select, [role="button"], [role="switch"], [role="checkbox"], [role="slider"]';
  const clipped = [];
  for (const el of document.querySelectorAll(SEL)) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width < 1 || r.height < 1 || s.display === 'none' || s.visibility === 'hidden') continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) clipped.push({ tag: el.tagName, id: el.id || '', text: clean(el.innerText || el.getAttribute('aria-label') || el.getAttribute('type') || '').slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
  }
  // Main canvas = largest canvas element (HUD/plot canvases may come first in DOM).
  let c = null, _bestArea = 0;
  for (const cv of document.querySelectorAll('canvas')) {
    const _r = cv.getBoundingClientRect(); const _a = _r.width * _r.height;
    if (_a > _bestArea) { _bestArea = _a; c = cv; }
  }
  const cr = c ? c.getBoundingClientRect() : null;
  const canvas = cr ? { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height), widthFrac: +(cr.width / W).toFixed(3), heightFrac: +(cr.height / H).toFixed(3) } : null;
  function parseColor(str) {
    const m = String(str || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return { alpha: 1, lum: 255 };
    const p = m[1].split(',').map(x => parseFloat(x));
    const lum = 0.2126 * (p[0] || 0) + 0.7152 * (p[1] || 0) + 0.0722 * (p[2] || 0);
    return { alpha: p.length >= 4 ? p[3] : 1, lum };
  }
  const panels = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'canvas' || tag === 'html' || tag === 'body' || tag === 'script' || tag === 'style' || tag === 'svg') continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    const position = s.position;
    const isOverlay = position === 'fixed' || position === 'absolute';
    let matchesSel = false;
    try { matchesSel = el.matches('aside, .panel, [class*="panel"], [id*="panel"], [id*="hud"], [class*="hud"], [id*="controls"], [class*="controls"], [class*="sidebar"]'); } catch {}
    if (!isOverlay && !matchesSel) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.width > W * 0.47 || r.height < H * 0.28 || r.height > H * 1.03) continue;
    if (c && (el.contains(c) || (cr && Math.abs(r.left - cr.left) < 2 && Math.abs(r.width - cr.width) < 2))) continue;
    if (!(r.left <= W * 0.12 || r.right >= W * 0.88)) continue;
    if (seen.has(el)) continue; seen.add(el);
    const col = parseColor(s.backgroundColor);
    const backdrop = s.backdropFilter || s.webkitBackdropFilter || 'none';
    panels.push({
      tag, id: el.id || '', cls: clean(typeof el.className === 'string' ? el.className : '').slice(0, 40),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      left: +r.left.toFixed(1), right: +r.right.toFixed(1), widthFrac: +(r.width / W).toFixed(3),
      position, bg: s.backgroundColor, bgLum: +col.lum.toFixed(1), alpha: col.alpha, backdrop,
      overlay: isOverlay, darkGlass: isOverlay && col.lum < 60 && col.alpha >= 0.30 && col.alpha <= 0.99 && backdrop !== 'none' && backdrop !== '',
      text: clean(el.innerText || '').slice(0, 60),
    });
  }
  let leftR = 0, rightL = W;
  for (const p of panels) {
    if (p.left <= W * 0.12 && p.right <= W * 0.47) leftR = Math.max(leftR, p.right);
    if (p.right >= W * 0.88 && p.left >= W * 0.53) rightL = Math.min(rightL, p.left);
  }
  const panelWidthFrac = +((leftR + (W - rightL)) / W).toFixed(3);
  return { width: W, height: H, clippedCount: clipped.length, clipped: clipped.slice(0, 25), canvas, panels: panels.slice(0, 12), leftR, rightL, panelWidthFrac };
}

// Detects product-tier UI features in the DOM (no state mutation).
function detectFeaturesInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const rectFrac = (r) => ({ x0: +(r.left / W).toFixed(4), x1: +(r.right / W).toFixed(4), y0: +(r.top / H).toFixed(4), y1: +(r.bottom / H).toFixed(4) });
  let mainCanvas = null, _mainArea = 0;
  for (const cv of document.querySelectorAll('canvas')) {
    const _r = cv.getBoundingClientRect(); const _a = _r.width * _r.height;
    if (_a > _mainArea) { _mainArea = _a; mainCanvas = cv; }
  }
  const mcr = mainCanvas ? mainCanvas.getBoundingClientRect() : { x: 0, y: 0, width: W, height: H, left: 0, right: W, top: 0, bottom: H };
  const inPanel = (el) => { try { return !!el.closest('aside, #panel, .panel, [class*="panel"], [id*="hud"], [id*="controls"], [class*="hud"], [class*="controls"], [class*="sidebar"]'); } catch { return false; } };
  const overlaysCanvas = (el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return vis(el) && r.width > 12 && r.height > 12 && (cs.position === 'fixed' || cs.position === 'absolute') && r.left >= mcr.left - 5 && r.top >= mcr.top - 5 && r.right <= mcr.right + 5 && r.bottom <= mcr.bottom + 5 && !inPanel(el);
  };
  // analog gauge candidates: circular svg/canvas/needle elements in HUD area (not the side panels)
  const gaugeCands = [];
  for (const el of document.querySelectorAll('canvas, svg, [class*="gauge"], [id*="gauge"], [class*="dial"], [class*="tach"], [class*="needle"]')) {
    if (el === mainCanvas) continue;
    const tag = el.tagName.toLowerCase();
    const r = el.getBoundingClientRect();
    if (r.width < 36 || r.height < 36 || r.width > 360 || r.height > 360) continue;
    if (r.width / r.height > 1.45 || r.height / r.width > 1.45) continue;
    if (!vis(el)) continue;
    const cs = getComputedStyle(el);
    let analog = false;
    if (tag === 'canvas') analog = true;
    else if (tag === 'svg') {
      const hasArc = !!el.querySelector('circle, path, [stroke-dasharray], [stroke-dashoffset]');
      const circle = el.querySelector('circle'); const cr2 = circle ? circle.getBoundingClientRect() : null;
      analog = hasArc && r.width >= 36 && r.height >= 36;
    } else if (/gauge|dial|tach|needle/i.test((el.className || '') + ' ' + (el.id || ''))) {
      const child = el.querySelector('*');
      const styleTxt = Array.from(el.querySelectorAll('*')).some(ch => { const s2 = getComputedStyle(ch); return /rotate|conic-gradient/.test((s2.transform || '') + ' ' + (s2.backgroundImage || '')) || (s2.backgroundImage || '').includes('conic-gradient'); });
      analog = styleTxt || (cs.backgroundImage || '').includes('conic-gradient');
    }
    if (!analog) continue;
    const txt = clean(el.innerText || '');
    if (/rpm/i.test(txt) || /rpm|tach|dial|gauge|needle/i.test((el.id || '') + ' ' + (el.className || '') + ' ' + (el.getAttribute('aria-label') || '')) || tag === 'canvas' || tag === 'svg') {
      gaugeCands.push({ tag, id: el.id || '', cls: clean(String(el.className || '')).slice(0, 30), rect: rectFrac(r), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }
  // live plot candidates: wide non-main canvases or svgs
  const plotCands = [];
  for (const el of document.querySelectorAll('canvas, svg')) {
    if (el === mainCanvas) continue;
    const tag = el.tagName.toLowerCase();
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 36 || r.width > W * 0.6 || r.height > H * 0.5) continue;
    if (!vis(el) || inPanel(el)) continue;
    if (el.closest('button, label, select')) continue;
    if (tag === 'svg' && !el.querySelector('polyline, path, line, circle, polyline, rect, g')) continue;
    if (r.height > r.width * 1.25) continue; // square/circular = gauge, not plot
    plotCands.push({ tag, id: el.id || '', cls: clean(String(el.className || '')).slice(0, 30), rect: rectFrac(r), w: Math.round(r.width), h: Math.round(r.height) });
  }
  // callout labels over the 3D canvas (outside side panels)
  const partTokenRe = /\b(?:cyl(?:inder)?\s*[1-8]|crankshaft|camshaft|valve(?:\s*cover)?|piston|timing|intake|exhaust|header|oil\s*pan|sump|stand|flywheel|damper|pulley|engine\s*block|connecting\s*rod|plenum|throttle|spark|coil|cross[- ]?plane)\b|실린더|크랭크|캠축|밸브|피스톤|점화|배기|흡기|오일\s*팬|타이밍/i;
  const callouts = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length > 0 && clean(el.innerText || '').length > 30) continue;
    const txt = clean(el.innerText || el.textContent || '');
    if (txt.length < 2 || txt.length > 28) continue;
    if (!partTokenRe.test(txt)) continue;
    if (!overlaysCanvas(el)) continue;
    if (el.closest('button, input, select, a, label')) continue;
    if (callouts.some(c => c.text === txt)) continue;
    callouts.push({ text: txt, rect: rectFrac(el.getBoundingClientRect()) });
  }
  const bodyTxt = clean(document.body.innerText || '');
  return { gaugeCands: gaugeCands.slice(0, 8), plotCands: plotCands.slice(0, 8), callouts: callouts.slice(0, 20), bodyHasRpm: /rpm/i.test(bodyTxt) };
}

// Finds elements that became newly visible with meaningful text since before a click.
function newVisibleTextInPage(prevTexts) {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const prev = new Set(prevTexts || []);
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length > 0) continue;
    if (/^(script|style|button|input|select|option|label)$/i.test(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity || '1') < 0.05) continue;
    const t = clean(el.innerText || el.textContent || '');
    if (t.length < 14 || t.length > 500) continue;
    if (prev.has(t)) continue;
    out.push(t.slice(0, 160));
  }
  return out.slice(0, 6);
}
function visibleTextSnapshotInPage() {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const arr = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length > 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity || '1') < 0.05) continue;
    const t = clean(el.innerText || el.textContent || '');
    if (t.length >= 14 && t.length <= 500) arr.push(t.slice(0, 160));
  }
  return arr.slice(0, 300);
}

// ---------------- browser helpers ----------------
let page;
let motionRegion = null;
const RE = {
  start: /시작|가동|재생|계속|실행|스타트|\bstart\b|\bplay\b|\brun\b/i,
  stop: /정지|중지|멈춤|\bstop\b/i,
  pause: /\bpause\b|\bhold\b|일시\s*정지|일시정지|잠시\s*멈춤/i,
  resume: /\bresume\b|재개|계속|이어서/i,
  exploded: /분해|해체|폭발\s*뷰|exploded|explode|disassembl|teardown/i,
  assemble: /조립|복원|원위치|원래대로|assembl| reassemble/i,
  xray: /x\s*-?\s*ray|엑스레이|투시/i,
  cutaway: /cutaway|cut\s*-?away|절개/i,
  section: /section|단면|섹션|섀션|슬라이스/i,
  reset: /reset|초기화|리셋|기본\s*(?:보기|시점|위치)|홈/i,
  full: /full|전체\s*(?:엔진|보기|뷰|시점)|overview|overview|overall|전체/i,
  camView: /front|side|top|valves?|valvetrain|crank|hero|driver|timing|flywheel|piston|full|overview|전체\s*엔진|정면|측면|상단|크랭크|캠\s*축|밸브|실린더\s*(?:추적|뷰|보기)/i,
};

async function wait(ms) { await page.waitForTimeout(ms); }
async function awaitFrames(n = 2) { await page.evaluate((k) => new Promise((res) => { let i = 0; const step = () => { if (++i >= k) res(); else requestAnimationFrame(step); }; requestAnimationFrame(step); }), n).catch(() => {}); }
async function getControls() { return await page.evaluate(collectControlsInPage).catch(() => []); }
async function findCtrl(pred) { const ctrls = await getControls(); return ctrls.find(c => !c.disabled && pred(c)) || null; }
async function clickCtrl(ctrl) {
  if (!ctrl) return { clicked: false, reason: 'no control' };
  const loc = page.locator(`[data-sg-index="${ctrl.idx}"]`).first();
  try { await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {}); await loc.click({ timeout: 2500 }); await awaitFrames(2); return { clicked: true, label: (ctrl.name || '').slice(0, 100) }; }
  catch (e1) { try { await loc.evaluate(el => el.click()); await awaitFrames(2); return { clicked: true, label: (ctrl.name || '').slice(0, 100), fallback: 'dom-click' }; } catch (e2) { return { clicked: false, error: String(e1?.message || e1).slice(0, 180) }; } }
}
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
    await awaitFrames(1);
    return { ok: true, ...r };
  } catch (e) { return { ok: false, error: String(e?.message || e).slice(0, 200) }; }
}
async function shot(name) {
  const b = await page.screenshot({ type: 'png' });
  if (name) fs.writeFileSync(path.join(shotsDir, name), b);
  return b;
}
async function settleShot(name, maxMs = 9000) {
  await awaitFrames(2);
  let prev = await shot();
  let quiet = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    await wait(320);
    await awaitFrames(2);
    const cur = await shot();
    const d = diffPng(prev, cur, motionRegion);
    prev = cur;
    if (d.meanAbs < 0.06 && d.changedFrac < 0.002) { quiet++; if (quiet >= 2) break; } else quiet = 0;
  }
  if (name) fs.writeFileSync(path.join(shotsDir, name), prev);
  return prev;
}

async function main() {
  // ---------- build / typecheck / tests ----------
  const pkgPath = path.join(projectDir, 'package.json');
  const pkg = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')) : null;
  const hasNodeModules = fs.existsSync(path.join(projectDir, 'node_modules'));
  if (!skipBuild && pkg) {
    report.build = runCmd('npm run build', projectDir, 240000);
    const localTsc = path.join(projectDir, 'node_modules', 'typescript', 'bin', 'tsc');
    if (fs.existsSync(path.join(projectDir, 'tsconfig.json'))) report.typecheck = runCmd(fs.existsSync(localTsc) ? `node "${localTsc}" --noEmit` : 'npx --no-install tsc --noEmit', projectDir, 180000);
    else report.typecheck = { skipped: true, exit: 0 };
    const testScript = (pkg.scripts && pkg.scripts.test) || '';
    if (testScript && !/no test specified/i.test(testScript) && hasNodeModules) {
      const cmd = /vitest/i.test(testScript) && !/\brun\b/i.test(testScript) ? 'npm test -- --run' : 'npm test';
      report.tests = runCmd(cmd, projectDir, 180000, { CI: '1' });
    } else report.tests = { skipped: true, reason: hasNodeModules ? 'no test script' : 'no node_modules' };
  } else {
    report.build = { skipped: true, exit: 0 }; report.typecheck = { skipped: true, exit: 0 };
    report.tests = { skipped: true, reason: 'external/--skip-build' };
  }
  addCheck('build_ok', 'functional', 'critical', report.build.exit === 0, report.build.exit === 0 ? (report.build.skipped ? 'build skipped (external/--skip-build)' : 'build passed') : `build failed (exit ${report.build.exit})`, report.build.exit, 0);
  addCheck('typecheck_ok', 'functional', 'critical', report.typecheck.exit === 0, report.typecheck.exit === 0 ? 'typecheck passed' : `typecheck failed (exit ${report.typecheck.exit})`, report.typecheck.exit, 0);
  if (report.tests && !report.tests.skipped) {
    const outTxt = (report.tests.stdout || '') + '\n' + (report.tests.stderr || '');
    const mPass = outTxt.match(/Tests\s+(\d+)\s+passed/i);
    const testsPassed = mPass ? Number(mPass[1]) : null;
    report.tests.passed = testsPassed;
    addCheck('project_tests_pass', 'functional', 'major', report.tests.exit === 0, report.tests.exit === 0 ? `model-authored tests passed${testsPassed != null ? ` (${testsPassed} tests)` : ''} (not independent verification)` : 'model-authored tests failed', report.tests.exit, 0);
    addCheck('project_tests_count', 'functional', 'minor', testsPassed == null ? false : testsPassed >= 20, testsPassed == null ? 'could not parse passing test count from test output' : `${testsPassed} passing tests (reference-tier bar >=20; aydintb ref has 37)`, testsPassed, '>=20');
  } else {
    addCheck('project_tests_pass', 'functional', 'major', false, `tests skipped: ${report.tests?.reason || 'no tests'}`, report.tests, 'test script exists');
    addCheck('project_tests_count', 'functional', 'minor', false, 'no model-authored test run available', null, '>=20');
  }

  // ---------- serve ----------
  let serverProc = null;
  if (!baseUrl) {
    if (report.build && report.build.exit === 0) {
      const previewCmd = (pkg && pkg.scripts && pkg.scripts.preview) ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort` : `npx --no-install vite preview --host 127.0.0.1 --port ${port} --strictPort`;
      serverProc = spawn(previewCmd, { cwd: projectDir, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let up = false;
      for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.ok) { up = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
      report.serve = { up, url: `http://127.0.0.1:${port}/` };
    } else report.serve = { up: false, reason: 'build failed' };
  } else report.serve = { up: true, url: baseUrl, external: true };
  addCheck('serve_ok', 'functional', 'critical', !!(report.serve && report.serve.up), report.serve?.up ? `served at ${report.serve.url}` : 'preview server not reachable', report.serve?.url || null, true);
  if (!report.serve?.up) { finish(); return; }

  // ---------- source scan ----------
  const scan = scanSource(projectDir);
  report.source = scan;
  const ev = scan.evidence;
  addCheck('assembly_test_stand', 'assembly', 'major', ev.stand >= 2 && ev.floorOrGrid >= 1, `code evidence for test stand / dyno / chassis: stand=${ev.stand}, floor/grid=${ev.floorOrGrid} (non-comment source tokens)`, { stand: ev.stand, floorOrGrid: ev.floorOrGrid }, 'stand>=2 & floor/grid>=1');
  addCheck('assembly_timing_drive', 'assembly', 'major', ev.timingDrive >= 2, `code evidence for timing chain / sprockets / belt: ${ev.timingDrive} tokens`, { timingDrive: ev.timingDrive }, '>=2');
  addCheck('assembly_intake_throttle', 'assembly', 'major', ev.throttle >= 1 && ev.intake >= 2, `intake/plenum tokens=${ev.intake}, throttle-body tokens=${ev.throttle}`, { intake: ev.intake, throttle: ev.throttle }, 'throttle>=1 & intake>=2');
  addCheck('assembly_exhaust_headers', 'assembly', 'major', ev.exhaust >= 2, `exhaust/header tokens=${ev.exhaust}`, { exhaust: ev.exhaust }, '>=2');
  addCheck('assembly_fasteners', 'assembly', 'minor', ev.fasteners >= 8, `bolt/fastener/stud/nut tokens=${ev.fasteners}`, { fasteners: ev.fasteners }, '>=8');
  addCheck('lighting_rig_quality', 'assembly', 'major', ev.pointOrHemiLights >= 1 && ev.pmrem >= 1 && ev.castShadow >= 6,
    `point/spot/hemi/rect lights=${ev.pointOrHemiLights}, directional=${ev.dirLights}, castShadow=${ev.castShadow}, PMREM/env=${ev.pmrem} (needs local/hemi light + IBL env + >=6 shadow casters)`, { pointOrHemiLights: ev.pointOrHemiLights, dirLights: ev.dirLights, castShadow: ev.castShadow, pmrem: ev.pmrem }, 'localLight>=1 & pmrem>=1 & castShadow>=6');
  addCheck('source_pbr_materials', 'assembly', 'minor', ev.pbr >= 5, `MeshStandard/Physical PBR material constructors=${ev.pbr}`, { pbr: ev.pbr }, '>=5');
  addCheck('source_raycast_inspection', 'assembly', 'minor', ev.raycaster >= 1, `THREE.Raycaster usage tokens=${ev.raycaster}`, { raycaster: ev.raycaster }, '>=1');
  addCheck('source_post_effects', 'assembly', 'minor', ev.postFx >= 1, `bloom/composer/emissiveIntensity tokens=${ev.postFx}`, { postFx: ev.postFx }, '>=1');

  // ---------- browser ----------
  const browser = await chromium.launch({
    executablePath: findBrowser(), headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio'],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page = await context.newPage();
    const pageErrors = [], consoleErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/404|favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 300)); });
    await page.addInitScript(() => {
      const S = window.__sg = { calls: 0, prims: 0, raf: 0 };
      window.__sgReset = () => { S.calls = 0; S.prims = 0; S.raf = 0; };
      const prims = (mode, count) => { switch (mode) { case 4: return count / 3; case 5: case 6: return Math.max(0, count - 2); case 1: return count / 2; case 3: case 2: return Math.max(0, count - 1); default: return count; } };
      const wrap = (proto, name) => { if (!proto || !proto[name]) return; const orig = proto[name]; proto[name] = function (...a) { try { S.calls++; if (name === 'drawArrays' || name === 'drawArraysInstanced') { const inst = name === 'drawArraysInstanced' ? (a[3] || 1) : 1; S.prims += prims(a[0], a[2]) * inst; } else if (name === 'drawElements' || name === 'drawElementsInstanced') { const inst = name === 'drawElementsInstanced' ? (a[4] || 1) : 1; S.prims += prims(a[0], a[1]) * inst; } } catch {} return orig.apply(this, a); }; };
      for (const P of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (P) for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) wrap(P.prototype, n);
      const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { S.raf++; return cb(t); });
    });

    await page.goto(report.serve.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('canvas', { timeout: 20000 }).catch(() => {});
    await wait(3500);

    // layout 720 + initial shot
    const layout720 = await page.evaluate(layoutV3InPage);
    report.layout['1280x720'] = layout720;
    const canvasRect = layout720.canvas || { x: 0, y: 0, w: 1280, h: 720, widthFrac: 1, heightFrac: 1 };
    motionRegion = {
      x0: Math.max(0.02, (canvasRect.x + canvasRect.w * 0.22) / 1280), x1: Math.min(0.98, (canvasRect.x + canvasRect.w * 0.78) / 1280),
      y0: Math.max(0.02, (canvasRect.y + canvasRect.h * 0.05) / 720), y1: Math.min(0.98, (canvasRect.y + canvasRect.h * 0.95) / 720),
    };
    report.layout.motionRegion = motionRegion;
    const s0 = await shot('01-initial.png');
    const ourCentral = metricPng(s0, CENTRAL_CROP);
    const ourFull = metricPng(s0, FULL_CROP);
    report.visual = { ours: { central: ourCentral, full: ourFull }, reference: REF, ratios: {
      centralEdge: +(ourCentral.edgeDensity / REF.central.edgeDensity).toFixed(3), centralCoverage: +(ourCentral.coverage / REF.central.coverage).toFixed(3),
      centralStd: +(ourCentral.stdLum / REF.central.stdLum).toFixed(3), centralDark: +(ourCentral.darkFrac / REF.central.darkFrac).toFixed(3),
      centralSat: +(ourCentral.saturatedFrac / REF.central.saturatedFrac).toFixed(3), fullDark: +(ourFull.darkFrac / REF.full.darkFrac).toFixed(3),
    } };

    // default-load motion
    await wait(611);
    const s1 = await shot('02-default-0.6s.png');
    await wait(733);
    const s2 = await shot('03-default-1.3s.png');
    const autoDiff = maxDiffAmong([s0, s1, s2]);
    report.behavior.defaultLoad = { autoDiff };
    const autoOk = autoDiff.meanAbs >= 0.3 && autoDiff.changedFrac >= 0.008;
    addCheck('behavior_default_autoplay', 'behavior', 'critical', autoOk,
      autoOk ? `page visibly animates on load: diff ${autoDiff.meanAbs} (${(autoDiff.changedFrac * 100).toFixed(2)}% px in engine crop)` :
        `page does not visibly animate on load: diff ${autoDiff.meanAbs} (${(autoDiff.changedFrac * 100).toFixed(2)}% px) — engine starts frozen/stopped`,
      autoDiff, 'meanAbs>=0.3 & changedFrac>=0.008');

    // WebGL stats
    await page.evaluate(() => window.__sgReset && window.__sgReset());
    const webgl = await page.evaluate(async () => { const t0 = performance.now(); await new Promise(r => setTimeout(r, 1500)); const dt = (performance.now() - t0) / 1000; const S = window.__sg || {}; const frames = Math.max(1, S.raf || 0); return { dt: +dt.toFixed(2), rafFrames: S.raf || 0, fpsRaf: +((S.raf || 0) / dt).toFixed(1), drawCalls: S.calls || 0, primitives: S.prims || 0, drawCallsPerFrame: +((S.calls || 0) / frames).toFixed(0), primitivesPerFrame: +((S.prims || 0) / frames).toFixed(0) }; }).catch(e => ({ error: String(e) }));
    report.webgl = webgl;

    // layout 1080 + shot
    await page.setViewportSize({ width: 1920, height: 1080 });
    await wait(900);
    const layout1080 = await page.evaluate(layoutV3InPage);
    report.layout['1920x1080'] = layout1080;
    await page.screenshot({ path: path.join(shotsDir, '04-layout-1920x1080.png'), type: 'png' }).catch(() => {});
    await page.setViewportSize({ width: 1280, height: 720 });
    await wait(700);

    // ---------- presentation / layout checks ----------
    const fullBleed = canvasRect.widthFrac >= 0.92 && canvasRect.heightFrac >= 0.92 && (layout1080.canvas ? layout1080.canvas.widthFrac >= 0.92 && layout1080.canvas.heightFrac >= 0.92 : false);
    addCheck('canvas_full_bleed', 'visual', 'critical', fullBleed,
      `main WebGL canvas covers ${(canvasRect.widthFrac * 100).toFixed(0)}% x ${(canvasRect.heightFrac * 100).toFixed(0)}% at 720p, ${layout1080.canvas ? (layout1080.canvas.widthFrac * 100).toFixed(0) + '% x ' + (layout1080.canvas.heightFrac * 100).toFixed(0) + '%' : '?'} at 1080p (reference-tier target: full-viewport 3D scene with overlay panels)`,
      { canvas720: canvasRect, canvas1080: layout1080.canvas }, '>=92% x >=92% at both sizes');

    const darkStudioOk = ourFull.darkFrac >= 0.25 && ourFull.darkFrac <= 0.62 && ourFull.meanLum <= 85 && ourFull.midFrac >= REF.full.midFrac * 0.65 && ourFull.bright200Frac >= REF.full.bright200Frac * 0.50;
    addCheck('visual_studio_background', 'visual', 'major', darkStudioOk,
      `studio dark balance: darkFrac ${ourFull.darkFrac} (ref ${REF.full.darkFrac}, target 0.25..0.62), meanLum ${ourFull.meanLum} (<=85), midtone share ${ourFull.midFrac} (ref ${REF.full.midFrac}, bar 65%), bright highlights ${ourFull.bright200Frac} (ref ${REF.full.bright200Frac})`,
      { darkFrac: ourFull.darkFrac, meanLum: ourFull.meanLum, midFrac: ourFull.midFrac, bright200Frac: ourFull.bright200Frac }, `dark 0.25..0.62, meanLum<=85, mid>=${(REF.full.midFrac * 0.65).toFixed(3)}, bright200>=${(REF.full.bright200Frac * 0.50).toFixed(4)}`);

    addCheck('visual_detail_density', 'visual', 'critical', ourCentral.edgeDensity >= REF.central.edgeDensity * 0.85,
      `central-crop edge density ${ourCentral.edgeDensity} vs ref ${REF.central.edgeDensity} (${(ourCentral.edgeDensity / REF.central.edgeDensity * 100).toFixed(0)}%; bar 85%) — sparse geometry/detail`,
      { edgeDensity: ourCentral.edgeDensity, stdLum: ourCentral.stdLum }, `>=${(REF.central.edgeDensity * 0.85).toFixed(4)}`);

    const framingOk = ourCentral.coverage >= REF.central.coverage * 0.80 && Math.abs(ourCentral.centerOffsetX) <= 0.08 && Math.abs(ourCentral.centerOffsetY) <= 0.18;
    addCheck('visual_engine_framing', 'visual', 'major', framingOk,
      `central engine coverage ${(ourCentral.coverage * 100).toFixed(1)}% vs ref ${(REF.central.coverage * 100).toFixed(1)}% (bar 80%); centerOffset ${ourCentral.centerOffsetX}/${ourCentral.centerOffsetY}`,
      { coverage: ourCentral.coverage, centerOffsetX: ourCentral.centerOffsetX, centerOffsetY: ourCentral.centerOffsetY }, `coverage>=${(REF.central.coverage * 0.80).toFixed(3)}, |cx|<=0.08, |cy|<=0.18`);

    const extentOk = ourCentral.brightBboxWidthFrac >= REF.central.brightBboxWidthFrac * 0.85 && ourCentral.brightBboxHeightFrac >= REF.central.brightBboxHeightFrac * 0.88 && ourCentral.brightBboxAspect >= 0.72 && ourCentral.brightBboxAspect <= 1.45;
    addCheck('visual_engine_extent', 'visual', 'major', extentOk,
      `bright engine bbox ${(ourCentral.brightBboxWidthFrac * 100).toFixed(1)}% x ${(ourCentral.brightBboxHeightFrac * 100).toFixed(1)}% aspect ${ourCentral.brightBboxAspect} vs ref ${(REF.central.brightBboxWidthFrac * 100).toFixed(1)}% x ${(REF.central.brightBboxHeightFrac * 100).toFixed(1)}% aspect ${REF.central.brightBboxAspect}`,
      { brightBboxWidthFrac: ourCentral.brightBboxWidthFrac, brightBboxHeightFrac: ourCentral.brightBboxHeightFrac, brightBboxAspect: ourCentral.brightBboxAspect }, `W>=${(REF.central.brightBboxWidthFrac * 0.85).toFixed(3)}, H>=${(REF.central.brightBboxHeightFrac * 0.88).toFixed(3)}, aspect 0.72..1.45`);

    addCheck('visual_contrast_dynamic_range', 'visual', 'major', ourCentral.stdLum >= REF.central.stdLum * 0.80 && ourCentral.clipFrac <= 0.03,
      `luminance std ${ourCentral.stdLum} vs ref ${REF.central.stdLum} (bar 80%); clipFrac ${ourCentral.clipFrac} (<=0.03)`,
      { stdLum: ourCentral.stdLum, clipFrac: ourCentral.clipFrac }, `std>=${(REF.central.stdLum * 0.80).toFixed(2)}, clip<=0.03`);

    addCheck('visual_metal_brightness', 'visual', 'major', ourCentral.meanLum >= REF.central.meanLum * 0.85 && ourCentral.silverFrac >= REF.central.silverFrac * 0.70 && ourCentral.brightFrac >= REF.central.brightFrac * 0.80,
      `meanLum ${ourCentral.meanLum} vs ref ${REF.central.meanLum} (bar 85%); silverFrac ${ourCentral.silverFrac} vs ref ${REF.central.silverFrac} (bar 70%); brightFrac ${ourCentral.brightFrac} vs ref ${REF.central.brightFrac} (bar 80%)`,
      { meanLum: ourCentral.meanLum, silverFrac: ourCentral.silverFrac, brightFrac: ourCentral.brightFrac }, `mean>=${(REF.central.meanLum * 0.85).toFixed(1)}, silver>=${(REF.central.silverFrac * 0.70).toFixed(3)}, bright>=${(REF.central.brightFrac * 0.80).toFixed(3)}`);

    const satOk = ourCentral.saturatedFrac >= REF.central.saturatedFrac * 0.70 && ourCentral.saturatedFrac <= REF.central.saturatedFrac * 1.60;
    addCheck('visual_color_richness', 'visual', 'major', satOk,
      `saturated accent/color fraction ${ourCentral.saturatedFrac} vs ref ${REF.central.saturatedFrac} (${(ourCentral.saturatedFrac / REF.central.saturatedFrac * 100).toFixed(0)}%; target 70%..160% of ref) — monochrome scenes fail low, oversaturated toy-like color schemes fail high`,
      { saturatedFrac: ourCentral.saturatedFrac }, `${(REF.central.saturatedFrac * 0.70).toFixed(4)}..${(REF.central.saturatedFrac * 1.60).toFixed(4)}`);

    addCheck('visual_dark_balance', 'visual', 'major', ourCentral.darkFrac >= 0.12 && ourCentral.darkFrac <= 0.42,
      `central-crop dark pixel fraction ${ourCentral.darkFrac} (ref ${REF.central.darkFrac}; target 0.12..0.42) — flat bright backdrop or crushed black scene fails`,
      { darkFrac: ourCentral.darkFrac }, '0.12..0.42');

    // ---- v3.1 hardening: closer tonal / contrast / micro-detail match to reference ----
    const exposureOk = ourCentral.meanLum >= REF.central.meanLum * 0.80 && ourCentral.meanLum <= REF.central.meanLum * 1.25 &&
      ourCentral.brightFrac >= REF.central.brightFrac * 0.65 && ourCentral.brightFrac <= REF.central.brightFrac * 1.40 &&
      ourCentral.clipFrac <= 0.003;
    addCheck('visual_exposure_balance', 'visual', 'major', exposureOk,
      `exposure balance: central meanLum ${ourCentral.meanLum} (ref ${REF.central.meanLum}; target 80%..125% = ${(REF.central.meanLum * 0.80).toFixed(1)}..${(REF.central.meanLum * 1.25).toFixed(1)}), brightFrac ${ourCentral.brightFrac} (ref ${REF.central.brightFrac}; target 65%..140% = ${(REF.central.brightFrac * 0.65).toFixed(3)}..${(REF.central.brightFrac * 1.40).toFixed(3)}), clipFrac ${ourCentral.clipFrac} (<=0.003)`,
      { meanLum: ourCentral.meanLum, brightFrac: ourCentral.brightFrac, clipFrac: ourCentral.clipFrac }, `meanLum ${(REF.central.meanLum * 0.80).toFixed(1)}..${(REF.central.meanLum * 1.25).toFixed(1)}, brightFrac ${(REF.central.brightFrac * 0.65).toFixed(3)}..${(REF.central.brightFrac * 1.40).toFixed(3)}, clip<=0.003`);

    const tonalOk = ourCentral.darkFrac >= REF.central.darkFrac * 0.78 && ourCentral.darkFrac <= REF.central.darkFrac * 1.80 &&
      ourCentral.midFrac >= REF.central.midFrac * 0.78 && ourCentral.midFrac <= REF.central.midFrac * 1.45;
    addCheck('visual_tonal_balance', 'visual', 'major', tonalOk,
      `tonal distribution: darkFrac ${ourCentral.darkFrac} (ref ${REF.central.darkFrac}; target 78%..180% = ${(REF.central.darkFrac * 0.78).toFixed(3)}..${(REF.central.darkFrac * 1.80).toFixed(3)}), midFrac ${ourCentral.midFrac} (ref ${REF.central.midFrac}; target 78%..145% = ${(REF.central.midFrac * 0.78).toFixed(3)}..${(REF.central.midFrac * 1.45).toFixed(3)}) — washed-out bright scenes lack deep shadows and smooth midtones`,
      { darkFrac: ourCentral.darkFrac, midFrac: ourCentral.midFrac }, `dark ${(REF.central.darkFrac * 0.78).toFixed(3)}..${(REF.central.darkFrac * 1.80).toFixed(3)}, mid ${(REF.central.midFrac * 0.78).toFixed(3)}..${(REF.central.midFrac * 1.45).toFixed(3)}`);

    const microOk = ourCentral.localContrast >= REF.central.localContrast * 0.82 &&
      ourCentral.localContrastP90 >= REF.central.localContrastP90 * 0.76 &&
      ourCentral.strongEdgeDensity >= REF.central.strongEdgeDensity * 0.78 &&
      ourCentral.gradMean >= REF.central.gradMean * 0.82 &&
      ourCentral.lapMean >= REF.central.lapMean * 0.80;
    addCheck('visual_microcontrast_detail', 'visual', 'major', microOk,
      `micro-contrast/detail: localContrast ${ourCentral.localContrast} vs ref ${REF.central.localContrast} (bar 82%), localContrastP90 ${ourCentral.localContrastP90} vs ref ${REF.central.localContrastP90} (bar 76%), strongEdge60 ${ourCentral.strongEdgeDensity} vs ref ${REF.central.strongEdgeDensity} (bar 78%), gradMean ${ourCentral.gradMean} vs ref ${REF.central.gradMean} (bar 82%), lapMean ${ourCentral.lapMean} vs ref ${REF.central.lapMean} (bar 80%) — low local contrast means soft/washed-out or sparse mechanical detail`,
      { localContrast: ourCentral.localContrast, localContrastP90: ourCentral.localContrastP90, strongEdgeDensity: ourCentral.strongEdgeDensity, gradMean: ourCentral.gradMean, lapMean: ourCentral.lapMean },
      `LC>=${(REF.central.localContrast * 0.82).toFixed(1)}, LCp90>=${(REF.central.localContrastP90 * 0.76).toFixed(1)}, edge60>=${(REF.central.strongEdgeDensity * 0.78).toFixed(4)}, grad>=${(REF.central.gradMean * 0.82).toFixed(1)}, lap>=${(REF.central.lapMean * 0.80).toFixed(1)}`);

    addCheck('webgl_geometry_workload', 'visual', 'major', (webgl.primitivesPerFrame || 0) >= 150000,
      `~${webgl.primitivesPerFrame} primitives/frame across ~${webgl.drawCallsPerFrame} draw calls (ref ${REF.webgl.primitivesPerFrame}/${REF.webgl.drawCallsPerFrame}; bar 150k primitives/frame; SwiftShader ${webgl.fpsRaf} rAF fps)`,
      webgl, 'primitives/frame>=150000');
    addCheck('webgl_draw_call_budget', 'visual', 'minor', (webgl.drawCallsPerFrame || 0) >= 150 && (webgl.drawCallsPerFrame || 0) <= 1000,
      `~${webgl.drawCallsPerFrame} draw calls/frame (target 150..1000; ref ${REF.webgl.drawCallsPerFrame})`, { drawCallsPerFrame: webgl.drawCallsPerFrame }, '150..1000');

    // ---------- panel/control layout ----------
    const overlayGood = [...(layout720.panels || []), ...(layout1080.panels || [])].some(p => p.overlay && p.darkGlass);
    const widthBudget = layout720.panelWidthFrac <= 0.30 && layout1080.panelWidthFrac <= 0.26;
    addCheck('ui_dark_glass_overlay_panels', 'ui', 'major', overlayGood && widthBudget,
      `overlay dark-glass panel=${overlayGood}; side-panel width ${(layout720.panelWidthFrac * 100).toFixed(1)}% at 720p (<=30%) / ${(layout1080.panelWidthFrac * 100).toFixed(1)}% at 1080p (<=26%) (ref ${(REF.panels.overlayWidthFrac * 100).toFixed(1)}% single overlay @720p)`,
      { panels720: layout720.panels, panels1080: layout1080.panels, panelWidthFrac720: layout720.panelWidthFrac, panelWidthFrac1080: layout1080.panelWidthFrac }, 'overlay dark glass panel & width<=30%/26%');
    const clipOk = (layout720.clippedCount || 0) === 0 && (layout1080.clippedCount || 0) === 0;
    addCheck('ui_controls_unclipped', 'ui', 'major', clipOk,
      `clipped/offscreen interactive controls: ${layout720.clippedCount} at 720p, ${layout1080.clippedCount} at 1080p${clipOk ? '' : ' (e.g. ' + [...(layout720.clipped || []), ...(layout1080.clipped || [])].slice(0, 4).map(c => c.text || c.id).join(', ') + ')'}`,
      { clipped720: layout720.clipped.slice(0, 8), clipped1080: layout1080.clipped.slice(0, 8) }, '0 clipped at both sizes');

    // ---------- DOM feature detection ----------
    const feats = await page.evaluate(detectFeaturesInPage);
    report.features = feats;
    let ctrls = await getControls();
    const compRe = /(block|head|piston|connecting\s*rod|\brods?\b|crank|cam(?:shaft)?|valve|combustion|intake|exhaust|timing|chain|flywheel|pulley|damper|stand|oil|sump|plenum|valve\s*cover|accessor|valvetrain|블록|헤드|피스톤|로드|크랭크|캠|밸브|연소|흡기|배기|오일|타이밍|스탠드|점화)/i;
    const compExcludeRe = /(sound|audio|사운드|소리|auto|자동|shadow|그림자|bloom|exposure|노출|rotate|회전\s*속도|slow|velocity|잔상|녹화|record|녹음|스크린샷|screenshot|inspect|검사|technical\s*inspection|분해|exploded|x-?ray|투시|cutaway|단면|section|reset|초기화|pause|hold)/i;
    const toggleCtrls = ctrls.filter(c => c.visible && (c.kind === 'checkbox' || c.kind === 'role-check' || c.kind === 'pressed') && !c.disabled && compRe.test((c.label || c.name || c.row || '')) && !compExcludeRe.test((c.label || c.name || c.row || '')));
    addCheck('ui_component_checklist_12plus', 'ui', 'major', toggleCtrls.length >= 12,
      `${toggleCtrls.length} component visibility toggles found (target-tier screenshot has ~13+; bar >=12)${toggleCtrls.length ? ': ' + toggleCtrls.slice(0, 6).map(c => (c.own || c.name || '').slice(0, 18)).join(', ') : ''}`,
      { count: toggleCtrls.length, samples: toggleCtrls.slice(0, 14).map(c => (c.own || c.name || c.row || '').slice(0, 40)) }, '>=12');
    const displayRangeRe = /(exposure|bloom|glow|environment|background|shadow|ambient|contrast|brightness|saturation|velocity|노출|블룸|배경|환경|그림자|밝기|대비|채도|잔상)/i;
    const displayExcludeRe = /(rpm|회전\s*수|crank|크랭크|slow|슬로|time\s*scale|speed|속도|opacity|불투명|투명도|volume|볼륨|음량)/i;
    const displayCtrls = ctrls.filter(c => c.visible && c.kind === 'range' && !c.disabled && displayRangeRe.test(c.label || c.name || '') && !displayExcludeRe.test(c.label || c.name || ''));
    const audioCtrls = ctrls.filter(c => c.visible && /sound|audio|사운드|소리|음향|mute|음소거|오디오/i.test((c.label || '') + ' ' + (c.own || '') + ' ' + (c.id || '')));
    addCheck('ui_audio_control', 'ui', 'minor', audioCtrls.length >= 1, audioCtrls.length ? `audio/sound control found (${(audioCtrls[0].own || audioCtrls[0].name || '').slice(0, 30)})` : 'no sound/audio control found (target-tier screenshot has ENABLE SOUND)', { count: audioCtrls.length }, '>=1');

    // ---------- behavior: ensure running ----------
    async function motionNow(ms = 700) { const a = await shot(); await wait(ms); const b = await shot(); await wait(ms); const c = await shot(); return maxDiffAmong([a, b, c]); }
    const findStartBtn = async () => await findCtrl(c => c.kind === 'button' && !c.disabled && RE.start.test((c.own || c.name || '')) && !RE.stop.test(c.own || '') && !compRe.test(c.own || ''));
    const findStopBtn = async () => {
      const ctrls2 = await getControls();
      const pure = c => !c.disabled && c.kind === 'button' && RE.stop.test(c.own || '') && !RE.pause.test(c.own || '');
      return ctrls2.find(c => pure(c) && /^(?:■\s*)?(?:정지|중지|stop)$/i.test((c.own || '').trim())) || ctrls2.find(pure) || null;
    };
    async function ensureRunning() {
      let m = await motionNow(600);
      if (m.meanAbs >= 0.3 && m.changedFrac >= 0.008) return { already: true, m };
      const start = await findStartBtn();
      if (start) { await clickCtrl(start); await wait(1400); }
      m = await motionNow(600);
      return { already: false, clicked: !!start, m, startLabel: start ? start.own : null };
    }
    async function ensureStopped() {
      // click stop if present; also handle a pause-enabled state by clicking stop
      const stop = await findStopBtn();
      if (stop) { await clickCtrl(stop); await wait(900); }
      let m = await motionNow(500);
      if (m.meanAbs >= 0.3) { await wait(900); m = await motionNow(500); }
      return { clicked: !!stop, m, stopLabel: stop ? stop.own : null };
    }
    const runInfo = await ensureRunning();
    report.behavior.ensureRunning = runInfo;

    // live frames for gauge/plot liveness (while running); frame-synced so
    // headless SwiftShader screenshot timing cannot capture identical frames.
    await awaitFrames(2);
    const frameA = await shot('05-run-frameA.png');
    await wait(380); await awaitFrames(2);
    const frameB = await shot('06-run-frameB.png');
    await wait(380); await awaitFrames(2);
    const frameC = await shot('06b-run-frameC.png');
    const liveDiff = (rect) => { const imgs = frameC ? [frameA, frameB, frameC] : [frameA, frameB]; let best = { meanAbs: 0, changedFrac: 0 }; for (let i = 0; i < imgs.length; i++) for (let j = i + 1; j < imgs.length; j++) { const d = diffPng(imgs[i], imgs[j], rect); if (d.meanAbs > best.meanAbs) best = d; } return best; };
    const liveGauges = (feats.gaugeCands || []).filter(g => { const d = liveDiff(g.rect); return d.meanAbs >= 0.08; });
    addCheck('ui_analog_gauge', 'ui', 'major', liveGauges.length >= 1,
      liveGauges.length ? `live analog tach/dial gauge detected (${liveGauges[0].tag} ${liveGauges[0].w}x${liveGauges[0].h})` : `no live analog tach/dial gauge found (${feats.gaugeCands?.length || 0} candidate(s)) — target-tier screenshot has an analog RPM dial`,
      { candidates: feats.gaugeCands, live: liveGauges.length }, '>=1 live analog gauge');
    const livePlots = (feats.plotCands || []).filter(g => { const d = liveDiff(g.rect); return d.meanAbs >= 0.06; });
    addCheck('ui_live_plots_2plus', 'ui', 'major', livePlots.length >= 2,
      livePlots.length >= 2 ? `${livePlots.length} live plot/graph elements updating while running` : `${livePlots.length} live plot element(s) (${feats.plotCands?.length || 0} candidate(s)) — target-tier screenshot has live crank/valve/piston plots; bar >=2`,
      { candidates: feats.plotCands, live: livePlots.length }, '>=2 live plots');
    addCheck('ui_callout_labels_3plus', 'ui', 'major', (feats.callouts || []).length >= 3,
      (feats.callouts || []).length >= 3 ? `${feats.callouts.length} in-canvas part callout labels found (${feats.callouts.slice(0, 4).map(c => c.text).join(', ')})` : `${(feats.callouts || []).length} in-canvas callout labels found — target-tier screenshot labels parts in 3D (CYL 1..8, TIMING CHAIN, OIL PAN, ...)`,
      { callouts: (feats.callouts || []).slice(0, 8) }, '>=3 labels over canvas');

    // ---------- behavior: pause/hold + resume ----------
    try {
      let pauseCtrl = await findCtrl(c => c.kind === 'button' && !c.disabled && RE.pause.test((c.own || c.name || '')));
      let detail = '', measured = {};
      if (!pauseCtrl) {
        // stop might currently be shown; if a PAUSE button exists but disabled, re-query ignoring disabled
        const all = await getControls();
        const dis = all.find(c => c.kind === 'button' && RE.pause.test((c.own || c.name || '')) && !compRe.test(c.own || ''));
        detail = dis ? `pause/hold control exists (${dis.own || dis.name}) but is disabled while running` : 'no pause/hold control found (only start/stop toggle) — target-tier build has STOP + HOLD/PAUSE';
        addCheck('behavior_pause_resume', 'behavior', 'major', false, detail, { hasPauseControl: false }, 'pause freezes & resume resumes');
      } else {
        const pLabel = pauseCtrl.own || pauseCtrl.name;
        await clickCtrl(pauseCtrl);
        await wait(300);
        await awaitFrames(2);
        const pa = await shot('07-paused-a.png');
        await wait(550);
        await awaitFrames(2);
        const pb = await shot('07-paused-b.png');
        const frozen = diffPng(pa, pb, motionRegion);
        let resumeCtrl = await findCtrl(c => c.kind === 'button' && !c.disabled && RE.resume.test((c.own || c.name || '')));
        if (!resumeCtrl) resumeCtrl = await findCtrl(c => c.kind === 'button' && !c.disabled && c.idx === pauseCtrl.idx);
        if (!resumeCtrl) resumeCtrl = await findCtrl(c => c.kind === 'button' && !c.disabled && RE.start.test((c.own || c.name || '')) && !RE.stop.test(c.own || ''));
        if (resumeCtrl) { await clickCtrl(resumeCtrl); await wait(250); }
        const resumeShots = [];
        for (let k = 0; k < 4; k++) {
          await awaitFrames(2);
          if (k > 0) await wait(260);
          const shotName = k === 0 ? '07-resumed-a.png' : k === 1 ? '07-resumed-b.png' : k === 2 ? '07-resumed-c.png' : null;
          resumeShots.push(await shot(shotName));
        }
        const resumed = maxDiffAmong(resumeShots);
        const frozenOk = frozen.meanAbs <= 0.15 && frozen.changedFrac <= 0.003;
        const resumeOk = resumed.meanAbs >= 0.3 && resumed.changedFrac >= 0.008;
        measured = { pauseLabel: pLabel, frozen, resumed, frozenOk, resumeOk };
        addCheck('behavior_pause_resume', 'behavior', 'major', frozenOk && resumeOk,
          `pause (${pLabel.slice(0, 24)}): ${frozenOk ? 'freezes' : 'does NOT freeze'} engine (diff ${frozen.meanAbs}, ${(frozen.changedFrac * 100).toFixed(2)}% px); resume: ${resumeOk ? 'restores motion' : 'does NOT restore motion'} (diff ${resumed.meanAbs}, ${(resumed.changedFrac * 100).toFixed(2)}% px)`,
          measured, 'frozen meanAbs<=0.15 & changedFrac<=0.003; resumed meanAbs>=0.3 & changedFrac>=0.008');
      }
    } catch (e) { catchAdd('behavior_pause_resume', 'behavior', 'major', 'pause/resume test error:', e); }

    // ---------- behavior: manual crank ----------
    try {
      await ensureStopped();
      const stopCtrls = await getControls();
      const ranges = stopCtrls.filter(c => c.kind === 'range' && c.visible);
      let crankCtrl = ranges.find(c => /crank|크랭크/i.test(c.name || '')) || ranges.find(c => /crank|크랭크/i.test(c.label || '')) || null;
      if (!crankCtrl) addCheck('behavior_manual_crank', 'behavior', 'major', false, 'crank-angle slider not found', null, 'range 0..720 + visible render change');
      else {
        const rangeOk = Number(crankCtrl.min) <= 0 && Number(crankCtrl.max) >= 720;
        const base = await shot('08-crank-base.png');
        await setCtrlValue(crankCtrl, 90); await wait(500);
        const a = await shot('08-crank-90.png');
        await setCtrlValue(crankCtrl, 270); await wait(500);
        const b = await shot('08-crank-270.png');
        const d1 = diffPng(base, a, motionRegion), d2 = diffPng(a, b, motionRegion);
        const visible = (d1.meanAbs >= 0.12 || d1.changedFrac >= 0.002) && (d2.meanAbs >= 0.10 || d2.changedFrac >= 0.0015);
        addCheck('behavior_manual_crank', 'behavior', 'major', rangeOk && visible,
          `crank slider range ${crankCtrl.min}..${crankCtrl.max} (needs 0..720); manual 90 vs 270 diff ${d2.meanAbs} (${(d2.changedFrac * 100).toFixed(2)}% px), base->90 diff ${d1.meanAbs} (${(d1.changedFrac * 100).toFixed(2)}% px)`,
          { min: crankCtrl.min, max: crankCtrl.max, rangeOk, d1, d2, visible }, 'range 0..720 & visible render change');
      }
      const rpmCtrl = ranges.find(c => /rpm|회전\s*수/i.test(c.name || '')) || ranges.find(c => /rpm|회전\s*수/i.test(c.label || '')) || null;
      const rpmOk = !!(rpmCtrl && Number(rpmCtrl.min) <= 0 && Number(rpmCtrl.max) >= 8000);
      addCheck('behavior_rpm_range_8000', 'behavior', 'major', rpmOk, rpmCtrl ? `RPM slider range ${rpmCtrl.min}..${rpmCtrl.max} (SPEC requires 0..8000)` : 'RPM slider not found', { min: rpmCtrl?.min, max: rpmCtrl?.max, label: rpmCtrl?.name?.slice(0, 80) }, 'min<=0 & max>=8000');
      // slow motion + 1-degree step
      const allC = await getControls();
      const slowCtrl = allC.find(c => /slow|슬로|배속|배율/i.test((c.label || '') + ' ' + (c.name || '') + ' ' + (c.id || '')) && (c.kind === 'select' || c.kind === 'range' || c.kind === 'button'));
      let slowOk = false, slowVals = null;
      if (slowCtrl) {
        if (slowCtrl.kind === 'select') { slowVals = (slowCtrl.options || []).map(o => o.text); slowOk = slowVals.some(t => /0\.1|10\s*%|0\.10/.test(t || '')); }
        else if (slowCtrl.kind === 'range') { slowVals = [slowCtrl.min, slowCtrl.max]; slowOk = Number(slowCtrl.min) <= 10; }
        else if (slowCtrl.kind === 'button') { const btns = allC.filter(c => /slow|슬로/i.test((c.label || '') + ' ' + (c.name || ''))); slowVals = btns.map(b => b.own); slowOk = btns.some(b => /0\.1|10\s*%/.test(b.own || '')); }
      }
      const stepCtrl = allC.find(c => c.kind === 'button' && !c.disabled && /(?:1\s*°|1도|1°|\bstep\b|스텝)/i.test((c.own || c.name || '')) && !/10|100|5\s*°/.test(c.own || '') || /1도\s*스텝|1°\s*step|스텝\s*\(1/i.test(c.own || ''));
      // simpler: any visible enabled control matching step keywords
      let stepFound = !!stepCtrl;
      if (!stepFound) { const c1 = allC.find(c => c.visible && !c.disabled && /(?:^|\s)(?:step|스텝)/i.test(c.own || '') && /1/.test((c.label || c.row || c.own || ''))); if (c1) { stepFound = true; } }
      addCheck('behavior_slowmo_and_step', 'behavior', 'minor', slowOk && stepFound, `slow-motion control ${slowCtrl ? `(${slowCtrl.kind}: ${String(JSON.stringify(slowVals) || '').slice(0, 60)}) -> ${slowOk ? 'ok' : 'no <=0.1x/10% option'}` : 'not found'}; 1-degree step control ${stepFound ? 'found' : 'not found'}`, { slowOk, slowVals, stepFound }, 'slow-mo reaches <=0.1x & 1° step control exists');
    } catch (e) { catchAdd('behavior_manual_crank', 'behavior', 'major', 'manual crank/rpm test error:', e); }

    // ---------- behavior: exploded restore ----------
    try {
      await ensureStopped();
      const b0 = await shot('08b-exploded-base.png');
      let expCtrl = await findCtrl(c => c.kind === 'button' && RE.exploded.test((c.own || c.name || '')) && !compExcludeRe.test(c.own || ''));
      if (!expCtrl) expCtrl = await findCtrl(c => c.kind === 'button' && /분해|해체|exploded|explode/i.test((c.own || '') + ' ' + (c.label || '')));
      if (!expCtrl) addCheck('behavior_exploded_restore', 'behavior', 'major', false, 'Exploded View control not found', null, 'effect & clean restore');
      else {
        await clickCtrl(expCtrl); await wait(450);
        const b1 = await settleShot('08-exploded.png');
        const effect = diffPng(b0, b1, motionRegion);
        const origLabel = (expCtrl.own || expCtrl.name || ('#' + expCtrl.id));
        const sameAfter = (await getControls()).find(c => c.idx === expCtrl.idx && !c.disabled);
        const sameLabel = sameAfter ? (sameAfter.own || sameAfter.name || '') : '';
        let restoreLabel = '';
        const isToggle = !!sameAfter && (sameLabel !== origLabel || /reassembl|조립|복원|원상|해제|assembl|assemble|close|off/i.test(sameLabel));
        if (isToggle) {
          // Same control toggled to "Reassemble/Restore" — click it again.
          await clickCtrl(sameAfter); await wait(350); restoreLabel = 'toggle:' + sameLabel.slice(0, 28);
        } else {
          // Separate Assemble button: exclude step-by-step disassembly controls (id/own reassemble/disassemble).
          const ctrlsNow = await getControls();
          const asmCtrl = ctrlsNow.find(c => c.kind === 'button' && c.visible && !c.disabled && c.idx !== expCtrl.idx &&
            !/reassembl|disassembl|재조립|분해\s*애니/i.test((c.id || '') + ' ' + (c.own || '')) &&
            RE.assemble.test((c.own || c.name || '')) && !/disassembl|exploded/i.test(c.own || ''));
          if (asmCtrl) { await clickCtrl(asmCtrl); await wait(350); restoreLabel = 'separate:' + (asmCtrl.own || '').slice(0, 24); }
          else if (sameAfter) { await clickCtrl(sameAfter); await wait(350); restoreLabel = 'same-fallback'; }
        }
        const b2 = await settleShot('08b-exploded-restored.png');
        const residual = diffPng(b0, b2, motionRegion);
        const effectOk = effect.meanAbs >= 0.8 && effect.changedFrac >= 0.015;
        const restoreOk = residual.meanAbs <= Math.max(0.8, effect.meanAbs * 0.14);
        addCheck('behavior_exploded_restore', 'behavior', 'major', effectOk && restoreOk,
          `Exploded View effect diff ${effect.meanAbs} (${(effect.changedFrac * 100).toFixed(2)}% px)${effectOk ? '' : ' — too weak (needs meanAbs>=0.8 & >=1.5% px)'}; restore residual ${residual.meanAbs} (${(residual.changedFrac * 100).toFixed(2)}% px) vs effect ${effect.meanAbs}${restoreOk ? '' : ' — not clean'} [restore via ${restoreLabel}]`,
          { effect, residual, restoreLabel, origLabel, sameLabel }, 'effect meanAbs>=0.8 & changedFrac>=0.015; residual<=max(0.8, 14% effect)');
      }
    } catch (e) { catchAdd('behavior_exploded_restore', 'behavior', 'major', 'exploded test error:', e); }

    // ---------- behavior: x-ray + cutaway/section ----------
    try {
      await ensureStopped();
      const c0 = await shot('08c-xray-base.png');
      let xrayCtrl = await findCtrl(c => c.kind === 'button' && RE.xray.test((c.own || c.name || '')) && !/투명도|opacity/i.test(c.own || ''));
      let xrOk = false, xrMeasured = {};
      if (xrayCtrl) {
        await clickCtrl(xrayCtrl);
        const c1 = await settleShot('09-xray.png');
        const eff = diffPng(c0, c1, motionRegion);
        xrOk = eff.meanAbs >= 0.8 && eff.changedFrac >= 0.015;
        xrMeasured = { effect: eff };
        const same = (await getControls()).find(c => c.idx === xrayCtrl.idx); if (same) await clickCtrl(same);
        await wait(450);
      }
      addCheck('behavior_xray_effect', 'behavior', 'major', xrOk, xrayCtrl ? `X-ray effect diff ${xrMeasured.effect.meanAbs} (${(xrMeasured.effect.changedFrac * 100).toFixed(2)}% px; needs meanAbs>=0.8 & >=1.5% px)` : 'X-ray toggle not found', xrMeasured, 'meanAbs>=0.8 & changedFrac>=0.015');
      // cutaway or section
      const cutBtn = await findCtrl(c => c.kind === 'button' && RE.cutaway.test((c.own || c.name || '')) && !/section|단면/i.test(c.own || ''));
      const secSelect = cutBtn ? null : await findCtrl(c => c.kind === 'select' && RE.section.test((c.label || '') + ' ' + (c.name || '')) && (c.options || []).length >= 2);
      const secBtn = (!cutBtn && !secSelect) ? await findCtrl(c => c.kind === 'button' && RE.section.test((c.own || c.name || ''))) : null;
      let cutOk = false, cutMeasured = {};
      if (cutBtn || secSelect || secBtn) {
        if (cutBtn) {
          await clickCtrl(cutBtn); const c2 = await settleShot('10-cutaway.png');
          const eff = diffPng(c0, c2, motionRegion); cutOk = eff.meanAbs >= 0.6 && eff.changedFrac >= 0.010; cutMeasured = { kind: 'cutaway', label: cutBtn.own, effect: eff };
          const same = (await getControls()).find(c => c.idx === cutBtn.idx); if (same) await clickCtrl(same); await wait(450);
        } else if (secSelect) {
          const opt = (secSelect.options || []).find(o => !/^(off|none|꺼짐|없음|0)$/i.test((o.value || '').trim()) && !/^(off|none|꺼짐|없음)/i.test((o.text || '').trim())) || (secSelect.options || [])[1];
          await setCtrlValue(secSelect, opt ? opt.value : '1'); const c2 = await settleShot('10-section.png');
          const eff = diffPng(c0, c2, motionRegion); cutOk = eff.meanAbs >= 0.6 && eff.changedFrac >= 0.010; cutMeasured = { kind: 'section-select', label: secSelect.label.slice(0, 60), option: opt ? opt.text : null, effect: eff };
          const cur = (await getControls()).find(c => c.idx === secSelect.idx); if (cur) await setCtrlValue(cur, (secSelect.options || [])[0]?.value ?? '0'); await wait(450);
        } else {
          await clickCtrl(secBtn); const c2 = await settleShot('10-section.png');
          const eff = diffPng(c0, c2, motionRegion); cutOk = eff.meanAbs >= 0.6 && eff.changedFrac >= 0.010; cutMeasured = { kind: 'section-button', label: secBtn.own, effect: eff };
          const same = (await getControls()).find(c => c.idx === secBtn.idx); if (same) await clickCtrl(same); await wait(450);
        }
      }
      addCheck('behavior_cutaway_section', 'behavior', 'major', cutOk, (cutBtn || secSelect || secBtn) ? `${cutMeasured.kind} effect diff ${cutMeasured.effect.meanAbs} (${(cutMeasured.effect.changedFrac * 100).toFixed(2)}% px; needs meanAbs>=0.6 & >=1.0% px)` : 'Cutaway / Section View control not found', cutMeasured, 'meanAbs>=0.6 & changedFrac>=0.010');
    } catch (e) { catchAdd('behavior_xray_effect', 'behavior', 'major', 'x-ray/cutaway test error:', e); }

    // ---------- behavior: camera presets ----------
    try {
      await ensureStopped();
      const ctrlsCam = await getControls();
      const nonViewRe = /sound|audio|사운드|record|녹화|녹음|screenshot|스크린샷|auto\s*-?\s*rotate|자동\s*회전|explode|분해|해체|x\s*-?\s*ray|투시|엑스레이|cutaway|section|단면|절개|pause|hold|stop|start|정지|중지|시작|재생|초기화|reset|스텝|step/i;
      const camButtons = ctrlsCam.filter(c => c.kind === 'button' && c.visible && !c.disabled && RE.camView.test((c.own || '') + ' ' + (c.name || '')) && !RE.reset.test(c.own || '') && !nonViewRe.test(c.own || ''));
      const views = camButtons.filter(c => (c.own || '').length <= 36);
      const homeView = views.find(v => /전체|full|overview|home|hero/i.test((v.own || '') + ' ' + (v.name || ''))) || null;
      const viewTests = views.filter(v => v !== homeView).slice(0, 8);
      let working = 0; const tested = [];
      let prev = await shot();
      for (const v of viewTests) {
        await clickCtrl(v); await wait(700);
        const cur = await shot();
        const d = diffPng(prev, cur, motionRegion);
        const ok = d.meanAbs >= 0.5 || d.changedFrac >= 0.02;
        if (ok) working++;
        tested.push({ label: (v.own || v.name || '').slice(0, 30), meanAbs: d.meanAbs, changedFrac: d.changedFrac, ok });
        prev = cur;
      }
      // Return to home/full framing: prefer full/home preset, else camera reset button, else first view.
      let homeCtrl = homeView || null;
      if (!homeCtrl) {
        const allNow = await getControls();
        homeCtrl = allNow.find(c => c.kind === 'button' && c.visible && !c.disabled && /^(?:reset|camera\s*reset|reset\s*view|reset\s*camera|리셋|시점\s*초기화)$/i.test((c.own || '').trim()) && !/시뮬|sim/i.test(c.own || '')) || null;
      }
      if (!homeCtrl) homeCtrl = views[0] || null;
      if (homeCtrl) { await clickCtrl(homeCtrl); await wait(950); }
      const finalShot = await shot('12-camera-full.png');
      const finalM = metricPng(finalShot, CENTRAL_CROP);
      const finalFramed = finalM.coverage >= 0.50 && Math.abs(finalM.centerOffsetX) <= 0.10;
      const needWorking = Math.min(5, viewTests.length);
      const passCam = views.length >= 5 && working >= needWorking && finalFramed;
      addCheck('behavior_camera_presets', 'behavior', 'major', passCam,
        `${views.length} view preset buttons found (need >=5), ${working}/${viewTests.length} non-home views visibly change the view (need >=${needWorking}); home/full view coverage ${(finalM.coverage * 100).toFixed(1)}% (need >=50%), |centerX| ${finalM.centerOffsetX}`,
        { views: views.length, working, tested, homeLabel: homeCtrl ? (homeCtrl.own || homeCtrl.name) : null, finalCoverage: finalM.coverage }, '>=5 presets, non-home views working, home coverage>=0.50');
    } catch (e) { catchAdd('behavior_camera_presets', 'behavior', 'major', 'camera preset test error:', e); }

    // ---------- behavior: component toggles effect ----------
    try {
      await ensureStopped();
      let nEff = 0; const toggleResults = [];
      if (toggleCtrls.length === 0) {
        addCheck('behavior_component_toggles_effect', 'behavior', 'major', false, 'no component visibility toggles found to exercise', { count: 0 }, 'each component toggle visibly changes render');
      } else {
        const base = await shot('13-toggles-base.png');
        for (const t of toggleCtrls.slice(0, 16)) {
          const cur = (await getControls()).find(c => c.idx === t.idx); if (!cur) continue;
          await clickCtrl(cur); await wait(320);
          const on = await shot();
          const d = diffPng(base, on, motionRegion);
          const ok = d.meanAbs >= 0.03 || d.changedFrac >= 0.0003;
          if (ok) nEff++;
          toggleResults.push({ label: (t.own || t.name || t.row || '').slice(0, 36), meanAbs: d.meanAbs, changedFrac: d.changedFrac, ok });
          const cur2 = (await getControls()).find(c => c.idx === t.idx); if (cur2) { await clickCtrl(cur2); await wait(200); }
        }
        const passT = nEff >= Math.max(1, toggleCtrls.length - 1);
        addCheck('behavior_component_toggles_effect', 'behavior', 'major', passT, `${nEff}/${toggleCtrls.length} component toggles visibly change the engine render`, { results: toggleResults }, `${Math.max(1, toggleCtrls.length - 1)}+/${toggleCtrls.length} effective`);
      }
    } catch (e) { catchAdd('behavior_component_toggles_effect', 'behavior', 'major', 'component toggle test error:', e); }

    // ---------- behavior: display sliders (count + effect) ----------
    try {
      await ensureStopped();
      let nEff = 0; const dispResults = [];
      if (displayCtrls.length > 0) {
        const base = await shot('14-display-base.png');
        for (const d of displayCtrls.slice(0, 6)) {
          const cur = (await getControls()).find(c => c.idx === d.idx); if (!cur) continue;
          const orig = cur.value;
          const minV = cur.min !== null && cur.min !== '' ? cur.min : '0';
          const maxV = cur.max !== null && cur.max !== '' ? cur.max : '100';
          await setCtrlValue(cur, minV); await wait(350); const sMin = await shot();
          const dMin = diffPng(base, sMin, motionRegion);
          await setCtrlValue(cur, maxV); await wait(350); const sMax = await shot();
          const dMax = diffPng(base, sMax, motionRegion);
          const eff = Math.max(dMin.meanAbs, dMax.meanAbs);
          const ok = dMin.meanAbs >= 0.15 || dMin.changedFrac >= 0.004 || dMax.meanAbs >= 0.15 || dMax.changedFrac >= 0.004;
          if (ok) nEff++;
          dispResults.push({ label: (d.name || d.row || '').slice(0, 40), min: minV, max: maxV, dMinMean: dMin.meanAbs, dMaxMean: dMax.meanAbs, ok });
          const cur2 = (await getControls()).find(c => c.idx === d.idx); if (cur2) { await setCtrlValue(cur2, orig); await wait(200); }
        }
      }
      const passDisp = displayCtrls.length >= 3 && nEff >= 3;
      addCheck('ui_display_controls', 'ui', 'major', passDisp,
        `${displayCtrls.length} display/post-processing sliders found (need >=3; e.g. exposure/bloom/environment/shadow), ${nEff} visibly change the render (target-tier screenshot has EXPLOSION/BLOOM/BACKGROUND/ENVIRONMENT/shadow sliders)`,
        { count: displayCtrls.length, effective: nEff, results: dispResults }, '>=3 sliders each visibly changing render');
    } catch (e) { catchAdd('ui_display_controls', 'ui', 'major', 'display slider test error:', e); }

    // ---------- behavior: click-to-inspect part card ----------
    try {
      await ensureStopped();
      const prevTexts = await page.evaluate(visibleTextSnapshotInPage);
      let foundPart = null; const tries = [[0.5, 0.5], [0.45, 0.45], [0.55, 0.55], [0.5, 0.38], [0.42, 0.6], [0.58, 0.42]];
      for (const [fx, fy] of tries) {
        const x = canvasRect.x + canvasRect.w * fx, y = canvasRect.y + canvasRect.h * fy;
        await page.mouse.click(x, y);
        await wait(380);
        const newTxt = await page.evaluate(newVisibleTextInPage, prevTexts).catch(() => []);
        if (newTxt && newTxt.length) {
          // dismiss any card/close button and clear selection by clicking empty canvas corner
          await page.keyboard.press('Escape').catch(() => {});
          const closeBtn = await findCtrl(c => c.kind === 'button' && /^(?:×|x|close|닫기)$/i.test((c.own || '').trim()) && c.visible);
          if (closeBtn) await clickCtrl(closeBtn).catch(() => {});
          await page.mouse.click(canvasRect.x + 6, canvasRect.y + canvasRect.h - 6).catch(() => {});
          await wait(250);
          foundPart = { click: [fx, fy], text: newTxt[0], more: newTxt.slice(1, 3) };
          break;
        }
      }
      addCheck('ui_part_inspector', 'ui', 'major', !!foundPart,
        foundPart ? `clicking the engine opens a part info card (${foundPart.text.slice(0, 70)})` : 'clicking engine parts does not open a part inspector / name-description card (reference implementation has click-to-inspect)',
        foundPart, 'click part -> part name/description card');
    } catch (e) { catchAdd('ui_part_inspector', 'ui', 'major', 'part inspector test error:', e); }

    addCheck('no_runtime_errors', 'functional', 'critical', pageErrors.length === 0 && consoleErrors.length === 0,
      pageErrors.length || consoleErrors.length ? `runtime errors: ${[...pageErrors, ...consoleErrors].slice(0, 3).join(' | ').slice(0, 260)}` : 'zero page/console errors', { pageErrors: pageErrors.slice(0, 3), consoleErrors: consoleErrors.slice(0, 3) }, '0 errors');
  } catch (e) {
    addCheck('grader_runtime', 'functional', 'critical', false, `v3 grader browser pass crashed: ${String(e && e.stack || e).slice(0, 400)}`, null, null);
  } finally {
    try { await browser.close(); } catch {}
    if (serverProc && !serverProc.killed) { try { spawnSync('taskkill', ['/PID', String(serverProc.pid), '/T', '/F'], { windowsHide: true }); } catch {} }
  }
  finish();
}

// ---------------- summarize / report ----------------
function finish() {
  const weight = { critical: 5, major: 2, minor: 1 };
  let totalW = 0, passW = 0; const bySev = { critical: { pass: 0, fail: 0 }, major: { pass: 0, fail: 0 }, minor: { pass: 0, fail: 0 } };
  const cats = {};
  for (const c of report.checks) {
    const w = weight[c.severity] || 1; totalW += w; if (c.pass) { passW += w; bySev[c.severity].pass++; } else bySev[c.severity].fail++;
    if (!cats[c.category]) cats[c.category] = { pass: 0, fail: 0, checks: [] };
    cats[c.category][c.pass ? 'pass' : 'fail']++; cats[c.category].checks.push(c.id);
  }
  const anyCritical = report.checks.some(c => !c.pass && c.severity === 'critical');
  const anyMajor = report.checks.some(c => !c.pass && c.severity === 'major');
  const anyMinor = report.checks.some(c => !c.pass && c.severity === 'minor');
  const verdict = anyCritical ? 'FAIL (critical)' : anyMajor ? 'FAIL (major)' : anyMinor ? 'PASS (minor issues)' : 'PASS (reference tier)';
  report.summary = {
    total: report.checks.length, passed: report.checks.filter(c => c.pass).length, failed: report.checks.filter(c => !c.pass).length,
    bySeverity: bySev, weightedScore: +(passW / Math.max(1, totalW)).toFixed(3), verdict,
    categories: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, { pass: v.pass, fail: v.fail, total: v.pass + v.fail }])),
    generatedAt: new Date().toISOString(),
  };
  report.finished = new Date().toISOString();
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'strict-grade.json'), JSON.stringify(report, null, 2));
  const lines = [];
  lines.push(`# Strict V3 (reference-tier) report`, '');
  lines.push(`- project: \`${projectDir}\``);
  lines.push(`- reference: ${REF.source}`);
  lines.push(`- verdict: **${verdict}** — ${report.summary.passed}/${report.summary.total} checks pass, weighted **${report.summary.weightedScore}**`);
  lines.push(`- severity: critical pass ${bySev.critical.pass}/fail ${bySev.critical.fail}; major pass ${bySev.major.pass}/fail ${bySev.major.fail}; minor pass ${bySev.minor.pass}/fail ${bySev.minor.fail}`);
  lines.push('- categories: ' + Object.entries(report.summary.categories).map(([k, v]) => `${k} ${v.pass}/${v.total}`).join(', '), '');
  lines.push('## Failed checks', '');
  const fails = report.checks.filter(c => !c.pass);
  if (!fails.length) lines.push('None — reference tier achieved.'); else for (const c of fails) lines.push(`- **${c.severity.toUpperCase()} ${c.id}** (${c.category}): ${c.detail}`);
  lines.push('', '## All checks', '', '| check | category | severity | result | detail |', '| --- | --- | --- | --- | --- |');
  for (const c of report.checks) lines.push(`| ${c.id} | ${c.category} | ${c.severity} | ${c.pass ? 'PASS' : 'FAIL'} | ${String(c.detail).replace(/\|/g, '/').slice(0, 220)} |`);
  lines.push('', '## Measured visual metrics (initial 1280x720)', '', '```json', JSON.stringify({ ours: report.visual.ours, reference: REF }, null, 2), '```', '');
  fs.writeFileSync(path.join(outDir, 'strict-report.md'), lines.join('\n'));
  console.log(`V3 ${verdict} — ${report.summary.passed}/${report.summary.total} pass, weighted ${report.summary.weightedScore}`);
  for (const c of fails) console.log(`FAIL ${c.severity} ${c.id} | ${String(c.detail).slice(0, 180)}`);
}

main().catch(e => { console.error(e); process.exit(1); });
