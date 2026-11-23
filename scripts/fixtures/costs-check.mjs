// Test for scripts/costs.mjs. Uses fixed runs and a temporary clients file. Touches no site.
//   node scripts/fixtures/costs-check.mjs
// Prints "costs-check: N passed". Exit 1 on a failure.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "costs-check-"));
const file = path.join(tmp, "clients.json");
process.env.COSTS_FILE = file;
const { clientCosts } = await import("../costs.mjs");
const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "costs.mjs");

let passed = 0;
let failed = 0;
const check = (label, ok, extra = "") => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL ${label} ${extra}`);
  }
};
const near = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-9;
const cli = (...args) => {
  const r = spawnSync(process.execPath, [script, ...args, "--json"], { encoding: "utf8", env: process.env });
  let out = null;
  try {
    out = JSON.parse(r.stdout.trim());
  } catch {}
  return { status: r.status, out };
};

const runs = [
  { kind: "build", state: "done", finished: "2026-01-01T10:00:00Z", cost: 1.5, costReported: true, costEstimated: 1.4 },
  { kind: "fix", state: "stopped", finished: "2026-01-02T10:00:00Z", cost: 0, costReported: false, costEstimated: 0.25 },
  { kind: "fix", look: true, state: "done", finished: "2026-01-03T10:00:00Z", cost: 0.5, costReported: true },
  { kind: "fix", state: "done", finished: "2026-01-04T10:00:00Z" },
];

// No charge.
let c = clientCosts("fixture", { runs, record: undefined });
check("count", c.runs.count === 4);
check("per kind", c.runs.byKind.build === 1 && c.runs.byKind.fix === 2 && c.runs.byKind.look === 1, JSON.stringify(c.runs.byKind));
check("reported", near(c.aiReported, 2.0));
check("estimated", near(c.aiEstimated, 0.25));
check("total", near(c.aiTotal, 2.25));
check("spent without extras", near(c.spent, 2.25));
check("no charge", c.chargedUsd === null && c.margin === null && c.marginPct === null && c.charged === null);

// USD charge with extras.
c = clientCosts("fixture", { runs, record: { charged: 100, currency: "USD", usdPerUnit: 1, extras: [{ id: "a", label: "domain", usd: 12, ts: "x" }, { id: "b", label: "footage", usd: 8, ts: "x" }] } });
check("extras total", near(c.extrasTotal, 20));
check("spent", near(c.spent, 22.25));
check("usd charge", near(c.chargedUsd, 100));
check("margin", near(c.margin, 77.75));
check("margin pct", near(c.marginPct, 77.75));

// Non-USD charge with a rate.
c = clientCosts("fixture", { runs, record: { charged: 5000, currency: "INR", usdPerUnit: 0.012, extras: [] } });
check("inr chargedUsd", near(c.chargedUsd, 60));
check("inr margin", near(c.margin, 57.75));
check("inr margin pct", near(c.marginPct, (57.75 / 60) * 100));

// No runs at all.
c = clientCosts("fixture", { runs: [], record: undefined });
check("empty", c.runs.count === 0 && c.aiTotal === 0 && c.spent === 0);

// Command line, against the temporary file. A real site name only passes validation; no site is changed.
const sites = path.resolve(path.dirname(script), "..", "sites");
const real = fs.readdirSync(sites).find((d) => fs.existsSync(path.join(sites, d, "package.json")));
let r = cli(real, "--charge", "5000", "--currency", "INR");
check("refuses non-USD without rate", r.status === 1 && r.out?.ok === false && !fs.existsSync(file), JSON.stringify(r.out));
r = cli(real, "--charge", "5000", "--currency", "INR", "--rate", "0.012");
check("accepts non-USD with rate", r.status === 0 && r.out?.ok === true && near(r.out.chargedUsd, 60) && r.out.currency === "INR");
r = cli(real, "--add-extra", "domain", "12");
check("adds extra", r.status === 0 && r.out.extras.length === 1 && near(r.out.extrasTotal, 12));
const id = r.out?.extras?.[0]?.id;
r = cli(real, "--remove-extra", id);
check("removes extra", r.status === 0 && r.out.extras.length === 0);
r = cli(real, "--remove-extra", "nope");
check("refuses unknown extra", r.status === 1 && r.out?.ok === false);
r = cli("Bad Name", "--charge", "1");
check("refuses bad name", r.status === 1 && r.out?.ok === false);
r = cli("nonexistent-site");
check("refuses missing site", r.status === 1 && r.out?.ok === false);
const saved = JSON.parse(fs.readFileSync(file, "utf8"));
check("file shape", saved[real]?.currency === "INR" && saved[real]?.usdPerUnit === 0.012 && typeof saved[real]?.updated === "string");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`costs-check: ${passed} passed`);
if (failed) {
  console.log(`costs-check: ${failed} failed`);
  process.exit(1);
}
