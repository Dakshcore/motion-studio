// Test stand-in for Claude Code. Prints the same kind of log lines and changes nothing.
// FAKE_MODE: "ok" (default) ends well after a few steps, "slow" never ends,
// "turns" takes far too many turns, "cost" reports a cost over any sane limit.
// "outside" is the one mode that writes: it adds a comment line to app/globals.css, a file
// outside every block, to prove the scope report of a fix pass.
import fs from "node:fs";
const mode = process.env.FAKE_MODE || "ok";
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (n) => {
  out({ type: "assistant", message: { id: `m${n}`, content: [{ type: "tool_use", name: "Read", input: { file_path: "brief.md" } }] } });
  out({ type: "user", message: { content: [{ type: "tool_result" }] } });
};
out({ type: "system", subtype: "init" });
if (mode === "slow") for (let n = 0; ; n++) (step(n), await sleep(1000));
if (mode === "turns") for (let n = 0; n < 500; n++) (step(n), await sleep(20));
for (let n = 0; n < 3; n++) (step(n), await sleep(300));
if (mode === "outside") fs.appendFileSync("app/globals.css", "\n/* fake-claude: an edit outside the flagged blocks */\n");
out({ type: "result", subtype: "success", is_error: false, result: "Fake build finished.", total_cost_usd: mode === "cost" ? 99 : 0.01, num_turns: 4 });
