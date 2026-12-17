import puppeteer from "puppeteer-core";
import { createRequire } from "module";
import { writeFileSync, mkdirSync } from "fs";

const require = createRequire(import.meta.url);
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const SHOT_DIR = "screenshots";
mkdirSync(SHOT_DIR, { recursive: true });

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--enable-unsafe-swiftshader",
      "--use-gl=swiftshader",
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

  const consoleMsgs = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on("console", (msg) => {
    const type = msg.type();
    consoleMsgs.push(`[${type}] ${msg.text()}`);
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    const status = res.status();
    if (status >= 400) {
      failedRequests.push(`${res.url()} -> ${status}`);
    }
  });

  console.log("Navigating to http://localhost:5173 ...");
  await page.goto("http://localhost:5173", { waitUntil: "networkidle0", timeout: 60000 });

  // Give the app time to initialize and run a few frames
  await new Promise((r) => setTimeout(r, 2500));

  // Check that the canvas and UI exist
  const checks = await page.evaluate(() => {
    const canvas = document.querySelector("#viewport canvas");
    const hudPanel = document.getElementById("hud-panel");
    const controlPanel = document.getElementById("control-panel");
    const cylDiagram = document.getElementById("cylinder-diagram");
    return {
      hasCanvas: !!canvas,
      canvasSize: canvas ? `${canvas.width}x${canvas.height}` : "none",
      hasHud: !!hudPanel,
      hasControl: !!controlPanel,
      cylCells: cylDiagram ? cylDiagram.querySelectorAll(".cyl-cell").length : 0,
    };
  });

  console.log("UI checks:", JSON.stringify(checks, null, 2));

  // Capture default (full) view
  await page.screenshot({ path: `${SHOT_DIR}/01-full-engine.png`, fullPage: false });
  console.log("Screenshot: 01-full-engine.png");

  // Cycle through camera views and capture each
  const views = ["front", "side", "top", "crankshaft"];
  for (const view of views) {
    const btn = await page.$(`[data-view="${view}"]`);
    if (btn) {
      await btn.click();
      await new Promise((r) => setTimeout(r, 1600)); // let transition finish
      await page.screenshot({ path: `${SHOT_DIR}/02-${view}.png`, fullPage: false });
      console.log(`Screenshot: 02-${view}.png`);
    }
  }

  // Test exploded view
  const explodedBtn = await page.$("#btn-exploded");
  if (explodedBtn) {
    await explodedBtn.click();
    await new Promise((r) => setTimeout(r, 2000));
    await page.screenshot({ path: `${SHOT_DIR}/03-exploded.png`, fullPage: false });
    console.log("Screenshot: 03-exploded.png");
    await explodedBtn.click(); // reassemble
    await new Promise((r) => setTimeout(r, 2000));
  }

  // Test X-ray mode
  const xrayBtn = await page.$("#btn-xray");
  if (xrayBtn) {
    await xrayBtn.click();
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: `${SHOT_DIR}/04-xray.png`, fullPage: false });
    console.log("Screenshot: 04-xray.png");
    await xrayBtn.click();
  }

  // Test section view
  const sectionBtn = await page.$("#btn-section");
  if (sectionBtn) {
    await sectionBtn.click();
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: `${SHOT_DIR}/05-section.png`, fullPage: false });
    console.log("Screenshot: 05-section.png");
    await sectionBtn.click();
  }

  // Test cylinder focus (select cylinder 3) via evaluate for reliability
  const focusSelect = await page.$("#cyl-focus-select");
  if (focusSelect) {
    await focusSelect.evaluate((el) => {
      el.value = "3";
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await new Promise((r) => setTimeout(r, 1600));
    await page.screenshot({ path: `${SHOT_DIR}/06-cyl-focus.png`, fullPage: false });
    console.log("Screenshot: 06-cyl-focus.png");
  }

  await browser.close();

  // Summary
  console.log("\n=== VERIFICATION SUMMARY ===");
  console.log(`Console messages: ${consoleMsgs.length}`);
  const errors = consoleMsgs.filter((m) => m.startsWith("[error]"));
  const warnings = consoleMsgs.filter((m) => m.startsWith("[warning]"));
  console.log(`  errors:   ${errors.length}`);
  console.log(`  warnings: ${warnings.length}`);
  if (errors.length > 0) {
    console.log("ERRORS:");
    errors.forEach((e) => console.log("  " + e));
  }
  console.log(`Page errors (uncaught): ${pageErrors.length}`);
  pageErrors.forEach((e) => console.log("  " + e));
  console.log(`Failed requests (4xx/5xx): ${failedRequests.length}`);
  failedRequests.forEach((r) => console.log("  " + r));

  const ok = errors.length === 0 && pageErrors.length === 0;
  console.log(ok ? "\nRESULT: PASS (no runtime errors)" : "\nRESULT: FAIL (runtime errors detected)");
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("Script failed:", err);
  process.exit(2);
});