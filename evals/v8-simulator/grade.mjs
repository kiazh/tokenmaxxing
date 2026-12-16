#!/usr/bin/env node
// Automated build/runtime/UI/HUD/visual gate for the V8 Three.js eval.
// Usage: node grade.mjs --dir <project-dir> --out <out-dir> [--port 4173] [--skip-build] [--base-url http://...]
// This script is intentionally app-agnostic: it discovers controls from DOM structure/labels
// (Korean + English), never depends on app window globals, and writes raw evidence to grade.json.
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
if (!args.dir) {
  console.error('usage: node grade.mjs --dir <project-dir> --out <out-dir> [--port 4173] [--skip-build] [--base-url http://...]');
  process.exit(2);
}
const projectDir = path.resolve(args.dir);
const outDir = path.resolve(args.out || path.join(__dirname, 'runs', 'latest'));
const shotsDir = path.join(outDir, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });
const port = Number(args.port || 4173);

function trunc(s, n = 12000) {
  if (s == null) return s;
  s = String(s);
  return s.length > n ? s.slice(-n) : s;
}

function runCmd(cmd, cwd, timeoutMs = 240000, env = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, {
    cwd, shell: true, encoding: 'utf8', timeout: timeoutMs,
    env: { ...process.env, CI: '1', NO_COLOR: '1', ...env },
    maxBuffer: 32 * 1024 * 1024,
  });
  return {
    cmd, exit: r.status, signal: r.signal, ms: Date.now() - t0,
    stdout: trunc(r.stdout || ''), stderr: trunc(r.stderr || ''),
    error: r.error ? String(r.error.message || r.error) : null,
  };
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}

function pngStats(buf) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 60000)));
  let n = 0, sum = 0, sum2 = 0, dark = 0, bright = 0;
  const set = new Set();
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      n++; sum += lum; sum2 += lum * lum;
      if (lum < 8) dark++;
      if (lum > 32) bright++;
      set.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    }
  }
  const mean = sum / Math.max(1, n);
  const std = Math.sqrt(Math.max(0, sum2 / Math.max(1, n) - mean * mean));
  return { width, height, mean: +mean.toFixed(3), std: +std.toFixed(3), darkFrac: +(dark / Math.max(1, n)).toFixed(4), brightFrac: +(bright / Math.max(1, n)).toFixed(4), colors: set.size };
}

function pngDiff(aBuf, bBuf) {
  const a = PNG.sync.read(aBuf), b = PNG.sync.read(bBuf);
  const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height);
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 50000)));
  let n = 0, sum = 0, changed = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const ia = (y * a.width + x) * 4, ib = (y * b.width + x) * 4;
      const d = (Math.abs(a.data[ia] - b.data[ib]) + Math.abs(a.data[ia + 1] - b.data[ib + 1]) + Math.abs(a.data[ia + 2] - b.data[ib + 2])) / 3;
      n++; sum += d; if (d > 4) changed++;
    }
  }
  return { meanAbs: +(sum / Math.max(1, n)).toFixed(3), changedFrac: +(changed / Math.max(1, n)).toFixed(4) };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchOk(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch { return false; }
}

