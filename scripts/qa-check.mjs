// The QA gate: loads a page in four ways and fails on the faults a person would see first.
//   npm run qa -- <name>              build the site, serve it on a free port, check it
//   npm run qa -- <name> --no-build   check the build that is already there
//   node scripts/qa-check.mjs --url <url> --out <folder>   check any address
//
// Four passes: desktop 1440x900 and iPhone 13, each with motion on and with reduced motion.
// Each pass scrolls the whole page in steps. A pass fails on:
//   - an uncaught error in the page,
//   - more than 2px of sideways overflow,
//   - with reduced motion: an h1, h2 or [data-final] element that is hidden.
// Console errors and failed requests are written down but do not fail it.
// Output: one full-page screenshot per pass and report.json. Exit code 1 on failure.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { buildDir, cleanEnv, killTree, root, siteDir, validName, writeJson } from "./lib.mjs";

const MAX_OVERFLOW = 2;

/* Runs in the page. Lists the headings and [data-final] elements a visitor cannot see. */
function findHidden() {
  const clipped = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const clip = getComputedStyle(node).clipPath;
      if (clip.startsWith("inset(") && /(^|[\s(])100%/.test(clip)) return true;
    }
    return false;
  };
  const out = [];
  for (const el of document.querySelectorAll("h1, h2, [data-final]")) {
    const rect = el.getBoundingClientRect();
    const shown = el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
    let why = "";
    if (!shown) why = "display, visibility or opacity hides it";
    else if (rect.width === 0 || rect.height === 0) why = "it has no size";
    else if (clipped(el)) why = "a clip-path covers it";
    if (why) {
      const owner = el.closest("[data-block]");
      out.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 80), why, block: owner ? owner.dataset.block : "page" });
    }
  }
  return out;
}

/* Runs in the page. The innermost elements that stick out past the side of the page. */
function findWide(limit) {
  const width = document.documentElement.clientWidth;
  const wide = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.right > width + limit || r.left < -limit);
  };
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!wide(el) || [...el.children].some(wide)) continue;
    const owner = el.closest("[data-block]");
    const r = el.getBoundingClientRect();
    out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className?.baseVal ?? el.className ?? "").slice(0, 60), width: Math.round(r.width), block: owner ? owner.dataset.block : "page" });
    if (out.length >= 5) break;
  }
  return out;
}

