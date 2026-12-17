import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);

const canvas = await page.$('canvas');
const hud = await page.$('.engine-hud');
const controls = await page.$('.control-panel');

// 엔진 시작 확인
await page.evaluate(() => {
  const s = window.__sim;
  if (s) { s.state.setRunning(true); s.state.setRpm(4000); }
});
await page.waitForTimeout(800);
const state = await page.evaluate(() => {
  const s = window.__sim;
  return s ? { rpm: s.state.rpm, crank: Math.round(s.state.crankAngle), cam: Math.round(s.state.getCamshaftAngle()) } : null;
});

console.log('PREVIEW canvas:', canvas ? 'OK' : 'MISSING');
console.log('PREVIEW hud:', hud ? 'OK' : 'MISSING', '| controls:', controls ? 'OK' : 'MISSING');
console.log('PREVIEW engine state:', JSON.stringify(state));
console.log('PREVIEW errors:', errs.length ? errs.join('|') : 'NONE');

await browser.close();