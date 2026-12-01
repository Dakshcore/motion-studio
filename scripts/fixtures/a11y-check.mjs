#!/usr/bin/env node
// Test of the accessibility part of the QA gate (scripts/qa-access.mjs):
//   node scripts/fixtures/a11y-check.mjs
// It serves a11y-bad.html (one of every fault) and a11y-clean.html (none) on 127.0.0.1, runs
// the gate on each and reads the report. Nothing in sites/ is touched.
import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// The axe-core rules the bad page breaks, all WCAG rules of impact serious or critical.
const RULES = ["image-alt", "button-name", "label", "color-contrast", "html-has-lang"];
const WALK = ["focus-ring", "focus-hidden", "focus-trap"];
const OURS = ["a11y", "focus-ring", "focus-hidden", "focus-trap", "focus-long", "hero-fold", "input-zoom", "notes-error"];
let passed = 0;
let failed = 0;
const check = (label, ok) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${label}`);
  ok ? passed++ : failed++;
};

const gate = async (file) => {
  const html = fs.readFileSync(path.join(here, file));
  const server = http.createServer((req, res) => {
    if (req.url !== "/") return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "a11y-check-"));
  try {
    // Not spawnSync: this process is the server, so it has to stay free to answer.
    const code = await new Promise((done) => spawn(process.execPath, [path.join(here, "..", "qa-check.mjs"), "--url", `http://127.0.0.1:${server.address().port}/`, "--out", out], { stdio: "ignore", windowsHide: true }).on("exit", done));
    const report = JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8"));
    return { code, report };
  } finally {
    server.close();
    fs.rmSync(out, { recursive: true, force: true });
  }
};
const kinds = (pass) => (pass.design ?? []).map((d) => d.kind);

const bad = await gate("a11y-bad.html");
check("bad page: four passes ran", bad.report.passes.length === 4);
check("bad page: the gate fails", bad.report.pass === false && bad.code === 1);
for (const pass of bad.report.passes) {
  const ids = (pass.a11y ?? []).map((v) => v.id);
  for (const rule of RULES) check(`bad page, ${pass.id}: the scan finds "${rule}"`, ids.includes(rule));
  for (const rule of RULES) check(`bad page, ${pass.id}: "${rule}" fails the pass`, pass.failures.some((f) => f.includes(`(${rule},`)));
  check(`bad page, ${pass.id}: every fault has kind a11y and a block`, pass.problems.filter((p) => p.kind === "a11y").length >= RULES.length && pass.problems.every((p) => p.block));
  check(`bad page, ${pass.id}: note "hero-fold"`, kinds(pass).includes("hero-fold"));
  const phone = pass.id.startsWith("iphone");
  check(`bad page, ${pass.id}: note "input-zoom" on a phone only`, kinds(pass).includes("input-zoom") === phone);
  for (const kind of WALK) check(`bad page, ${pass.id}: note "${kind}" on desktop only`, kinds(pass).includes(kind) === !phone);
  check(`bad page, ${pass.id}: the check ran to its end`, !kinds(pass).includes("notes-error"));
}
const alt = bad.report.passes[0].problems.find((p) => p.text.includes("(image-alt,"));
check("bad page: the picture without alt is given to its block", alt?.block === "Hero");
const trap = bad.report.passes[0].design.find((d) => d.kind === "focus-trap");
check("bad page: the trap is named", Boolean(trap?.text.includes("cannot leave")) && trap?.block === "Form");

const clean = await gate("a11y-clean.html");
check("clean page: four passes ran", clean.report.passes.length === 4);
check("clean page: the gate passes", clean.report.pass === true && clean.code === 0);
for (const pass of clean.report.passes) {
  check(`clean page, ${pass.id}: the scan finds nothing`, Array.isArray(pass.a11y) && pass.a11y.length === 0);
  check(`clean page, ${pass.id}: none of the new notes`, !kinds(pass).some((k) => OURS.includes(k)));
  if (kinds(pass).some((k) => OURS.includes(k))) console.log("      " + JSON.stringify(pass.design.filter((d) => OURS.includes(d.kind))));
  check(`clean page, ${pass.id}: the stage "access" was timed`, typeof pass.stages?.access === "number");
}

console.log(`\na11y-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
