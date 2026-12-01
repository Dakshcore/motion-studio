#!/usr/bin/env node
// Test of MarkerText, SplitFlap, LightboxGrid, ScrollIndex and Marquee's scrollBoost against
// the running studio (npm run studio):
//   node scripts/fixtures/blocks-check.mjs [--base http://127.0.0.1:3300]
// It opens each demo page with motion on and with reduced motion, watches what moves, uses
// the full view with the keyboard and scans each block with axe-core.
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axe = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const at = process.argv.indexOf("--base");
const base = at > -1 ? process.argv[at + 1] : "http://127.0.0.1:3300";
let passed = 0;
let failed = 0;
const check = (label, ok, detail) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${label}`);
  if (!ok && detail !== undefined) console.log(`      ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
  ok ? passed++ : failed++;
};

/** Serious and critical WCAG A and AA faults inside one block. */
const scan = async (page, block) => {
  await page.evaluate(axe);
  return page.evaluate(async (block) => {
    const res = await window.axe.run(
      { include: [`[data-block="${block}"]`] },
      { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] },
    );
    return res.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
  }, block);
};

const browser = await chromium.launch();
const errors = [];
const open = async (slug, options = {}) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  page.on("pageerror", (e) => errors.push(`${slug}: ${e}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${slug}: ${m.text()}`));
  await page.goto(`${base}/b/${slug}`, { waitUntil: "networkidle" });
  return page;
};

