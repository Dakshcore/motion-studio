// Checks the `prices` table of studio/build-config.json against a stored log.
//   node scripts/fixtures/prices-check.mjs
// scripts/fixtures/cost-fixture.jsonl holds one answer of 1M input, 0.1M output, 2M cache-read
// and 0.5M cache-write (5 minute) tokens. At the prices recorded below the run costs $4.65.
// When this fails after a price change, check the new prices against the vendor's page, then
// update EXPECTED_PRICES and EXPECTED_USD here on purpose. That is the point of the test:
// a price edit never goes through unnoticed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, root, tokenCounter } from "../lib.mjs";

const EXPECTED_PRICES = { inputPerM: 2, outputPerM: 10, cacheReadPerM: 0.2, cacheWrite5mPerM: 2.5, cacheWrite1hPerM: 4 };
const EXPECTED_USD = 4.65;

const here = path.dirname(fileURLToPath(import.meta.url));
const counter = tokenCounter("sonnet");
for (const line of fs.readFileSync(path.join(here, "cost-fixture.jsonl"), "utf8").split("\n")) {
  try {
    counter.feed(JSON.parse(line));
  } catch {}
}
const t = counter.totals();
let failed = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "pass" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
  if (!ok) failed++;
};
check("tokens read from the log", t.tokens.input === 1e6 && t.tokens.output === 1e5 && t.tokens.cacheRead === 2e6 && t.tokens.cacheWrite5m === 5e5, JSON.stringify(t.tokens));
const prices = readJson(path.join(root, "studio", "build-config.json"), {})?.prices?.sonnet ?? {};
check("the sonnet prices are the ones this test records", JSON.stringify(prices) === JSON.stringify(EXPECTED_PRICES), `now ${JSON.stringify(prices)}`);
check("the estimated cost", Math.abs(t.costEstimated - EXPECTED_USD) < 1e-9, `$${t.costEstimated} (expected $${EXPECTED_USD})`);
console.log(failed ? `\nprices-check: ${failed} failed` : "\nprices-check: all passed");
process.exit(failed ? 1 : 0);
