#!/usr/bin/env node
// Test of the design notes the QA gate writes for a machine-made page:
//   node scripts/fixtures/design-check.mjs
// It serves design-bad.html (one of every sign) and design-clean.html (none) on 127.0.0.1,
// runs the gate on each and reads the notes from the report. Nothing in sites/ is touched.
import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SIGNS = ["em-dash", "hype-word", "emoji", "gradient-text", "headline", "same-cards", "contrast"];
let passed = 0;
let failed = 0;
const check = (label, ok) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${label}`);
  ok ? passed++ : failed++;
};

const notesFor = async (file) => {
  const html = fs.readFileSync(path.join(here, file));
  const server = http.createServer((req, res) => {
    if (req.url !== "/") return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "design-check-"));
  try {
    // Not spawnSync: this process is the server, so it has to stay free to answer.
    await new Promise((done) => spawn(process.execPath, [path.join(here, "..", "qa-check.mjs"), "--url", `http://127.0.0.1:${server.address().port}/`, "--out", out], { stdio: "ignore", windowsHide: true }).on("exit", done));
    const report = JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8"));
    return report.passes.map((p) => ({ id: p.id, kinds: (p.design ?? []).map((d) => d.kind), design: p.design ?? [] }));
  } finally {
    server.close();
    fs.rmSync(out, { recursive: true, force: true });
  }
};

const bad = await notesFor("design-bad.html");
check("bad page: four passes ran", bad.length === 4);
for (const pass of bad) for (const sign of SIGNS) check(`bad page, ${pass.id}: note "${sign}"`, pass.kinds.includes(sign));
const faint = bad[0]?.design.find((d) => d.kind === "contrast");
check("bad page: #aaa on white is measured at 2.3:1", Boolean(faint?.text.includes("2.3:1")));

const clean = await notesFor("design-clean.html");
check("clean page: four passes ran", clean.length === 4);
for (const pass of clean) check(`clean page, ${pass.id}: none of the seven signs`, !pass.kinds.some((k) => SIGNS.includes(k)));

console.log(`\ndesign-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