function scanSource(dir) {
  const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.glsl', '.vert', '.frag', '.html', '.css', '.json']);
  const skipDirs = new Set(['node_modules', 'dist', '.git', 'coverage', '.vite', 'screenshots', 'runs', 'playwright-report', 'test-results']);
  const files = [];
  const walk = (d, depth = 0) => {
    if (depth > 10) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const ent of ents) {
      if (skipDirs.has(ent.name)) continue;
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) walk(p, depth + 1);
      else if (exts.has(path.extname(ent.name).toLowerCase())) files.push(p);
    }
  };
  try { walk(dir); } catch {}
  let text = '';
  const fileList = [];
  for (const f of files) {
    const rel = path.relative(dir, f).replaceAll('\\', '/');
    if (rel === 'package-lock.json' || rel.endsWith('/package-lock.json') || rel.endsWith('.min.js')) continue;
    fileList.push(rel);
    if (rel === 'package-lock.json') continue;
    try {
      const st = fs.statSync(f);
      if (st.size > 2 * 1024 * 1024) continue;
      text += `\n/* FILE ${rel} */\n` + fs.readFileSync(f, 'utf8');
    } catch {}
  }
  const find = (re) => {
    try { const m = text.match(re); return m ? m[0].slice(0, 160) : null; } catch { return null; }
  };
  const count = (re) => {
    try { return (text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length; } catch { return 0; }
  };
  const has = (re) => !!find(re);
  const srcFiles = fileList.filter(f => f.startsWith('src/'));
  const specVarNames = ['crankAngle', 'crankRadius', 'connectingRodLength', 'bankAngle', 'cylinderPhase', 'cycleAngle'];
  const specVarsFound = specVarNames.filter(v => new RegExp('\\b' + v + '\\b').test(text));
  const firingMatch = find(/1\s*[,\-→>\s]\s*8\s*[,\-→>\s]\s*4\s*[,\-→>\s]\s*3\s*[,\-→>\s]\s*6\s*[,\-→>\s]\s*5\s*[,\-→>\s]\s*7\s*[,\-→>\s]\s*2/) || find(/\b18436572\b/);
  const sqrtRod = find(/Math\.sqrt\s*\([^;\n]{0,160}(?:rod|Rod|conrod|connecting|crankRadius|L\b)/) || find(/sqrt\([^\n]*(connectingRodLength|rodLength|crankRadius)/i);
  const sqrtAny = has(/Math\.sqrt\s*\(/);
  const trig = has(/Math\.(?:sin|cos)\s*\(/);
  const strokeKo = has(/흡기/) && has(/압축/) && has(/(?:폭발|동력)/) && has(/배기/);
  const strokeEn = has(/intake/i) && has(/compression/i) && has(/(?:power|combustion)/i) && has(/exhaust/i);
  const camHalfPatterns = [
    /crank(?:Angle)?\s*[*\/]\s*0?\.5/i,
    /0?\.5\s*\*\s*crank/i,
    /crank(?:Angle)?\s*\/\s*2\b/i,
    /(?:cam|camshaft)(?:Angle|Rotation)?\s*=\s*[^;\n]{0,80}(?:0\.5|\/\s*2|crank)/i,
    /(?:cam|camshaft)[^;\n]{0,60}(?:0\.5|\/\s*2|crank\s*(?:angle)?\s*\/\s*2)/i,
    /(?:캠샤프트|캠축)[^\n]{0,80}(?:1\s*\/\s*2|0\.5|절반)/,
  ];
  const camHalf = camHalfPatterns.map(find).find(Boolean) || null;
  const evidence = {
    src_file_count: srcFiles.length,
    total_source_files: fileList.length,
    ts_lines: text.split('\n').length,
    has_src: srcFiles.length > 0,
    files_sample: srcFiles.slice(0, 60),
    engine_kinematics_file: fileList.some(f => /EngineKinematics|kinematics/i.test(f)),
    four_stroke_file: fileList.some(f => /FourStroke|Cycle/i.test(f)),
    firing_order_pattern: firingMatch,
    sqrt_slider_crank: !!sqrtRod || (sqrtAny && trig && has(/crank(?:Angle|Radius)?|rod|connecting/i)),
    slider_crank_sqrt_rod: !!sqrtRod,
    slider_crank_sqrt_any: sqrtAny,
    cycle_720: has(/\b720\b/),
    spec_variables_found: specVarsFound,
    orbit_controls: has(/OrbitControls/),
    pbr_material: has(/MeshStandardMaterial|MeshPhysicalMaterial/),
    particles: has(/Points|Particle|InstancedMesh/),
    raf: has(/requestAnimationFrame/),
    resize_observer: has(/ResizeObserver/),
    exploded: has(/exploded|explode|분해/i),
    xray: has(/x-?ray|엑스레이|투명/i),
    section_view: has(/section|cutaway|절개|단면/i),
    section_clipping: has(/clippingPlanes|localClippingEnabled|clipPlane|ClipPlane|clipping/i),
    cylinder_focus: has(/focus|선택|highlight/i),
    valve_evidence: has(/valve|밸브/i),
    strokes_evidence: strokeKo || strokeEn,
    strokes_korean: strokeKo,
    stroke_word_count: count(/흡기|압축|폭발|동력|배기/g),
    audio: has(/AudioContext|OscillatorNode|사운드|소리/i),
    screenshot: has(/toDataURL|screenshot|PNG|스크린샷/i),
    recorder: has(/MediaRecorder|captureStream|녹화/i),
    auto_rotate: has(/autoRotate|자동\s*회전|auto-?rotate/i),
    korean_ui: /[가-힣]{2,}/.test(text),
    cam_half_speed: !!camHalf,
    cam_half_speed_pattern: camHalf,
    webgl_custom_shader: has(/ShaderMaterial|RawShaderMaterial|glsl/i),
    shadows_ao: has(/castShadow|receiveShadow|AmbientOcclusion|aoMap|GTAO/),
    test_files: fileList.filter(f => /(?:^|\/)(?:tests?|__tests__)\//i.test(f) || /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(f)).slice(0, 30),
    hud_terms: {
      rpm: has(/RPM|회전수/i),
      crank: has(/크랭크|crank/i),
      camshaft: has(/캠샤프트|캠축|camshaft/i),
      firingOrder: !!firingMatch,
      strokes: strokeKo || strokeEn,
      piston: has(/피스톤|piston/i),
      fps: has(/FPS|fps/i),
    },
  };
  return { fileList, evidence };
}

// Regexes are non-global on purpose (safe for repeated .test()).
const RE = {
  start: /시작|가동|재생|계속|실행|스타트|start|play|resume|run/i,
  startExclude: /정지|중지|일시\s*정지|멈춤|stop|pause|halt/i,
  pause: /정지|중지|일시\s*정지|멈춤|stop|pause|halt/i,
  pauseExclude: /시작|재생|계속|실행|start|play|resume/i,
  rpm: /rpm|회전\s*수|회전\s*속도|엔진\s*속도|분당\s*회전|engine\s*speed|engine\s*rpm/i,
  crank: /크랭크|crank|회전\s*각|회전각|각도|angle|위상/i,
  exploded: /분해|해체|exploded|explode|disassembl|teardown/i,
  explodedRestore: /분해|해체|exploded|explode|disassembl|teardown|원상|복구|조립/i,
  xray: /x\s*-?\s*ray|엑스레이|투시|반투명|transparent|transparency|투명/i,
  section: /section|cutaway|cut\s*-?away|절개|단면|슬라이스|slice/i,
  focus: /실린더\s*(?:포커스|선택|집중|추적)|cylinder\s*(?:focus|select|selection)|포커스|집중|추적/i,
  component: /엔진\s*블록|실린더\s*헤드|피스톤|커넥팅\s*로드|커넥팅|크랭크\s*샤프트|크랭크|캠\s*샤프트|캠샤프트|밸브|연소|블록|헤드|engine\s*block|cylinder\s*head|piston|connecting\s*rod|conrod|crankshaft|camshaft|valve|combustion/i,
  camera: /(?:전체\s*(?:보기|뷰|시점|화면)|정면|측면|상단|탑\s*뷰|크랭크\s*샤프트\s*(?:확대|보기|뷰|클로즈)|실린더\s*추적|카메라\s*(?:초기화|리셋|프리셋|뷰)|시점|뷰\s*프리셋|front\s*(?:view)?|side\s*(?:view)?|top\s*(?:view)?|overview|reset\s*(?:view|camera)|camera\s*(?:preset|view|reset))/i,
  cameraExclude: /각도|angle|rpm|회전\s*수|표시|숨김|투명|분해|x\s*-?\s*ray|절개|단면|녹화|스크린샷|사운드|소리|음소거|시작|정지|슬로/i,
  sound: /사운드|소리|음소거|음향|오디오|audio|sound|mute|volume/i,
  record: /녹화|레코딩|record|webm/i,
  screenshot: /스크린샷|캡처|화면\s*저장|screenshot|snapshot|png\s*저장/i,
  autoRotate: /자동\s*회전|오토\s*로테이션|자동\s*로테이션|auto\s*-?\s*rotat|360\s*°?\s*자동|프레젠테이션|presentation/i,
};

function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function numberDisplayRe(n) {
  const s = String(Math.max(0, Math.round(Number(n))));
  let pat = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) pat += '[, .]?';
    pat += escRe(s[i]);
  }
  return new RegExp(`(?<![\\d.])${pat}(?![\\d])`);
}

function analyzeHud(raw) {
  const t = raw.norm || '';
  const uniq = (a) => Array.from(new Set(a)).slice(0, 10);
  const allStr = (re) => {
    const out = [];
    try { for (const m of t.matchAll(re)) out.push(m[1] ?? m[0]); } catch {}
    return out;
  };
  // RPM
  const rpmVals = uniq([
    ...allStr(/(\d[\d,.]*)\s*rpm\b/gi),
    ...allStr(/(?:rpm|회전\s*수|회전\s*속도|엔진\s*속도|engine\s*speed)\s*[:：]?\s*(\d[\d,.]*)/gi),
  ]);
  const rpm = { label: /(?:rpm|회전\s*수|회전\s*속도|엔진\s*속도|engine\s*speed)/i.test(t), values: rpmVals };

  // Crank angle
  const crankLabel = /(?:크랭크\s*(?:회전\s*)?각(?:도)?|crank\s*angle)/i.test(t);
  const crankDirect = uniq(allStr(/(?:크랭크\s*(?:회전\s*)?각(?:도)?|crank\s*angle)\s*[:：]?\s*(-?\d+(?:\.\d+)?)/gi));
  const degVals = uniq(allStr(/(-?\d+(?:\.\d+)?)\s*(?:°|도)(?![가-힣])/g));
  const crankAngle = { label: crankLabel, values: crankDirect.length ? crankDirect : degVals, directValues: crankDirect, degreeValues: degVals };

  // Camshaft angle
  const camLabel = /(?:캠\s*샤프트|캠축|cam\s*shaft|camshaft|cam\s*angle)/i.test(t);
  const camVals = uniq(allStr(/(?:캠\s*샤프트|캠축|cam\s*shaft|camshaft|cam\s*angle)\s*(?:회전\s*)?(?:각(?:도)?|angle)?\s*[:：]?\s*(-?\d+(?:\.\d+)?)/gi));
  const camshaftAngle = { label: camLabel, values: camVals };

  // Current firing cylinder
  const fireLabel = /(?:현재\s*)?점화\s*(?:중인\s*)?(?:실린더|기통)|현재\s*점화|점화\s*실린더|firing\s*cylinder|current\s*(?:firing\s*)?cylinder/i.test(t);
  const fireVals = uniq([
    ...allStr(/(?:현재\s*)?점화\s*(?:중인\s*)?(?:실린더|기통)\s*[:：]?\s*(?:실린더|제|#)?\s*([1-8])\s*(?:번|번째)?/g),
    ...allStr(/현재\s*점화\s*[:：]?\s*(?:실린더|제|#)?\s*([1-8])\s*(?:번)?/g),
    ...allStr(/점화\s*[:：]\s*(?:실린더|제|#)?\s*([1-8])\s*(?:번)?/g),
    ...allStr(/firing\s*cylinder\s*[:：]?\s*(?:cylinder\s*|#)?([1-8])/gi),
  ]);
  const firingCylinder = { label: fireLabel, values: fireVals };

  // Firing order 1-8-4-3-6-5-7-2
  let firingOrderMatch = null;
  try {
    const m = t.match(/1\D{0,4}8\D{0,4}4\D{0,4}3\D{0,4}6\D{0,4}5\D{0,4}7\D{0,4}2/);
    if (m && m[0].replace(/\D/g, '') === '18436572') firingOrderMatch = m[0].slice(0, 80);
  } catch {}
  const firingOrder = { matched: firingOrderMatch, canonical: firingOrderMatch ? '18436572' : null };

  // Per-cylinder stroke states
  const strokeCounts = {
    intake: (t.match(/흡기|intake/gi) || []).length,
    compression: (t.match(/압축|compression/gi) || []).length,
    power: (t.match(/폭발(?:\s*\(?\s*동력\s*\)?)?|동력|power|combustion/gi) || []).length,
    exhaust: (t.match(/배기|exhaust/gi) || []).length,
  };
  const distinctStrokes = Object.values(strokeCounts).filter(v => v > 0).length;
  const totalStrokeMentions = Object.values(strokeCounts).reduce((a, b) => a + b, 0);
  const strokes = {
    counts: strokeCounts, distinct: distinctStrokes, totalMentions: totalStrokeMentions,
    perCylinderEls: raw.stateEls || 0, perCylinderSamples: raw.stateSamples || [],
  };

  // Piston position / velocity
  const posLabel = /피스톤\s*(?:위치|변위|높이|운동\s*위치)|piston\s*position/i.test(t);
  const posVal = allStr(/(?:피스톤\s*(?:위치|변위|높이)|piston\s*position)\s*[:：]?\s*(-?\d+(?:\.\d+)?)/gi)[0] ?? allStr(/(-?\d+(?:\.\d+)?)\s*(?:mm|㎜)/i)[0] ?? null;
  const pistonPosition = { label: posLabel, value: posVal, hasMm: /(?:mm|㎜)/i.test(t) };
  const velLabel = /피스톤\s*(?:왕복\s*)?속도|piston\s*(?:velocity|speed)/i.test(t);
  const velVal = allStr(/(?:피스톤\s*(?:왕복\s*)?속도|piston\s*(?:velocity|speed))\s*[:：]?\s*(-?\d+(?:\.\d+)?)/gi)[0] ?? allStr(/(-?\d+(?:\.\d+)?)\s*(?:m\/s|mm\/s|㎜\/s)/i)[0] ?? null;
  const pistonVelocity = { label: velLabel, value: velVal, hasUnit: /(?:m\/s|mm\/s|㎜\/s)/i.test(t) };

  // FPS
  const fpsVals = uniq([
    ...allStr(/(\d+(?:\.\d+)?)\s*fps\b/gi),
    ...allStr(/(?:fps)\s*[:：]?\s*(\d+(?:\.\d+)?)/gi),
  ]);
  const fps = { label: /fps/i.test(t), values: fpsVals };

  // 8-cylinder diagram heuristic
  const dg = raw.diagram || raw;
  const digitGroupOk = (dg.digitGroups || []).some(g => g.count >= 8 && (g.hudLike || g.styled));
  const svgOk = (dg.svgs || []).some(s => s.shapes >= 8 && s.shapes <= 64 && (s.labeled || s.hudLike));
  const diagram = {
    detected: (dg.dataCylinderEls || 0) >= 8 || (dg.classCylinderEls || 0) >= 8 || digitGroupOk || svgOk,
    dataCylinderEls: dg.dataCylinderEls || 0,
    classCylinderEls: dg.classCylinderEls || 0,
    digitGroups: (dg.digitGroups || []).slice(0, 3),
    svgs: (dg.svgs || []).slice(0, 3),
  };

  return {
    sample: t.slice(0, 1200),
    rpm, crankAngle, camshaftAngle, firingCylinder, firingOrder, strokes,
    pistonPosition, pistonVelocity, fps, diagram,
  };
}

function hudSignature(h) {
  if (!h) return '';
  const pick = [
    h.rpm?.values?.join(','), h.crankAngle?.values?.join(','), h.camshaftAngle?.values?.join(','),
    h.firingCylinder?.values?.join(','), h.fps?.values?.join(','),
    h.pistonPosition?.value, h.pistonVelocity?.value, h.firingOrder?.canonical,
  ];
  return pick.map(v => v ?? '').join('|');
}

async function main() {
  const started = new Date().toISOString();
  const report = {
    started, projectDir, outDir, port,
    build: null, typecheck: null, tests: null, serve: null,
    browser: null, runtime: null, screenshots: {}, interactions: {}, checks: {}, source: null,
    hud: {}, ui: {},
  };

  const pkgPath = path.join(projectDir, 'package.json');
  let pkg = {};
  try { pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')); } catch {}
  report.package = { name: pkg.name, scripts: pkg.scripts || {}, dependencies: pkg.dependencies || {}, devDependencies: pkg.devDependencies || {} };

  const scan = scanSource(projectDir);
  report.source = scan.evidence;

  if (!args['skip-build']) {
    if (!fs.existsSync(path.join(projectDir, 'node_modules'))) {
      report.install = runCmd('npm install --no-audit --no-fund', projectDir, 300000);
    } else {
      report.install = { skipped: true, reason: 'node_modules exists' };
    }
    if (pkg.scripts && pkg.scripts.build) {
      report.build = runCmd('npm run build', projectDir, 240000);
    } else {
      report.build = { exit: 1, stdout: '', stderr: 'no package.json build script', skipped: true };
    }
    if (fs.existsSync(path.join(projectDir, 'tsconfig.json'))) {
      const localTsc = path.join(projectDir, 'node_modules', 'typescript', 'bin', 'tsc');
      const tscCmd = fs.existsSync(localTsc) ? `node "${localTsc}" --noEmit` : 'npx --no-install tsc --noEmit';
      report.typecheck = runCmd(tscCmd, projectDir, 180000);
    } else {
      report.typecheck = { exit: 1, stdout: '', stderr: 'no tsconfig.json', skipped: true };
    }
    const testScript = (pkg.scripts && pkg.scripts.test) || '';
    if (testScript && !/no test specified/i.test(testScript)) {
      let cmd = 'npm test';
      if (/vitest/i.test(testScript) && !/\brun\b/i.test(testScript)) cmd = 'npm test -- --run';
      report.tests = runCmd(cmd, projectDir, 180000, { CI: '1' });
    } else {
      report.tests = { skipped: true, reason: 'no project test script' };
    }
  }

  let serverProc = null;
  let browser = null;
  try {
    if (!args['base-url']) {
      const previewCmd = (pkg.scripts && pkg.scripts.preview)
        ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`
        : (fs.existsSync(path.join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js'))
          ? `node "${path.join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js')}" preview --host 127.0.0.1 --port ${port} --strictPort`
          : `npx --no-install vite preview --host 127.0.0.1 --port ${port} --strictPort`);
      serverProc = spawn(previewCmd, { cwd: projectDir, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let serverOut = '';
      serverProc.stdout.on('data', d => { serverOut += d.toString(); });
      serverProc.stderr.on('data', d => { serverOut += d.toString(); });
      let up = false;
      for (let i = 0; i < 60; i++) {
        if (await fetchOk(`http://127.0.0.1:${port}/`)) { up = true; break; }
        await sleep(500);
      }
      report.serve = { cmd: previewCmd, up, log: trunc(serverOut, 6000) };
      if (!up) throw new Error('preview server did not start');
    } else {
      report.serve = { baseUrl: args['base-url'], up: true };
    }
    const baseUrl = args['base-url'] || `http://127.0.0.1:${port}/`;
    const exe = findBrowser();
    if (!exe) throw new Error('no Chrome/Edge executable found');
    report.browser = { executablePath: exe };
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: [
        '--no-sandbox', '--disable-gpu-sandbox', '--ignore-gpu-blocklist',
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--window-size=1920,1080', '--force-device-scale-factor=1',
      ],
    });
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const runtime = { consoleErrors: [], consoleWarnings: [], pageErrors: [], requestFailed: [], httpErrors: [] };
    page.on('console', msg => {
      const t = msg.type(), text = msg.text();
      let loc = '';
      try { loc = msg.location()?.url || ''; } catch {}
      if (loc.endsWith('/favicon.ico')) return;
      if (t === 'error') runtime.consoleErrors.push((loc ? `[${loc}] ` : '') + text.slice(0, 2000));
      else if (t === 'warning') runtime.consoleWarnings.push(text.slice(0, 1000));
    });
    page.on('pageerror', err => runtime.pageErrors.push(String(err.stack || err).slice(0, 4000)));
    page.on('requestfailed', req => {
      const u = req.url();
      if (!u.endsWith('/favicon.ico')) runtime.requestFailed.push({ url: u, failure: req.failure()?.errorText });
    });
    page.on('response', resp => {
      if (resp.status() >= 400 && !resp.url().endsWith('/favicon.ico')) runtime.httpErrors.push({ url: resp.url(), status: resp.status() });
    });

    report.goto = { url: baseUrl };
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('canvas', { timeout: 30000 }).catch(() => {});
    await sleep(3000);

    const canvasLoc = page.locator('canvas').first();
    const canvasCount = await page.locator('canvas').count();
    const canvasBox = canvasCount ? await canvasLoc.boundingBox().catch(() => null) : null;
    const glInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      let gl = null;
      try { gl = c.getContext('webgl2') || c.getContext('webgl'); } catch {}
      return {
        width: c.width, height: c.height,
        clientWidth: c.clientWidth, clientHeight: c.clientHeight,
        hasContext: !!gl,
        contextType: gl ? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl') : null,
        renderer: gl ? (() => { try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { return null; } })() : null,
      };
    }).catch(e => ({ error: String(e) }));

    async function snap(name) {
      let buf = null, info = null, bodyText = '';
      try {
        buf = await page.screenshot({ path: path.join(shotsDir, name + '.png'), fullPage: false, type: 'png' });
        info = pngStats(buf);
      } catch (e) {
        info = { error: String(e && e.message || e).slice(0, 300) };
      }
      try { bodyText = await page.locator('body').innerText({ timeout: 5000 }); } catch {}
      return { buf, info, bodyText };
    }
    async function canvasSnapBuf() {
      if (!canvasCount) return null;
      try { return await canvasLoc.screenshot({ type: 'png', timeout: 10000 }); } catch { return null; }
    }
    async function diffSnaps(a, b) {
      if (!a || !b) return null;
      try { return pngDiff(a, b); } catch { return null; }
    }
    async function bodyText() {
      try { return await page.locator('body').innerText({ timeout: 5000 }); } catch { return ''; }
    }

    // ---- HUD extraction (structural DOM scan + Korean/English regexes) ----
    async function extractHud(tag) {
      const raw = await page.evaluate(() => {
        const body = (document.body.innerText || '');
        const norm = body.replace(/\s+/g, ' ').trim();
        const clean = (s, n = 80) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          const st = getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden';
        };
        let dataCylinderEls = 0, classCylinderEls = 0;
        for (const el of document.querySelectorAll('[data-cylinder],[data-cyl],[data-cyl-idx],[data-cyl-index]')) dataCylinderEls++;
        for (const el of document.querySelectorAll('body *')) {
          const cls = typeof el.className === 'string' ? el.className : '';
          if (/(?:^|[\s_-])(?:cyl|cylinder)(?:s|[-_\s]|$)/i.test(cls)) classCylinderEls++;
        }
        // groups of 8 sibling markers showing 1..8
        const digitGroups = [];
        for (const parent of document.querySelectorAll('body *')) {
          const kids = parent.children;
          if (!kids || kids.length < 8) continue;
          let count = 0, styled = false;
          for (const k of Array.from(kids).slice(0, 24)) {
            const t = clean(k.innerText || k.textContent || '', 20);
            if (/^(?:실린더\s*)?(?:C|#)?[1-8](?:\s*번)?$/i.test(t) && visible(k)) {
              count++;
              const st = getComputedStyle(k);
              if (st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent') styled = true;
              if (/(?:cyl|stroke|state|cell|box|badge|dot|indicator)/i.test(typeof k.className === 'string' ? k.className : '')) styled = true;
            }
          }
          if (count >= 8) {
            const parentText = clean(parent.innerText || parent.textContent || '', 160);
            const hudLike = /(점화|행정|흡기|압축|폭발|배기|stroke|firing|rpm|fps|실린더|cylinder|도식|diagram)/i.test(parentText);
            digitGroups.push({ count, styled, hudLike, parentText });
          }
        }
        digitGroups.sort((a, b) => b.count - a.count);
        // SVGs with 8+ shapes
        const svgs = [];
        for (const svg of document.querySelectorAll('svg')) {
          const shapes = svg.querySelectorAll('rect,circle,ellipse,polygon,path,line,polyline').length;
          if (shapes >= 8 && shapes <= 64) {
            const parent = svg.parentElement;
            const parentText = clean((parent && (parent.innerText || parent.textContent)) || '', 160);
            const selfLabel = clean([svg.getAttribute('aria-label'), svg.getAttribute('class'), svg.id, (svg.querySelector('title') || {}).textContent].filter(Boolean).join(' '), 160);
            const labeled = /(cyl|실린더|diagram|도식|hud|firing|점화|stroke|행정)/i.test(selfLabel + ' ' + parentText);
            const hudLike = /(점화|행정|흡기|압축|폭발|배기|stroke|firing|rpm|fps|실린더|cylinder|도식|diagram)/i.test(parentText + ' ' + selfLabel);
            svgs.push({ shapes, labeled, hudLike, selfLabel, parentText });
          }
        }
        svgs.sort((a, b) => (b.labeled ? 1 : 0) - (a.labeled ? 1 : 0) || a.shapes - b.shapes);
        // Per-cylinder stroke state elements
        let stateEls = 0;
        const stateSamples = [];
        let scanned = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (++scanned > 8000) break;
          if (el.children.length > 2) continue;
          const t = clean(el.innerText || el.textContent || '', 60);
          if (!t || t.length > 60) continue;
          if (/(흡기|압축|폭발|동력|배기|intake|compression|power|exhaust)/i.test(t) && /([1-8]|실린더|cyl)/i.test(t)) {
            stateEls++;
            if (stateSamples.length < 12) stateSamples.push(t);
          }
        }
        return { bodyText: body, norm, dataCylinderEls, classCylinderEls, digitGroups: digitGroups.slice(0, 5), svgs: svgs.slice(0, 5), stateEls, stateSamples };
      }).catch(() => ({ bodyText: '', norm: '', stateEls: 0, stateSamples: [] }));
      const hud = analyzeHud(raw);
      if (tag) report.hud[tag] = hud;
      return hud;
    }

    // ---- DOM control collection with temporary markers ----
    async function collectControls() {
      return await page.evaluate(() => {
        const SEL = 'button, input, select, textarea, a[href], [role="button"], [role="slider"], [role="switch"], [role="checkbox"], [role="radio"], [role="option"], [role="tab"], [aria-pressed], [aria-checked]';
        document.querySelectorAll('[data-v8g-index],[data-v8g-label]').forEach(e => { e.removeAttribute('data-v8g-index'); e.removeAttribute('data-v8g-label'); });
        const clean = (s, n = 200) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
        const txt = (el) => clean(el.innerText ?? el.textContent ?? '', 200);
        const isVisible = (el) => {
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse') return false;
          return true;
        };
        const labelFor = (el) => {
          const parts = [];
          if (el.id) { try { document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`).forEach(l => parts.push(txt(l))); } catch {} }
          if (el.labels) for (const l of el.labels) parts.push(txt(l));
          const lb = el.getAttribute('aria-labelledby');
          if (lb) for (const id of lb.split(/\s+/)) { const n = document.getElementById(id); if (n) parts.push(txt(n)); }
          return clean(parts.join(' '), 300);
        };
        const fullName = (el) => {
          const parts = [];
          const own = txt(el);
          if (own) parts.push(own);
          for (const a of ['aria-label', 'title', 'name', 'id', 'placeholder', 'data-testid', 'data-test', 'data-label']) {
            const v = el.getAttribute(a); if (v) parts.push(clean(v, 120));
          }
          const lf = labelFor(el); if (lf) parts.push(lf);
          const prev = el.previousElementSibling;
          if (prev && !/^(input|select|textarea|button)$/i.test(prev.tagName)) {
            const t = txt(prev);
            if (t && t.length <= 60) parts.push(t);
          }
          return clean(Array.from(new Set(parts)).join(' | '), 400);
        };
        const rowText = (el) => {
          let p = el.parentElement;
          for (let d = 0; p && d < 4; d++, p = p.parentElement) {
            const t = clean(p.innerText ?? p.textContent ?? '', 260);
            if (t.length > 0) return t;
          }
          return '';
        };
        const contextText = (el) => {
          let p = el.parentElement;
          let best = '';
          for (let d = 0; p && d < 5; d++, p = p.parentElement) {
            const t = clean(p.innerText ?? p.textContent ?? '', 300);
            if (t.length > 0) { best = t; if (t.length <= 260) break; }
          }
          return best;
        };
        const out = [];
        let idx = 0;
        for (const el of document.querySelectorAll(SEL)) {
          const tag = el.tagName.toLowerCase();
          const type = (el.getAttribute('type') || '').toLowerCase();
          const role = (el.getAttribute('role') || '').toLowerCase();
          const r = el.getBoundingClientRect();
          const visible = isVisible(el);
          let kind = '';
          if (tag === 'select') kind = 'select';
          else if (tag === 'textarea') kind = 'text';
          else if (tag === 'input') {
            if (type === 'hidden') continue;
            if (type === 'range') kind = 'range';
            else if (type === 'checkbox') kind = 'checkbox';
            else if (type === 'radio') kind = 'radio';
            else if (type === 'number') kind = 'number';
            else if (type === 'button' || type === 'submit' || type === 'reset') kind = 'button';
            else kind = 'text';
          } else if (tag === 'button' || role === 'button') kind = 'button';
          else if (role === 'slider') kind = 'role-slider';
          else if (role === 'switch') kind = 'switch';
          else if (role === 'checkbox') kind = 'role-checkbox';
          else if (role === 'radio') kind = 'radio';
          else if (role === 'tab') kind = 'tab';
          else if (tag === 'a') kind = 'link';
          else if (el.hasAttribute('aria-pressed')) kind = 'pressed-button';
          else if (el.hasAttribute('aria-checked')) kind = 'role-checkbox';
          else continue;
          let clickTarget = 'self';
          if (!visible && (kind === 'checkbox' || kind === 'radio' || kind === 'switch' || kind === 'role-checkbox')) {
            let lab = el.closest('label');
            if (!lab && el.id) { try { lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); } catch {} }
            if (lab) { lab.setAttribute('data-v8g-label', String(idx)); clickTarget = 'label'; }
          }
          el.setAttribute('data-v8g-index', String(idx));
          const aria = {
            pressed: el.getAttribute('aria-pressed'),
            checked: el.getAttribute('aria-checked'),
            valuemin: el.getAttribute('aria-valuemin'),
            valuemax: el.getAttribute('aria-valuemax'),
            valuenow: el.getAttribute('aria-valuenow'),
            role,
          };
          let options;
          if (tag === 'select') options = Array.from(el.options || []).map(o => ({ value: o.value, text: clean(o.text, 80) })).slice(0, 80);
          const name = fullName(el);
          const row = rowText(el);
          out.push({
            idx, kind, tag, type, role,
            visible, clickable: visible || clickTarget === 'label', clickTarget,
            name, text: name,
            label: clean([name, row].filter(Boolean).join(' || '), 500),
            row,
            context: contextText(el),
            value: ['input', 'select', 'textarea'].includes(tag) ? String(el.value ?? '') : '',
            min: el.getAttribute('min') ?? aria.valuemin ?? null,
            max: el.getAttribute('max') ?? aria.valuemax ?? null,
            step: el.getAttribute('step') ?? null,
            checked: (kind === 'checkbox' || kind === 'radio' || kind === 'switch' || kind === 'role-checkbox') ? (type === 'checkbox' || type === 'radio' ? !!el.checked : aria.checked === 'true') : undefined,
            pressed: aria.pressed, checkedAttr: aria.checked,
            options,
            disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true',
            x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
            cls: clean(typeof el.className === 'string' ? el.className : '', 80),
          });
          idx++;
        }
        return out;
      }).catch(() => []);
    }

    async function clickMarked(ctrl) {
      if (!ctrl) return { clicked: false, reason: 'no control' };
      const sel = ctrl.clickTarget === 'label' ? `[data-v8g-label="${ctrl.idx}"]` : `[data-v8g-index="${ctrl.idx}"]`;
      const loc = page.locator(sel).first();
      const label = (ctrl.name || ctrl.row || '').slice(0, 160);
      try {
        await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
        await loc.click({ timeout: 3000 });
        return { clicked: true, label, idx: ctrl.idx };
      } catch (e1) {
        try {
          await loc.evaluate(el => el.click());
          return { clicked: true, label, idx: ctrl.idx, fallback: 'dom-click' };
        } catch (e2) {
          return { clicked: false, label, idx: ctrl.idx, error: String(e1 && e1.message || e1).slice(0, 240) };
        }
      }
    }

    async function setMarkedValue(ctrl, value) {
      if (!ctrl) return { ok: false, reason: 'no control' };
      const loc = page.locator(`[data-v8g-index="${ctrl.idx}"]`).first();
      const sval = String(value);
      try {
        const r = await loc.evaluate((el, v) => {
          if (el.tagName === 'SELECT') {
            const opt = Array.from(el.options).find(o => o.value === v || o.text === v) || null;
            const targetVal = opt ? opt.value : v;
            const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
            setter.call(el, targetVal);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return { tag: 'select', value: el.value, text: opt ? opt.text : null };
          }
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
          setter.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          try { el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Enter' })); } catch {}
          return { tag: 'input', value: el.value };
        }, sval);
        return { ok: true, ...r, idx: ctrl.idx, label: (ctrl.name || ctrl.row || '').slice(0, 160) };
      } catch (e) {
        return { ok: false, idx: ctrl.idx, label: (ctrl.name || ctrl.row || '').slice(0, 160), error: String(e && e.message || e).slice(0, 240) };
      }
    }

    async function findClickable(re, opts = {}) {
      const controls = await collectControls();
      const allow = opts.kinds || ['button', 'pressed-button', 'tab', 'link', 'switch', 'checkbox', 'role-checkbox'];
      for (const c of controls) {
        if (!c.clickable || c.disabled) continue;
        if (!allow.includes(c.kind)) continue;
        const nm = c.name || '';
        if (re.test(nm) && (!opts.exclude || !opts.exclude.test(nm))) return c;
      }
      return null;
    }

    // Screenshots / initial DOM
    const s0 = await snap('01-initial');
    report.screenshots['01-initial'] = { ...s0.info, textLength: s0.bodyText.length, textSample: s0.bodyText.slice(0, 3000) };

    const initialCanvasBuf = await canvasSnapBuf();
    let initialCanvasInfo = null;
    if (initialCanvasBuf) {
      try { initialCanvasInfo = pngStats(initialCanvasBuf); } catch {}
    }
    report.ui = { canvasCount, canvasBox, glInfo, canvasInfo: initialCanvasInfo };

    const controls0 = await collectControls();
    const bodyInfo = await page.evaluate(() => {
      const b = document.body.innerText || '';
      return {
        title: document.title,
        bodyTextLength: b.length,
        bodyTextSample: b.slice(0, 6000),
        koreanChars: (b.match(/[가-힣]/g) || []).length,
        canvases: document.querySelectorAll('canvas').length,
        elementCount: document.querySelectorAll('*').length,
      };
    });
    report.dom = {
      ...bodyInfo,
      buttons: controls0.filter(c => c.kind === 'button' || c.kind === 'pressed-button' || c.kind === 'tab').map(c => ({ kind: c.kind, text: c.name, visible: c.visible, idx: c.idx })),
      ranges: controls0.filter(c => c.kind === 'range' || c.kind === 'role-slider').map(c => ({ kind: c.kind, text: c.name, min: c.min, max: c.max, step: c.step, value: c.value, visible: c.visible, idx: c.idx })),
      checkboxes: controls0.filter(c => ['checkbox', 'switch', 'role-checkbox', 'radio'].includes(c.kind)).map(c => ({ kind: c.kind, text: c.name, checked: c.checked, visible: c.visible, idx: c.idx })),
      selects: controls0.filter(c => c.kind === 'select').map(c => ({ kind: c.kind, text: c.name, value: c.value, options: c.options, visible: c.visible, idx: c.idx })),
      numbers: controls0.filter(c => c.kind === 'number').map(c => ({ kind: c.kind, text: c.name, value: c.value, min: c.min, max: c.max, visible: c.visible, idx: c.idx })),
      allControls: controls0.slice(0, 180),
    };
    report.runtime = runtime;

    const hudInitial = await extractHud('initial');

    // ---------- interaction battery ----------
    // 1) animation: snapshot canvas now, wait 1000ms, snapshot again
    const c0 = initialCanvasBuf || await canvasSnapBuf();
    const txt0 = await bodyText();
    await sleep(1000);
    const c1 = await canvasSnapBuf();
    const txt1 = await bodyText();
    report.interactions.animation = { canvasDiff: await diffSnaps(c0, c1), textChanged: txt0 !== txt1, hasCanvas: !!c0 };
    const hudRunning = await extractHud('running');

    // 2) start / play
    let startClick = { found: false };
    const startCtrl = await findClickable(RE.start, { exclude: RE.startExclude });
    if (startCtrl) {
      const cA = await canvasSnapBuf();
      const click = await clickMarked(startCtrl);
      await sleep(1000);
      const cB = await canvasSnapBuf();
      startClick = { found: true, ...click, canvasDiff: await diffSnaps(cA, cB) };
    }
    report.interactions.clickStart = startClick;

    // 3) pause / stop + paused stability
    let pauseFound = false;
    const pauseCtrl = await findClickable(RE.pause, { exclude: RE.pauseExclude });
    if (pauseCtrl) {
      pauseFound = true;
      const pauseClick = await clickMarked(pauseCtrl);
      await sleep(500);
      const p0 = await snap('02-paused');
      await sleep(700);
      const p1 = await snap('03-paused-later');
      report.interactions.pause = {
        found: true,
        ...pauseClick,
        pausedStableDiffMeanAbs: (await diffSnaps(p0.buf, p1.buf))?.meanAbs,
        pausedTextChanged: p0.bodyText !== p1.bodyText,
      };
      report.screenshots['02-paused'] = p0.info;
    } else {
      report.interactions.pause = { found: false };
    }
    const hudPaused = await extractHud('paused');

    // 4) RPM slider (0-8000), set to max target and verify HUD/text/value
    let rpmCtrl = null;
    {
      const controls = await collectControls();
      const candidates = controls.filter(c => c.clickable && !c.disabled && (c.kind === 'range' || c.kind === 'number'));
      let best = null, bestScore = -1e9;
      for (const c of candidates) {
        const txt = (c.name || '') + ' ' + (c.row || '');
        let s = 0;
        if (RE.rpm.test(txt)) s += 10;
        if (c.kind === 'range') s += 2;
        const mx = Number(c.max), mn = Number(c.min);
        if (Number.isFinite(mx)) {
          if (mx >= 6000 && mx <= 12000) s += 8;
          if (mx >= 5000 && mx <= 12000 && !/각도|angle|crank|크랭크/i.test(txt)) s += 2;
        }
        if (Number.isFinite(mn) && mn === 0) s += 1;
        if (/각도|angle|crank|크랭크/i.test(txt) && !/rpm|회전\s*수|회전\s*속도/i.test(txt)) s -= 8;
        if (s > bestScore) { bestScore = s; best = c; }
      }
      if (best && bestScore > 0) rpmCtrl = best;
    }
    let rpmSet = { ok: false, reason: 'no matching RPM control' };
    let rpmAfter = null;
    const hudAfterRpm = await extractHud('afterRpm');
    if (rpmCtrl) {
      const mn = Number.isFinite(Number(rpmCtrl.min)) ? Number(rpmCtrl.min) : 0;
      const mx = Number.isFinite(Number(rpmCtrl.max)) && Number(rpmCtrl.max) > 0 ? Number(rpmCtrl.max) : 8000;
      const target = Math.max(mn, Math.min(mx, 8000));
      const cBefore = await canvasSnapBuf();
      const set = await setMarkedValue(rpmCtrl, target);
      await sleep(400);
      const fresh = await collectControls();
      const afterCtrl = fresh.find(c => c.idx === rpmCtrl.idx) || fresh.find(c => (c.name || '') === (rpmCtrl.name || ''));
      const t = await bodyText();
      const targetRe = numberDisplayRe(target);
      rpmAfter = {
        hasTarget: targetRe.test(t),
        has8000: /(?<![\d.])8[,.\s]?000(?!\d)/.test(t),
        has800: /(?<![\d.])800(?!\d)/.test(t),
        valueAfter: afterCtrl ? afterCtrl.value : null,
        textSample: t.slice(0, 1500),
      };
      rpmSet = {
        ok: !!set.ok, index: rpmCtrl.idx, kind: rpmCtrl.kind,
        label: (rpmCtrl.name || rpmCtrl.row || '').slice(0, 160),
        min: rpmCtrl.min, max: rpmCtrl.max, before: rpmCtrl.value, target, set,
        valueApplied: !!(afterCtrl && String(afterCtrl.value) === String(target)),
        canvasDiff: await diffSnaps(cBefore, await canvasSnapBuf()),
      };
      report.screenshots['04-rpm-max'] = (await snap('04-rpm-max')).info;
    }
    report.interactions.rpm = { ...rpmSet, after: rpmAfter };

    // 5) crank angle direct control (0-720 deg), tested while paused so text is stable
    let crankSet = { ok: false, reason: 'no matching crank-angle control' };
    {
      const controls = await collectControls();
      const rangeCands = controls.filter(c => c.clickable && !c.disabled && c.kind === 'range' && RE.crank.test((c.name || '') + ' ' + (c.row || '')));
      const numberCands = controls.filter(c => c.clickable && !c.disabled && c.kind === 'number' && RE.crank.test((c.name || '') + ' ' + (c.row || '')));
      let best = null, bestScore = -1e9;
      for (const c of rangeCands) {
        const txt = (c.name || '') + ' ' + (c.row || '');
        let s = 0;
        if (/크랭크|crank/i.test(txt)) s += 10;
        if (/각도|angle|회전\s*각|위상/i.test(txt)) s += 5;
        const mx = Number(c.max);
        if (Number.isFinite(mx)) {
          if (mx >= 360 && mx <= 730) s += 8;
          if (mx >= 700 && mx <= 730) s += 3;
          if (mx > 1000) s -= 8;
        }
        if (/^\s*rpm\b/i.test(txt) || (/rpm/i.test(txt) && !/크랭크|crank|각도|angle/i.test(txt))) s -= 12;
        if (s > bestScore) { bestScore = s; best = c; }
      }
      let kind = 'range';
      if (!best && numberCands.length) {
        best = numberCands[0]; bestScore = 1; kind = 'number';
      }
      if (best && bestScore > 0) {
        const mn = Number.isFinite(Number(best.min)) ? Number(best.min) : 0;
        const mx = Number.isFinite(Number(best.max)) && Number(best.max) > 0 ? Number(best.max) : 720;
        const target = Math.max(mn, Math.min(mx, 360));
        const cBefore = await canvasSnapBuf();
        const set = await setMarkedValue(best, target);
        await sleep(400);
        const fresh = await collectControls();
        const afterCtrl = fresh.find(c => c.idx === best.idx) || fresh.find(c => (c.name || '') === (best.name || ''));
        const t = await bodyText();
        const shot = await snap('04-crank-angle');
        report.screenshots['04-crank-angle'] = shot.info;
        crankSet = {
          ok: !!set.ok, index: best.idx, kind, label: (best.name || best.row || '').slice(0, 160),
          min: best.min, max: best.max, before: best.value, target, set,
          valueApplied: !!(afterCtrl && String(afterCtrl.value) === String(target)),
          textHas360: /(?<![\d.])360(?:\.0+)?\s*(?:°|도)?(?![가-힣\d])/.test(t),
          canvasDiff: await diffSnaps(cBefore, await canvasSnapBuf()),
          textSample: t.slice(0, 1500),
        };
      }
    }
    report.interactions.crankAngle = crankSet;
    const hudAfterCrank = await extractHud('afterCrank');

    // 6) resume after pause (best effort; needed so later animation/visual diffs are live)
    let resumeClick = { found: false };
    if (pauseFound) {
      const resumeCtrl = await findClickable(RE.start, { exclude: RE.startExclude });
      if (resumeCtrl) {
        const cBefore = await canvasSnapBuf();
        const click = await clickMarked(resumeCtrl);
        await sleep(700);
        resumeClick = { found: true, ...click, canvasDiff: await diffSnaps(cBefore, await canvasSnapBuf()) };
      }
    }
    report.interactions.resume = resumeClick;
    if (resumeClick.found) {
      const animA = await canvasSnapBuf();
      await sleep(900);
      const animB = await canvasSnapBuf();
      report.interactions.resumedAnimation = { canvasDiff: await diffSnaps(animA, animB) };
    }

    // 7) slow-motion options (0.1 / 0.25 / 0.5 / 1x) + select/click test
    {
      const controls = await collectControls();
      const body = await bodyText();
      const optionTexts = controls.flatMap(c => (c.options || []).map(o => o.text + ' ' + o.value));
      const labelTexts = controls.map(c => c.name).filter(Boolean);
      const slowText = [body, optionTexts.join(' '), labelTexts.join(' ')].join(' \n ');
      const has01 = /(?:^|[^\d.])0\.1\s*(?:x|×|배)/i.test(slowText) || (/1\s*\/\s*10/.test(slowText) && /슬로|slow|배속|속도/i.test(slowText));
      const has025 = /(?:^|[^\d.])0\.25\s*(?:x|×|배)/i.test(slowText) || (/1\s*\/\s*4/.test(slowText) && /슬로|slow|배속|속도/i.test(slowText));
      const has05 = /(?:^|[^\d.])0\.5\s*(?:x|×|배)/i.test(slowText) || (/1\s*\/\s*2/.test(slowText) && /슬로|slow|배속|속도/i.test(slowText));
      const has1x = /(?:^|[^\d.])1(?:\.0+)?\s*(?:x|×|배)(?![\d])/i.test(slowText);
      let test = { tested: false };
      // Prefer a select/button group that carries slow-motion options
      const slowSelect = controls.find(c => c.clickable && c.kind === 'select' && (c.options || []).some(o => /(?:^|[^\d.])0\.25\s*(?:x|×|배)/i.test(o.text)) && /(?:슬로|slow|속도|배속|0\.1|0\.25)/i.test(c.name + ' ' + (c.options || []).map(o => o.text).join(' ')));
      if (slowSelect) {
        const opt = (slowSelect.options || []).find(o => /(?:^|[^\d.])0\.25\s*(?:x|×|배)/i.test(o.text)) || (slowSelect.options || []).find(o => /(?:^|[^\d.])0\.1\s*(?:x|×|배)/i.test(o.text));
        if (opt) {
          const set = await setMarkedValue(slowSelect, opt.value);
          await sleep(350);
          test = { tested: true, kind: 'select', label: (slowSelect.name || '').slice(0, 140), option: opt.text, set };
        }
      } else {
        const slowBtn = (await findClickable(/(?:^|[^\d.])0\.25\s*(?:x|×|배)/i)) || (await findClickable(/(?:^|[^\d.])0\.1\s*(?:x|×|배)/i));
        if (slowBtn) {
          const click = await clickMarked(slowBtn);
          await sleep(350);
          test = { tested: true, kind: 'button', label: (slowBtn.name || '').slice(0, 140), click };
        }
      }
      // restore 1x best effort
      if (test.tested && test.kind === 'select') {
        const fresh = await collectControls();
        const sel = fresh.find(c => c.kind === 'select' && (c.options || []).some(o => /(?:^|[^\d.])1(?:\.0+)?\s*(?:x|×|배)(?![\d])/i.test(o.text)));
        const one = sel && (sel.options || []).find(o => /(?:^|[^\d.])1(?:\.0+)?\s*(?:x|×|배)(?![\d])/i.test(o.text));
        if (one) await setMarkedValue(sel, one.value);
      }
      report.interactions.slowMotion = { has01, has025, has05, has1x, all: has01 && has025 && has05 && has1x, test, textSample: slowText.slice(0, 600) };
    }

    // pause again before visual-only feature/toggle/camera tests so diffs are not polluted by engine animation
    {
      const pCtrl = await findClickable(RE.pause, { exclude: RE.pauseExclude });
      if (pCtrl) {
        const pClick = await clickMarked(pCtrl);
        await sleep(500);
        report.interactions.pauseBeforeVisuals = { ...pClick };
      } else {
        report.interactions.pauseBeforeVisuals = { found: false };
      }
    }

    // 8) named feature toggles: exploded / x-ray / section (click, screenshot, restore)
    async function testNamedToggle(name, re, waitMs, restoreRe) {
      const ctrl = await findClickable(re, { kinds: ['button', 'pressed-button', 'tab', 'link', 'switch', 'checkbox', 'role-checkbox'] });
      if (!ctrl) return { found: false };
      const before = await canvasSnapBuf();
      const beforeText = await bodyText();
      const click = await clickMarked(ctrl);
      if (!click.clicked) return { found: true, click };
      await sleep(waitMs);
      const afterShot = await snap(`05-${name}`);
      const after = await canvasSnapBuf();
      report.screenshots[`05-${name}`] = afterShot.info;
      const diff = await diffSnaps(before, after);
      let restore = null;
      const ctrl2 = (await findClickable(restoreRe || re)) || (await findClickable(re));
      if (ctrl2) {
        restore = await clickMarked(ctrl2);
        await sleep(Math.min(waitMs, 900));
      }
      return {
        found: true, click, kind: ctrl.kind, label: (ctrl.name || '').slice(0, 140),
        canvasDiff: diff, textChanged: beforeText !== afterShot.bodyText, restore,
      };
    }
    report.interactions.exploded = await testNamedToggle('exploded', RE.exploded, 1600, RE.explodedRestore);
    report.interactions.xray = await testNamedToggle('xray', RE.xray, 900);
    report.interactions.section = await testNamedToggle('section', RE.section, 900);

    // 9) component visibility toggles (checkboxes, switches, aria-pressed buttons)
    {
      const controls = await collectControls();
      const candidates = [];
      const seen = new Set();
      for (const c of controls) {
        if (!c.clickable || c.disabled) continue;
        if (!['checkbox', 'switch', 'role-checkbox', 'pressed-button', 'button'].includes(c.kind)) continue;
        const nm = c.name || '';
        if (!RE.component.test(nm)) continue;
        if (c.kind === 'button' && /분해|x\s*-?\s*ray|절개|단면|스크린샷|녹화|사운드|소리|자동|회전|시작|정지|카메라|각도|angle|rpm/i.test(nm)) continue;
        const key = (nm || c.row || '').replace(/\s+/g, ' ').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        candidates.push(c);
      }
      const clicks = [];
      for (const c of candidates.slice(0, 10)) {
        const before = await canvasSnapBuf();
        const click = await clickMarked(c);
        await sleep(450);
        const after = await canvasSnapBuf();
        const fresh = await collectControls();
        const c2 = fresh.find(x => (x.name || '') === (c.name || '') && x.kind === c.kind) || fresh.find(x => x.idx === c.idx);
        const stateChanged = !!(c2 && (c2.checked !== c.checked || c2.pressed !== c.pressed || c2.checkedAttr !== c.checkedAttr || c2.row !== c.row || c2.value !== c.value));
        clicks.push({
          i: c.idx, kind: c.kind, label: (c.name || '').slice(0, 160), click,
          before: { checked: c.checked, pressed: c.pressed, checkedAttr: c.checkedAttr },
          after: c2 ? { checked: c2.checked, pressed: c2.pressed, checkedAttr: c2.checkedAttr } : null,
          stateChanged, diff: await diffSnaps(before, after),
        });
        if (c2) { await clickMarked(c2); await sleep(200); }
      }
      report.interactions.checkboxes = {
        count: candidates.length,
        candidates: candidates.map(c => ({ idx: c.idx, kind: c.kind, label: (c.name || '').slice(0, 140) })),
        clicks,
      };
    }

    // 10) cylinder focus
    {
      const discover = async () => {
        const controls = await collectControls();
        const clickable = controls.filter(c => c.clickable && !c.disabled);
        const out = { modeButton: null, select: null, cylinderButtons: [] };
        out.modeButton = clickable.find(c => ['button', 'pressed-button', 'tab', 'switch'].includes(c.kind) && RE.focus.test(c.name || '')) || null;
        for (const s of clickable.filter(c => c.kind === 'select')) {
          const opts = s.options || [];
          const numericOpts = opts.filter(o => /^(?:실린더\s*)?(?:#|C)?[1-8](?:\s*번)?$/i.test(o.text.trim()));
          const txt = (s.name || '') + ' ' + opts.map(o => o.text).join(' ');
          if (numericOpts.length >= 3 && (RE.focus.test(s.name || '') || /(?:실린더|cylinder)/i.test(txt))) { out.select = s; break; }
        }
        for (const c of clickable) {
          if (!['button', 'pressed-button', 'tab'].includes(c.kind)) continue;
          const nm = (c.name || '').trim();
          const isNum = /^(?:실린더\s*)?(?:#|C)?[1-8](?:\s*번)?$/i.test(nm);
          const isCyl = /(?:실린더|cylinder)\s*(?:#|C)?[1-8]/i.test(nm);
          if (!isNum && !isCyl) continue;
          const ctx = ((c.row || '') + ' ' + (c.context || '')).slice(0, 500);
          if (RE.focus.test(ctx) || /실린더\s*(?:선택|번호)|cylinder\s*(?:select|number|focus)/i.test(ctx)) out.cylinderButtons.push(c);
        }
        out.found = !!(out.modeButton || out.select || out.cylinderButtons.length);
        return out;
      };
      const disc = await discover();
      if (!disc.found) {
        report.interactions.cylinderFocus = { found: false };
      } else {
        const before = await canvasSnapBuf();
        const beforeText = await bodyText();
        const actions = [];
        if (disc.select) {
          const opts = disc.select.options || [];
          const opt = opts.find(o => /^(?:실린더\s*)?(?:#|C)?2(?:\s*번)?$/i.test(o.text.trim())) || opts.find((o, i) => i > 0) || opts[0];
          if (opt) {
            const set = await setMarkedValue(disc.select, opt.value);
            actions.push({ kind: 'select', label: (disc.select.name || '').slice(0, 140), option: opt.text, set });
            await sleep(900);
          }
        } else if (disc.modeButton) {
          const click = await clickMarked(disc.modeButton);
          actions.push({ kind: 'button', label: (disc.modeButton.name || '').slice(0, 140), click });
          await sleep(700);
          const disc2 = await discover();
          const btns = disc2.cylinderButtons.length ? disc2.cylinderButtons : disc.cylinderButtons;
          if (btns.length) {
            const target = btns.find(b => /(?:^|\D)2(?:\D|$)/.test(b.name || '')) || btns[1] || btns[0];
            const c2 = await collectControls();
            const fresh = c2.find(x => (x.name || '') === (target.name || '') && x.clickable) || c2.find(x => x.idx === target.idx);
            if (fresh) {
              const click2 = await clickMarked(fresh);
              actions.push({ kind: 'button', label: (fresh.name || '').slice(0, 140), click: click2 });
              await sleep(900);
            }
          }
        } else if (disc.cylinderButtons.length) {
          const btn = disc.cylinderButtons.find(b => /(?:^|\D)2(?:\D|$)/.test(b.name || '')) || disc.cylinderButtons[1] || disc.cylinderButtons[0];
          const click = await clickMarked(btn);
          actions.push({ kind: 'button', label: (btn.name || '').slice(0, 140), click });
          await sleep(900);
        }
        const shot = await snap('05-cylinder-focus');
        report.screenshots['05-cylinder-focus'] = shot.info;
        report.interactions.cylinderFocus = {
          found: true,
          available: {
            modeButton: disc.modeButton ? (disc.modeButton.name || '').slice(0, 120) : null,
            select: disc.select ? (disc.select.name || '').slice(0, 120) : null,
            cylinderButtons: disc.cylinderButtons.map(b => (b.name || '').slice(0, 40)).slice(0, 10),
          },
          actions,
          canvasDiff: await diffSnaps(before, await canvasSnapBuf()),
          textChanged: beforeText !== await bodyText(),
        };
      }
    }

    // 11) camera presets
    {
      const presetsFound = [];
      const seenP = new Set();
      const addPreset = (label) => {
        const l = String(label || '').replace(/\s+/g, ' ').trim();
        if (!l || seenP.has(l)) return;
        seenP.add(l); presetsFound.push(l.slice(0, 100));
      };
      const inv = await collectControls();
      for (const c of inv) {
        if (!c.clickable || c.disabled) continue;
        if (c.kind === 'select') {
          for (const o of c.options || []) {
            const lab = (o.text || '').trim();
            const probe = lab + ' ' + (o.value || '');
            if (RE.camera.test(probe) && !RE.cameraExclude.test(lab)) addPreset(lab);
          }
        } else if (['button', 'pressed-button', 'tab', 'link'].includes(c.kind)) {
          const nm = c.name || '';
          if (nm && RE.camera.test(nm) && !RE.cameraExclude.test(nm)) addPreset(nm);
        }
      }
      const tested = [];
      const testedKeys = new Set();
      for (let k = 0; k < 4; k++) {
        const fresh = await collectControls();
        let ctrl = null, option = null;
        for (const c of fresh) {
          if (!c.clickable || c.disabled) continue;
          if (c.kind === 'select') {
            for (const o of c.options || []) {
              const lab = (o.text || '').trim();
              const probe = lab + ' ' + (o.value || '');
              const key = 'opt:' + o.text + ':' + o.value;
              if (RE.camera.test(probe) && !RE.cameraExclude.test(lab) && !testedKeys.has(key)) { ctrl = c; option = o; break; }
            }
          } else if (['button', 'pressed-button', 'tab', 'link'].includes(c.kind)) {
            const nm = c.name || '';
            const key = 'btn:' + nm;
            if (nm && RE.camera.test(nm) && !RE.cameraExclude.test(nm) && !testedKeys.has(key)) { ctrl = c; break; }
          }
          if (ctrl) break;
        }
        if (!ctrl) break;
        const before = await canvasSnapBuf();
        let action;
        if (option) {
          testedKeys.add('opt:' + option.text + ':' + option.value);
          action = await setMarkedValue(ctrl, option.value);
          action = { ...action, option: option.text };
        } else {
          testedKeys.add('btn:' + (ctrl.name || ''));
          action = await clickMarked(ctrl);
        }
        await sleep(950);
        tested.push({
          label: option ? (option.text || '').slice(0, 80) : (ctrl.name || '').slice(0, 100),
          kind: option ? 'select-option' : ctrl.kind,
          action,
          canvasDiff: await diffSnaps(before, await canvasSnapBuf()),
        });
      }
      report.interactions.cameraPresets = { foundCount: presetsFound.length, presets: presetsFound.slice(0, 20), tested };
    }

    // 12) optional features inventory (+ auto-rotate click test)
    {
      const controls = await collectControls();
      const body = await bodyText();
      const findCtrls = (re) => {
        const seen = new Set(); const out = [];
        for (const c of controls) {
          const nm = (c.name || '').trim();
          if (!nm || !re.test(nm)) continue;
          if (seen.has(nm)) continue;
          seen.add(nm);
          out.push({ idx: c.idx, kind: c.kind, visible: c.visible, label: nm.slice(0, 140) });
        }
        return out;
      };
      const sound = findCtrls(RE.sound);
      const recording = findCtrls(RE.record);
      const screenshot = findCtrls(RE.screenshot);
      const autoRotate = findCtrls(RE.autoRotate);
      let autoRotateTest = { tested: false };
      const arCtrl = await findClickable(RE.autoRotate, { kinds: ['button', 'pressed-button', 'switch', 'checkbox', 'role-checkbox', 'tab'] });
      if (arCtrl) {
        const before = await canvasSnapBuf();
        const click = await clickMarked(arCtrl);
        await sleep(1400);
        const after = await canvasSnapBuf();
        const restore = await findClickable(RE.autoRotate, { kinds: ['button', 'pressed-button', 'switch', 'checkbox', 'role-checkbox', 'tab'] });
        let restored = null;
        if (restore) { restored = await clickMarked(restore); await sleep(250); }
        autoRotateTest = { tested: true, click, canvasDiff: await diffSnaps(before, after), restored };
      }
      report.interactions.optionalFeatures = {
        sound: { controls: sound, bodyMention: RE.sound.test(body), found: sound.length > 0 },
        recording: { controls: recording, bodyMention: RE.record.test(body), found: recording.length > 0 },
        screenshot: { controls: screenshot, bodyMention: RE.screenshot.test(body), found: screenshot.length > 0 },
        autoRotate: { controls: autoRotate, bodyMention: RE.autoRotate.test(body), found: autoRotate.length > 0, test: autoRotateTest },
      };
    }

    // 13) extra range sliders (e.g. block transparency) — pick one not RPM/crank
    {
      const rangeInfo = await page.locator('input[type="range"]').evaluateAll(els => els.map((e, i) => ({
        i, min: e.min, max: e.max, value: e.value,
        label: ((e.getAttribute('aria-label') || '') + ' ' + (e.title || '') + ' ' + (e.id || '') + ' ' + ((e.labels ? Array.from(e.labels).map(l => l.innerText).join(' ') : '')) + ' ' + ((e.closest('label, .control, .field, .row, div')?.innerText) || '').slice(0, 120)).trim().slice(0, 200),
      }))).catch(() => []);
      report.rangeInputs = rangeInfo;
      const extraRange = rangeInfo.find(r => !/rpm|회전|회전수|speed|크랭크|crank|angle|각도/i.test(r.label));
      if (extraRange) {
        const before = await canvasSnapBuf();
        const el = page.locator('input[type="range"]').nth(extraRange.i);
        const mn = extraRange.min === '' ? 0 : Number(extraRange.min);
        const mx = extraRange.max === '' ? 1 : Number(extraRange.max);
        const target = Number.isFinite(mn) && Number.isFinite(mx) ? mn + (mx - mn) * 0.5 : 0.5;
        try {
          await el.evaluate((e, v) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(e, String(v));
            e.dispatchEvent(new Event('input', { bubbles: true }));
            e.dispatchEvent(new Event('change', { bubbles: true }));
          }, target);
        } catch {}
        await sleep(600);
        report.interactions.extraRange = { ...extraRange, target, diff: await diffSnaps(before, await canvasSnapBuf()) };
      }
    }

    // 14) final screenshot + final HUD sample
    const hudFinal = await extractHud('final');
    const sFinal = await snap('06-final');
    report.screenshots['06-final'] = sFinal.info;
    report.runtime = runtime;
    report.finalCanvasDiffFromInitial = await diffSnaps(s0.buf, sFinal.buf);

    // HUD aggregate + live-update evidence
    const hudSamples = [hudInitial, hudRunning, hudPaused, hudAfterRpm, hudAfterCrank, hudFinal].filter(Boolean);
    const anyHud = (pred) => hudSamples.some(pred);
    const sigs = hudSamples.map(hudSignature);
    const distinctSigs = new Set(sigs.filter(Boolean));
    const hudSummary = {
      rpm: anyHud(h => h.rpm?.label && h.rpm?.values?.length > 0),
      crank_angle: anyHud(h => h.crankAngle?.label && h.crankAngle?.values?.length > 0),
      camshaft_angle: anyHud(h => h.camshaftAngle?.label && h.camshaftAngle?.values?.length > 0),
      firing_cylinder: anyHud(h => h.firingCylinder?.label && h.firingCylinder?.values?.length > 0),
      firing_order: anyHud(h => !!h.firingOrder?.canonical),
      stroke_states: anyHud(h => (h.strokes?.perCylinderEls || 0) >= 4 || (h.strokes?.distinct === 4 && (h.strokes?.totalMentions || 0) >= 8)),
      piston_position: anyHud(h => h.pistonPosition?.label && (h.pistonPosition?.value != null || h.pistonPosition?.hasMm)),
      piston_velocity: anyHud(h => h.pistonVelocity?.label && (h.pistonVelocity?.value != null || h.pistonVelocity?.hasUnit)),
      fps: anyHud(h => h.fps?.label && h.fps?.values?.length > 0),
      diagram_8: anyHud(h => !!h.diagram?.detected),
      live_update: distinctSigs.size >= 2 || report.interactions.animation?.textChanged === true,
      sampleCount: hudSamples.length,
      distinctSignatures: distinctSigs.size,
    };
    report.hudSummary = hudSummary;

    await context.close();
  } catch (e) {
    report.error = String(e && e.stack || e);
  } finally {
    try { if (browser) await browser.close(); } catch {}
    if (serverProc && serverProc.pid) {
      try {
        if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
        else serverProc.kill('SIGTERM');
      } catch {}
    }
  }

  // ---------- checks ----------
  const c = report.checks;
  const ev = report.source || {};
  const rt = report.runtime;
  const inter = report.interactions || {};
  c.build_ok = report.build && report.build.exit === 0;
  c.typecheck_ok = report.typecheck && report.typecheck.exit === 0;
  c.project_tests_pass = report.tests && !report.tests.skipped ? report.tests.exit === 0 : null;
  c.serve_ok = !!(report.serve && report.serve.up === true);
  c.no_runtime_errors = !!rt && rt.pageErrors.length === 0 && rt.consoleErrors.length === 0;
  c.no_page_errors = !!rt && rt.pageErrors.length === 0;
  c.no_console_errors = !!rt && rt.consoleErrors.length === 0;
  const initialShot = report.screenshots['01-initial'];
  c.canvas_present = (report.ui?.canvasCount || 0) > 0;
  const cInfo = report.ui?.canvasInfo;
  const nonblankSource = cInfo || initialShot;
  c.canvas_nonblank = !!nonblankSource && nonblankSource.std > 2 && nonblankSource.colors > 20;
  c.canvas_webgl = report.ui?.glInfo?.hasContext === true;
  c.canvas_size_ok = !!(report.ui?.glInfo && report.ui.glInfo.width >= 300 && report.ui.glInfo.height >= 200);
  c.screenshots_valid = Object.keys(report.screenshots || {}).length >= 3 && Object.values(report.screenshots || {}).every(s => s && !s.error && s.width > 0 && s.height > 0);
  c.korean_ui = !!report.dom && report.dom.koreanChars >= 20;
  c.animation_changes = !!(inter.animation?.canvasDiff?.meanAbs > 0.05 || inter.animation?.textChanged ||
    inter.resumedAnimation?.canvasDiff?.meanAbs > 0.05 || inter.resume?.canvasDiff?.meanAbs > 0.05);
  c.rpm_control = !!(inter.rpm?.ok && (inter.rpm.after?.hasTarget || inter.rpm.after?.has8000 || inter.rpm.after?.has800 || inter.rpm.valueApplied));
  const crank = inter.crankAngle;
  c.crank_control = !!(crank?.ok && (crank.valueApplied || crank.textHas360 || (crank.canvasDiff && crank.canvasDiff.meanAbs > 0.01)));
  c.slow_motion_controls = !!(inter.slowMotion && (inter.slowMotion.has01 || inter.slowMotion.has025));
  c.slow_motion_complete = !!(inter.slowMotion && inter.slowMotion.has01 && inter.slowMotion.has025 && inter.slowMotion.has05 && inter.slowMotion.has1x);
  const visClicks = inter.checkboxes?.clicks || [];
  c.visibility_toggles_found = (inter.checkboxes?.count || 0) > 0;
  c.visibility_toggle_changes = visClicks.some(x => (x.diff && x.diff.meanAbs > 0.02) || x.stateChanged);
  c.visibility_toggle_state_changes = visClicks.some(x => x.stateChanged);
  c.exploded_control = !!(inter.exploded?.found);
  c.exploded_changes = !!(inter.exploded?.canvasDiff?.meanAbs > 0.02);
  c.xray_control = !!(inter.xray?.found);
  c.xray_changes = !!(inter.xray?.canvasDiff?.meanAbs > 0.02);
  c.section_control = !!(inter.section?.found);
  c.section_changes = !!(inter.section?.canvasDiff?.meanAbs > 0.02);
  c.cylinder_focus_control = !!(inter.cylinderFocus?.found);
  c.cylinder_focus_changes = !!(inter.cylinderFocus?.found && ((inter.cylinderFocus.canvasDiff?.meanAbs > 0.01) || inter.cylinderFocus.textChanged || (inter.cylinderFocus.actions || []).some(a => a.set?.ok || a.click?.clicked)));
  c.camera_presets_discovered = (inter.cameraPresets?.foundCount || 0) >= 3;
  c.camera_presets_work = (inter.cameraPresets?.tested || []).some(t => t.canvasDiff && t.canvasDiff.meanAbs > 0.005);
  const hs = report.hudSummary || {};
  c.hud_rpm = !!hs.rpm;
  c.hud_crank_angle = !!hs.crank_angle;
  c.hud_camshaft_angle = !!hs.camshaft_angle;
  c.hud_firing_cylinder = !!hs.firing_cylinder;
  c.hud_firing_order = !!hs.firing_order;
  c.hud_stroke_states = !!hs.stroke_states;
  c.hud_piston_position = !!hs.piston_position;
  c.hud_piston_velocity = !!hs.piston_velocity;
  c.hud_fps = !!hs.fps;
  c.cylinder_diagram_8 = !!hs.diagram_8;
  c.hud_live_update = !!hs.live_update;
  const opt = inter.optionalFeatures || {};
  c.optional_sound_control = !!opt.sound?.found;
  c.optional_recording_control = !!opt.recording?.found;
  c.optional_screenshot_control = !!opt.screenshot?.found;
  c.optional_auto_rotate_control = !!opt.autoRotate?.found;
  c.optional_auto_rotate_changes = !!(opt.autoRotate?.test?.canvasDiff?.meanAbs > 0.005);
  c.source_architecture = !!(ev.has_src && ev.src_file_count >= 4);
  c.source_kinematics = !!(ev.sqrt_slider_crank && ev.cycle_720);
  c.source_cam_half_speed = !!ev.cam_half_speed;
  c.source_stroke_cycle = !!ev.strokes_evidence;
  c.source_valve_system = !!ev.valve_evidence;
  c.source_section_clipping = !!ev.section_clipping;
  c.source_kinematics_variables = (ev.spec_variables_found || []).length >= 4;
  c.firing_order_evidence = !!(ev.firing_order_pattern || hs.firing_order);
  c.source_optional_features = {
    audio: !!ev.audio, screenshot: !!ev.screenshot, recorder: !!ev.recorder, auto_rotate: !!ev.auto_rotate,
  };

  report.finished = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'grade.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ outDir, checks: report.checks, error: report.error || null }, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
