// Measures the noise floor of the QA screenshots: the page is not changed, the gate runs
// twice, and the two sets of screenshots are compared block by block.
//   node scripts/fixtures/noise.mjs <name> [--build] [--runs 3]
//   node scripts/fixtures/noise.mjs --url <url> --out <folder> [--runs 3]
// Prints one line per block per pass with the largest changed-pixel share seen between the
// first run and each later run, then the largest share overall.
import fs from "node:fs";
import path from "node:path";
import { buildDir, validName } from "../lib.mjs";
import { qaSite, runGate } from "../qa-check.mjs";
import { visualCheck } from "../visual-diff.mjs";

const args = process.argv.slice(2);
const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const url = value("--url");
const runs = Math.max(2, Number(value("--runs")) || 2);
const name = args.find((a, i) => !a.startsWith("--") && !["--url", "--out", "--runs"].includes(args[i - 1]));
if (!url && !validName(name)) {
  console.error("Give a site name, or --url <url> --out <folder>.");
  process.exit(1);
}
const base = url ? path.resolve(value("--out") ?? "noise-out") : path.join(buildDir(name), "noise");
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(base, { recursive: true });

const folders = [];
for (let n = 0; n < runs; n++) {
  const out = path.join(base, `run-${n}`);
  if (url) await runGate({ url, out });
  else {
    const report = await qaSite(name, { build: n === 0 && args.includes("--build") });
    if (report.error) {
      console.error(report.error);
      process.exit(1);
    }
    fs.cpSync(path.join(buildDir(name), "qa"), out, { recursive: true });
  }
  folders.push(out);
}

const worst = new Map();
for (let n = 1; n < runs; n++) {
  const check = await visualCheck(folders[0], folders[n], [], path.join(base, `pictures-${n}`));
  if (!check.ok) {
    console.error(check.error);
    process.exit(1);
  }
  for (const pass of check.passes) {
    for (const b of pass.blocks) {
      const key = `${pass.id} ${b.key}`;
      const seen = worst.get(key) ?? { share: 0, move: 0 };
      const m = b.moved ?? { dx: 0, dy: 0, dw: 0, dh: 0 };
      worst.set(key, { share: Math.max(seen.share, b.share), move: Math.max(seen.move, Math.abs(m.dx), Math.abs(m.dy), Math.abs(m.dw), Math.abs(m.dh)) });
    }
  }
}
let top = 0;
for (const [key, v] of worst) {
  top = Math.max(top, v.share);
  console.log(`${key.padEnd(34)} ${(v.share * 100).toFixed(2).padStart(6)}%  moved ${v.move}px`);
}
console.log(`largest share over ${runs} runs: ${(top * 100).toFixed(2)}%`);
