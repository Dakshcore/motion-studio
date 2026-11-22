// Prints a short summary of a site's scope report, for tests.
//   node scripts/fixtures/scope-summary.mjs <name>
import fs from "node:fs";
import path from "node:path";
import { buildDir } from "../lib.mjs";

const name = process.argv[2];
const r = JSON.parse(fs.readFileSync(path.join(buildDir(name), "scope-report.json"), "utf8"));
console.log(`job ${r.job} / flagged ${r.flagged.join(", ") || "none"} / warning ${r.warning}`);
for (const c of r.changes) console.log(`  source: ${c.file}${c.lines ? `:${c.lines}` : ""} -> ${c.block} (${c.inScope ? "in scope" : "OUTSIDE"})`);
if (!r.visual) console.log("  visual: not run");
else {
  console.log(`  visual: ok ${r.visual.ok}${r.visual.error ? ` (${r.visual.error})` : ""}, threshold ${r.visual.threshold}, warnings ${r.visualWarnings.length}`);
  for (const p of r.visual.passes) {
    console.log(`  ${p.id}: ${p.blocks.map((b) => `${b.key} ${(b.share * 100).toFixed(2)}%${b.moved ? ` dy ${b.moved.dy}` : ""}${b.animated ? " anim" : ""}${b.kind ? ` [${b.kind}${b.before && b.after ? " pair" : ""}]` : ""}${b.warn ? " WARN" : ""}`).join(" | ")}`);
  }
  for (const line of new Set(r.visualWarnings.map((w) => `${w.block}: ${w.why.replace(/\d+px/g, "Npx")}`))) console.log(`  warn ${line}`);
}