/* Runs in the page. Where each block sits, in percent of the whole page. */
function findBlocks() {
  const d = document.documentElement;
  const W = d.scrollWidth || 1;
  const H = d.scrollHeight || 1;
  const pct = (n, of) => Math.round((n / of) * 10000) / 100;
  const out = [];
  for (const el of document.querySelectorAll("[data-block]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    out.push({ block: el.dataset.block, x: pct(r.left + scrollX, W), y: pct(r.top + scrollY, H), w: pct(r.width, W), h: pct(r.height, H) });
  }
  return out;
}

async function runPass(browser, pass, url, out) {
  const context = await browser.newContext(pass.context);
  const page = await context.newPage();
  const result = { id: pass.id, pass: true, pageErrors: [], overflowPx: 0, hidden: [], wide: [], blocks: [], consoleErrors: [], failedRequests: [], screenshot: `${pass.id}.png` };
  page.on("pageerror", (e) => result.pageErrors.push(String(e.message || e).slice(0, 500)));
  page.on("console", (m) => m.type() === "error" && result.consoleErrors.push(m.text().slice(0, 500)));
  page.on("requestfailed", (r) => result.failedRequests.push(`${r.url().slice(0, 200)} (${r.failure()?.errorText ?? "failed"})`));
  page.on("response", (r) => r.status() >= 400 && result.failedRequests.push(`${r.url().slice(0, 200)} (${r.status()})`));

  try {
    await page.goto(url, { waitUntil: "load", timeout: 60000 });
    await page.waitForTimeout(1200);

    const height = pass.context.viewport.height;
    let y = 0;
    for (let step = 0; step < 400; step++) {
      const size = await page.evaluate(() => {
        const d = document.documentElement;
        return { overflow: d.scrollWidth - d.clientWidth, height: d.scrollHeight };
      });
      result.overflowPx = Math.max(result.overflowPx, size.overflow);
      if (y + height >= size.height) break;
      y += Math.round(height * 0.8);
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(220);
    }

    if (pass.reduce) result.hidden = await page.evaluate(findHidden);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(400);
    if (result.overflowPx > MAX_OVERFLOW) result.wide = await page.evaluate(findWide, MAX_OVERFLOW);
    result.blocks = await page.evaluate(findBlocks);
    await page.screenshot({ path: path.join(out, result.screenshot), fullPage: true });
  } catch (e) {
    result.pageErrors.push(`The check could not finish: ${String(e.message || e).slice(0, 300)}`);
  }
  await context.close();

  result.failures = [
    ...result.pageErrors.map((e) => `page error: ${e}`),
    ...(result.overflowPx > MAX_OVERFLOW ? [`sideways overflow of ${result.overflowPx}px`] : []),
    ...result.hidden.map((h) => `hidden with reduced motion: <${h.tag}> "${h.text}" (${h.why})`),
  ];
  // The same faults, each with the block it sits in ("page" when it is in none).
  const wideBlocks = [...new Set(result.wide.map((w) => w.block))];
  result.problems = [
    ...result.pageErrors.map((e) => ({ kind: "page-error", block: "page", text: `page error: ${e}` })),
    ...(result.overflowPx > MAX_OVERFLOW
      ? (wideBlocks.length ? wideBlocks : ["page"]).map((block) => ({
          kind: "overflow",
          block,
          text: `sideways overflow of ${result.overflowPx}px${result.wide.filter((w) => w.block === block).map((w) => ` (<${w.tag}> ${w.width}px wide)`).join("")}`,
        }))
      : []),
    ...result.hidden.map((h) => ({ kind: "hidden", block: h.block ?? "page", text: `hidden with reduced motion: <${h.tag}> "${h.text}" (${h.why})` })),
  ];
  result.pass = result.failures.length === 0;
  return result;
}

/** Checks one address. Writes screenshots and report.json into `out`. */
export async function runGate({ url, out, site = "" }) {
  const { chromium, devices } = await import("playwright");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  const { defaultBrowserType: _unused, ...iphone } = devices["iPhone 13"];
  const desktop = { viewport: { width: 1440, height: 900 } };
  const passes = [
    { id: "desktop-motion", context: { ...desktop, reducedMotion: "no-preference" } },
    { id: "desktop-reduce", reduce: true, context: { ...desktop, reducedMotion: "reduce" } },
    { id: "iphone13-motion", context: { ...iphone, reducedMotion: "no-preference" } },
    { id: "iphone13-reduce", reduce: true, context: { ...iphone, reducedMotion: "reduce" } },
  ];

  const browser = await chromium.launch();
  const results = [];
  try {
    for (const pass of passes) results.push(await runPass(browser, pass, url, out));
  } finally {
    await browser.close();
  }
  const report = { site, url, checked: new Date().toISOString(), pass: results.every((r) => r.pass), passes: results };
  writeJson(path.join(out, "report.json"), report);
  return report;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/** Builds a site, serves the production build on a free port, runs the gate, stops the server. */
export async function qaSite(name, { build = true } = {}) {
  const dir = siteDir(name);
  const out = path.join(buildDir(name), "qa");
  const failed = (reason) => {
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const report = { site: name, url: "", checked: new Date().toISOString(), pass: false, error: reason, passes: [] };
    writeJson(path.join(out, "report.json"), report);
    return report;
  };

  let next;
  try {
    next = createRequire(path.join(dir, "package.json")).resolve("next/dist/bin/next");
  } catch {
    return failed("Next.js is not installed for this site. Run npm install in motion-studio.");
  }
  const env = cleanEnv();
  if (build) {
    const made = spawnSync(process.execPath, [next, "build"], { cwd: dir, env, encoding: "utf8", windowsHide: true });
    if (made.status !== 0) return failed(`The production build failed: ${(made.stderr || made.stdout || "").trim().slice(-600)}`);
  }

  const port = await freePort();
  const server = spawn(process.execPath, [next, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: dir, env, stdio: "ignore", windowsHide: true });
  const url = `http://127.0.0.1:${port}/`;
  try {
    if (!(await waitFor(url, 60000))) return failed("The production server did not start.");
    return await runGate({ url, out, site: name });
  } catch (e) {
    return failed(`The check could not run: ${String(e.message || e).slice(0, 400)}`);
  } finally {
    killTree(server.pid);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const url = value("--url");
  const name = args.find((a, i) => !a.startsWith("--") && !["--url", "--out"].includes(args[i - 1]));

  let report;
  if (url) {
    report = await runGate({ url, out: path.resolve(value("--out") ?? path.join(root, "qa-out")) });
  } else if (validName(name) && fs.existsSync(siteDir(name))) {
    report = await qaSite(name, { build: !args.includes("--no-build") });
  } else {
    console.error("Give an existing site (npm run qa -- <name>) or an address (--url <url> --out <folder>).");
    process.exit(1);
  }

  if (report.error) console.log(`FAIL  ${report.error}`);
  for (const p of report.passes) {
    console.log(`${p.pass ? "pass" : "FAIL"}  ${p.id}  overflow ${p.overflowPx}px, ${p.consoleErrors.length} console errors, ${p.failedRequests.length} failed requests`);
    for (const f of p.failures) console.log(`      ${f}`);
  }
  console.log(report.pass ? "\nQA gate: pass" : "\nQA gate: FAIL");
  process.exit(report.pass ? 0 : 1);
}
