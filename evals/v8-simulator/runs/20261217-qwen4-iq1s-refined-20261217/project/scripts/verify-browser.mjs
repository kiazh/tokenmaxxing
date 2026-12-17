import puppeteer from "puppeteer-core";
import { createWriteStream } from "fs";
import path from "path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL = "http://127.0.0.1:5173/";
const SHOT_DIR = "shots";

/**
 * Browser verification: loads the app, captures console/page errors, checks
 * that WebGL renders, exercises the controls, and captures screenshots from
 * multiple camera angles.
 */
async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--use-gl=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--disable-gpu-sandbox",
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    const status = res.status();
    if (status >= 400) badResponses.push(`${status} ${res.url()}`);
  });

  console.log(`Loading ${URL} ...`);
  await page.goto(URL, { waitUntil: "networkidle0" });

  // Wait for the canvas to appear and WebGL to initialize.
  await page.waitForSelector("#canvas-container canvas", { timeout: 15000 });
  const webgl = await page.evaluate(() => {
    const canvas = document.querySelector("#canvas-container canvas");
    if (!canvas) return { ok: false, reason: "no canvas" };
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return { ok: false, reason: "no webgl context" };
    return { ok: true, version: gl instanceof WebGL2RenderingContext ? "webgl2" : "webgl" };
  });
  console.log("WebGL:", JSON.stringify(webgl));

  // Exercise the controls: start the engine, set RPM, run a few seconds.
  await page.click("#btn-start-stop");
  await page.evaluate(() => {
    const s = document.getElementById("rpm-slider");
    s.value = "3000";
    s.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 1500));

  // Capture the running state.
  const hudText = await page.evaluate(() => {
    const rows = document.querySelectorAll("#hud-live .hud-row .v");
    return Array.from(rows).map((r) => r.textContent);
  });
  console.log("HUD values:", JSON.stringify(hudText));

  // Screenshot: full engine view.
  await page.screenshot({ path: path.join(SHOT_DIR, "01-full.png"), fullPage: false });

  // Cycle through camera views and screenshot each.
  const viewButtons = await page.$$("#camera-views .camera-view-btn");
  for (let i = 0; i < viewButtons.length; i++) {
    await viewButtons[i].click();
    await new Promise((r) => setTimeout(r, 1400)); // let the transition finish
    await page.screenshot({ path: path.join(SHOT_DIR, `view-${i + 1}.png`) });
  }

  // Test exploded view.
  await page.click("#btn-explode");
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: path.join(SHOT_DIR, "exploded.png") });

  // Test X-ray.
  await page.click("#btn-xray");
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SHOT_DIR, "xray.png") });

  // Test section mode (longitudinal cut).
  await page.evaluate(() => {
    const s = document.getElementById("section-mode");
    s.value = "longitudinal";
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 500));

  // Test cylinder focus (select #4).
  await page.evaluate(() => {
    const s = document.getElementById("focus-cyl");
    s.value = "4";
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 800));

  // Test educational mode (select #6).
  await page.evaluate(() => {
    const s = document.getElementById("edu-cyl");
    s.value = "6";
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 400));

  // Test step-by-step disassembly animation.
  await page.click("#btn-disassemble");
  await new Promise((r) => setTimeout(r, 2500));

  // Restore: reassemble.
  await page.click("#btn-reassemble");
  await new Promise((r) => setTimeout(r, 2500));

  await browser.close();

  console.log("\n=== Bad HTTP responses ===");
  if (badResponses.length === 0) console.log("(none)");
  else badResponses.forEach((r) => console.log(r));

  console.log("\n=== Console errors ===");
  if (consoleErrors.length === 0) console.log("(none)");
  else consoleErrors.forEach((e) => console.log("ERR:", e));

  console.log("\n=== Page errors ===");
  if (pageErrors.length === 0) console.log("(none)");
  else pageErrors.forEach((e) => console.log("PAGEERR:", e));

  const ok = webgl.ok && consoleErrors.length === 0 && pageErrors.length === 0;
  console.log(`\nRESULT: ${ok ? "PASS" : "FAIL"}`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});