try {
  /* SplitFlap */
  {
    const watch = (page, ms) =>
      page.evaluate(async (ms) => {
        const line = document.querySelector('[data-block="SplitFlap"] > span[aria-hidden]');
        const cell = line.querySelector("[data-cell]");
        const rows = [];
        const start = performance.now();
        while (performance.now() - start < ms) {
          rows.push({ text: line.textContent, width: cell.style.width, transform: cell.style.transform });
          await new Promise((r) => setTimeout(r, 30));
        }
        return rows;
      }, ms);
    const page = await open("split-flap");
    await page.getByRole("button", { name: "Play again" }).click();
    const rows = await watch(page, 2500);
    const texts = [...new Set(rows.map((r) => r.text))];
    const firstCell = [...new Set(rows.map((r) => r.text[0]))];
    console.log(`      ${rows.length} samples, ${texts.length} different lines, first cell showed "${firstCell.join("")}"`);
    check("SplitFlap: the line shows other characters before it lands", texts.length > 4, texts.slice(0, 6));
    check("SplitFlap: one cell steps through several characters", firstCell.length >= 4, firstCell);
    check("SplitFlap: it lands on the final text", rows.at(-1).text === "SAMPLE BOARD", rows.at(-1));
    check("SplitFlap: the cell width was held while it flipped", rows.some((r) => r.width !== ""));
    check("SplitFlap: width and transform are cleared at the end", rows.at(-1).width === "" && rows.at(-1).transform === "", rows.at(-1));
    check("SplitFlap: screen readers get the final text", (await page.locator('[data-block="SplitFlap"] .sr-only').first().textContent()) === "SAMPLE BOARD");
    const faults = await scan(page, "SplitFlap");
    check("SplitFlap: no serious accessibility fault", faults.length === 0, faults);
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-motion-freeze", "");
      window.dispatchEvent(new Event("motion:freeze"));
    });
    const frozen = await watch(page, 600);
    check("SplitFlap: the frozen page shows the final text", frozen.every((r) => r.text === "SAMPLE BOARD"), frozen[0]);
    await page.close();

    const reduced = await open("split-flap", { reducedMotion: "reduce" });
    await reduced.getByRole("button", { name: "Play again" }).click();
    const still = await watch(reduced, 800);
    check("SplitFlap: reduced motion never flips", still.every((r) => r.text === "SAMPLE BOARD" && r.width === ""), still[0]);
    await reduced.close();
  }

  /* MarkerText */
  {
    const watch = (page, ms) =>
      page.evaluate(async (ms) => {
        const rows = [];
        const start = performance.now();
        while (performance.now() - start < ms) {
          const mark = document.querySelector('[data-block="MarkerText"] [data-mark]');
          const path = mark?.querySelector("path");
          rows.push({
            offset: path ? getComputedStyle(path).strokeDashoffset : null,
            scale: mark ? mark.style.transform : null,
            viewBox: mark?.getAttribute("viewBox") ?? null,
            vector: path?.getAttribute("vector-effect") ?? null,
          });
          await new Promise((r) => setTimeout(r, 30));
        }
        return rows;
      }, ms);
    const page = await open("marker-text");
    const kind = page.locator("select").filter({ has: page.locator('option[value="circle"]') });
    for (const name of ["underline", "circle"]) {
      await kind.selectOption(name);
      const rows = await watch(page, 1800);
      const offsets = new Set(rows.map((r) => r.offset));
      check(`MarkerText ${name}: the line draws in`, offsets.size > 5, [...offsets].slice(0, 6));
      check(`MarkerText ${name}: the stretched path is put back`, rows.at(-1).viewBox === "0 0 100 100" && rows.at(-1).vector === "non-scaling-stroke", rows.at(-1));
    }
    await kind.selectOption("highlight");
    const band = await watch(page, 1800);
    check("MarkerText highlight: the band grows", new Set(band.map((r) => r.scale)).size > 5);
    const box = await page.evaluate(() => {
      const mark = document.querySelector('[data-block="MarkerText"] [data-mark]').getBoundingClientRect();
      const root = document.querySelector('[data-block="MarkerText"]').getBoundingClientRect();
      return { mark: Math.round(mark.width), root: Math.round(root.width) };
    });
    check("MarkerText highlight: the band ends at full width", box.mark >= box.root, box);
    const faults = await scan(page, "MarkerText");
    check("MarkerText: no serious accessibility fault", faults.length === 0, faults);
    await page.close();

    const reduced = await open("marker-text", { reducedMotion: "reduce" });
    const still = await watch(reduced, 800);
    check("MarkerText: reduced motion shows the finished mark and never moves", new Set(still.map((r) => r.offset)).size === 1 && still[0].vector === "non-scaling-stroke", still[0]);
    await reduced.close();
  }

  /* LightboxGrid */
  {
    const page = await open("lightbox-grid");
    const dialog = page.locator('[data-block="LightboxGrid"] dialog');
    const thumbs = page.locator('[data-block="LightboxGrid"] ul button');
    check("LightboxGrid: six pictures in the grid", (await thumbs.count()) === 6);
    check("LightboxGrid: the full view starts closed", !(await dialog.evaluate((d) => d.open)));
    await thumbs.nth(1).focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    check("LightboxGrid: Enter on a picture opens the full view", await dialog.evaluate((d) => d.open));
    check("LightboxGrid: it opens on the picture that was picked", (await dialog.locator("p").first().textContent()) === "2 / 6");
    check("LightboxGrid: the full view has its name", (await dialog.getAttribute("aria-label")) === "Sample pictures");
    check("LightboxGrid: focus is inside the full view", await dialog.evaluate((d) => d.contains(document.activeElement)));
    const faults = await scan(page, "LightboxGrid");
    check("LightboxGrid: no serious accessibility fault while open", faults.length === 0, faults);
    await page.keyboard.press("ArrowRight");
    check("LightboxGrid: right arrow goes to the next picture", (await dialog.locator("p").first().textContent()) === "3 / 6");
    check("LightboxGrid: a caption shows when the picture has one", (await dialog.locator("figcaption").textContent()) === "Sample caption 3");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    check("LightboxGrid: left arrow wraps round to the last picture", (await dialog.locator("p").first().textContent()) === "6 / 6");
    await dialog.getByRole("button", { name: "Next picture" }).click();
    check("LightboxGrid: the Next button wraps round to the first", (await dialog.locator("p").first().textContent()) === "1 / 6");
    // Tab must stay inside the open view.
    let inside = true;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      inside = inside && (await page.evaluate(() => {
        const d = document.querySelector('[data-block="LightboxGrid"] dialog');
        return d.contains(document.activeElement) || document.activeElement === document.body;
      }));
    }
    check("LightboxGrid: Tab does not reach the page behind", inside);
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(720, 450);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(400);
    check("LightboxGrid: the page behind does not scroll", (await page.evaluate(() => window.scrollY)) === before);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    check("LightboxGrid: Escape closes it", !(await dialog.evaluate((d) => d.open)));
    check("LightboxGrid: focus goes back to the picture that opened it", await thumbs.nth(1).evaluate((b) => b === document.activeElement));
    await thumbs.nth(0).click();
    await page.waitForTimeout(400);
    await page.mouse.click(8, 450);
    await page.waitForTimeout(200);
    check("LightboxGrid: a click on the surround closes it", !(await dialog.evaluate((d) => d.open)));
    const closed = await scan(page, "LightboxGrid");
    check("LightboxGrid: no serious accessibility fault while closed", closed.length === 0, closed);
    await page.close();

    const phone = await open("lightbox-grid", { viewport: { width: 390, height: 844 } });
    await phone.locator('[data-block="LightboxGrid"] ul button').first().click();
    await phone.waitForTimeout(400);
    const fit = await phone.evaluate(() => {
      const d = document.querySelector('[data-block="LightboxGrid"] dialog');
      const img = d.querySelector("img").getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth, img: [Math.round(img.left), Math.round(img.right), Math.round(img.top), Math.round(img.bottom)], buttons: [...d.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().height)) };
    });
    check("LightboxGrid: on a phone the picture fits the screen", fit.wide <= 390 && fit.img[0] >= 0 && fit.img[1] <= 390 && fit.img[2] >= 0 && fit.img[3] <= 844, fit);
    check("LightboxGrid: on a phone the buttons are at least 40px tall", fit.buttons.every((h) => h >= 40), fit.buttons);
    await phone.close();
  }

  /* ScrollIndex */
  {
    const page = await open("scroll-index");
    const current = () => page.evaluate(() => [...document.querySelectorAll('[data-block="ScrollIndex"] a')].map((a) => a.getAttribute("aria-current")));
    check("ScrollIndex: the rail shows on a wide screen", await page.locator('[data-block="ScrollIndex"]').isVisible());
    check("ScrollIndex: one link per section", (await page.locator('[data-block="ScrollIndex"] a').count()) === 4);
    await page.evaluate(() => document.getElementById("index-three").scrollIntoView());
    await page.waitForTimeout(900);
    const third = await current();
    check("ScrollIndex: the section on screen is marked current", third[2] === "location" && third.filter(Boolean).length === 1, third);
    await page.locator('[data-block="ScrollIndex"] a').nth(1).click();
    await page.waitForTimeout(1500);
    const second = await current();
    const top = await page.evaluate(() => Math.round(document.getElementById("index-two").getBoundingClientRect().top));
    check("ScrollIndex: a tick takes the page to its section", Math.abs(top) < 40 && second[1] === "location", { top, second });
    const faults = await scan(page, "ScrollIndex");
    check("ScrollIndex: no serious accessibility fault", faults.length === 0, faults);
    await page.close();

    const phone = await open("scroll-index", { viewport: { width: 390, height: 844 } });
    check("ScrollIndex: the rail is hidden on a phone", !(await phone.locator('[data-block="ScrollIndex"]').isVisible()));
    await phone.close();
  }

  /* Marquee scrollBoost */
  {
    // Distance the row travels in `ms`, in pixels. A jump back at the loop point is left out.
    const travel = (page, ms, scroll) =>
      page.evaluate(
        async ({ ms, scroll }) => {
          const track = document.querySelector('[data-block="Marquee"]').firstElementChild;
          const x = () => new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
          let last = x();
          let sum = 0;
          let dir = 1;
          const start = performance.now();
          while (performance.now() - start < ms) {
            await new Promise((r) => requestAnimationFrame(r));
            if (scroll) {
              // Stay near the top: the row stops when it leaves the screen.
              const max = 240;
              if (scrollY >= max - 2) dir = -1;
              if (scrollY <= 2) dir = 1;
              window.scrollBy(0, dir * 30);
            }
            const now = x();
            if (Math.abs(now - last) < 200) sum += Math.abs(now - last);
            last = now;
          }
          return Math.round(sum);
        },
        { ms, scroll },
      );
    const page = await open("marquee");
    await page.mouse.move(5, 5);
    const idle = await travel(page, 1500, false);
    const noBoost = await travel(page, 1500, true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1200);
    await page.locator('input[type="range"][max="3"]').fill("3");
    await page.waitForTimeout(600);
    const boosted = await travel(page, 1500, true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(2000);
    const after = await travel(page, 1500, false);
    console.log(`      pixels in 1.5 s: idle ${idle}, scrolling with boost 0 ${noBoost}, scrolling with boost 3 ${boosted}, idle again ${after}`);
    check("Marquee: the row moves", idle > 40);
    check("Marquee: with scrollBoost 0 scrolling changes nothing", Math.abs(noBoost - idle) < idle * 0.25);
    check("Marquee: with scrollBoost 3 the row runs faster while the page scrolls", boosted > idle * 1.8);
    check("Marquee: it eases back to its own speed", Math.abs(after - idle) < idle * 0.25);
    await page.close();

    const reduced = await open("marquee", { reducedMotion: "reduce" });
    await reduced.locator('input[type="range"][max="3"]').fill("3");
    check("Marquee: reduced motion does not move, boost or not", (await travel(reduced, 800, true)) === 0);
    await reduced.close();
  }

  check("no page or console errors", errors.length === 0, errors);
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
