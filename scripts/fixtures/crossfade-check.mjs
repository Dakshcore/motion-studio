#!/usr/bin/env node
// Test of VideoHero's crossfade against the running studio (npm run studio):
//   node scripts/fixtures/crossfade-check.mjs [--url http://127.0.0.1:3300/b/video-hero]
// It opens the demo page, watches the two players of the crossfade demo through two loops and
// checks the dissolve, the swap and the freeze. Under reduced motion nothing may play.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const at = process.argv.indexOf("--url");
const url = at > -1 ? process.argv[at + 1] : "http://127.0.0.1:3300/b/video-hero";
let passed = 0;
let failed = 0;
const check = (label, ok) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${label}`);
  ok ? passed++ : failed++;
};

// Samples both players four times a second for `ms`.
const watch = (page, ms) =>
  page.evaluate(async (ms) => {
    const root = [...document.querySelectorAll('[data-block="VideoHero"]')].find((el) => el.tagName === "DIV");
    if (!root) return null;
    root.scrollIntoView();
    const players = [...root.querySelectorAll("video")];
    const rows = [];
    const start = performance.now();
    while (performance.now() - start < ms) {
      rows.push(players.map((v) => ({ t: v.currentTime, paused: v.paused, opacity: Number(getComputedStyle(v).opacity), z: getComputedStyle(v).zIndex })));
      await new Promise((r) => setTimeout(r, 250));
    }
    return { duration: players[0].duration, rows };
  }, ms);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });

  const first = await page.evaluate(() => {
    const root = [...document.querySelectorAll('[data-block="VideoHero"]')].find((el) => el.tagName === "DIV");
    return root ? [...root.querySelectorAll("video")].map((v) => Number(getComputedStyle(v).opacity)) : null;
  });
  check("the crossfade demo has two players", first?.length === 2);
  check("before any loop: first player shown, second hidden", first?.[0] === 1 && first?.[1] === 0);

  const seen = await watch(page, 14000);
  const rows = seen?.rows ?? [];
  console.log(`      clip length ${seen?.duration}s, ${rows.length} samples`);
  const mid = rows.filter((r) => r[1].opacity > 0.05 && r[1].opacity < 0.95 || (r[0].opacity > 0.05 && r[0].opacity < 0.95));
  check("a dissolve was seen (an opacity between 0 and 1)", mid.length > 0);
  check("during a dissolve both players run", mid.length > 0 && mid.every((r) => !r[0].paused && !r[1].paused));
  check("the second player took over (shown, running, first paused)", rows.some((r) => r[1].opacity === 1 && !r[1].paused && r[0].paused && r[0].opacity === 0));
  const afterSecond = rows.findIndex((r) => r[1].opacity === 1 && r[0].paused);
  check("the first player took over again on the next loop", afterSecond > -1 && rows.slice(afterSecond).some((r) => r[0].opacity === 1 && !r[0].paused && r[1].paused && r[1].opacity === 0));
  // The sample that catches the start or the end of a dissolve can read opacity 0 or 1 with
  // both players running, so a row counts as "in a dissolve" up to two samples from one.
  const near = (i) => rows.slice(Math.max(0, i - 2), i + 3).some((r) => mid.includes(r));
  const both = rows.map((r, i) => (r.every((v) => !v.paused) ? i : -1)).filter((i) => i > -1);
  check("both players run only around a dissolve", both.length > 0 && both.every(near));
  // The first samples come before the block has seen that it is on screen, so start at the
  // first one where a player runs.
  const started = rows.findIndex((r) => r.some((v) => !v.paused));
  const idle = rows.map((r, i) => (i >= started && !near(i) && r.filter((v) => !v.paused).length !== 1 ? i : -1)).filter((i) => i > -1);
  check("once started, one player runs away from a dissolve", started > -1 && idle.length === 0);
  if (idle.length) console.log(`      samples ${idle.join(", ")} of ${rows.length}, first running sample ${started}`);

  await page.evaluate(() => {
    document.documentElement.setAttribute("data-motion-freeze", "");
    window.dispatchEvent(new Event("motion:freeze"));
  });
  const frozen = await watch(page, 1500);
  check("after the freeze both players are paused and stay put", Boolean(frozen) && frozen.rows.every((r) => r.every((v) => v.paused)) && frozen.rows.at(-1)[0].t === frozen.rows[0][0].t);
  check("no page errors", errors.length === 0);
  if (errors.length) console.log(errors.join("\n"));

  const reduced = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await reduced.goto(url, { waitUntil: "networkidle" });
  const still = await watch(reduced, 2000);
  check("reduced motion: nothing plays", Boolean(still) && still.rows.every((r) => r.every((v) => v.paused && v.t === 0)));
} finally {
  await browser.close();
}

console.log(`\ncrossfade-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
