// Works out the cost of a run from its stream log alone, the way the runner does for a
// run that was cut off, and prints it beside the cost the agent reported (when the log
// has a result event).
//   node scripts/fixtures/cost-from-log.mjs <log.jsonl>
import fs from "node:fs";
import { tokenCounter } from "../lib.mjs";

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error("Give a stream log: node scripts/fixtures/cost-from-log.mjs <log.jsonl>");
  process.exit(1);
}
const counter = tokenCounter("");
let reported = null;
let toolResults = 0;
for (const line of fs.readFileSync(file, "utf8").split("\n")) {
  let event;
  try {
    event = JSON.parse(line);
  } catch {
    continue;
  }
  counter.feed(event);
  if (event.type === "user") toolResults += 1;
  if (event.type === "result" && typeof event.total_cost_usd === "number") reported = event.total_cost_usd;
}
const t = counter.totals();
const out = { model: t.model, answers: t.answers, toolResults, tokens: t.tokens, costEstimated: t.costEstimated, costReported: reported };
if (reported) out.differencePercent = Math.round(((t.costEstimated - reported) / reported) * 10000) / 100;
console.log(JSON.stringify(out, null, 2));
