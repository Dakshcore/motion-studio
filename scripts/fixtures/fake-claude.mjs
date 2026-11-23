// Test stand-in for Claude Code. Prints the same kind of log lines and changes nothing.
// FAKE_MODE: "ok" (default) ends well after a few steps, "slow" never ends,
// "turns" takes far too many turns, "cost" reports a cost over any sane limit.
// "outside" is the one mode that writes: it adds a comment line to app/globals.css, a file
// outside every block, to prove the scope report of a fix pass. "css-move", "inside" and
// "after-tag" write too: see below. They are for the scope check tests.
import fs from "node:fs";
const mode = process.env.FAKE_MODE || "ok";
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (n) => {
  // Each answer carries token counts, so the cost estimate of a cut-off run can be tested.
  const usage = { input_tokens: 10, output_tokens: 50, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 };
  out({ type: "assistant", message: { id: `m${n}`, model: "claude-sonnet-5", usage, content: [{ type: "tool_use", name: "Read", input: { file_path: "brief.md" } }] } });
  out({ type: "user", message: { content: [{ type: "tool_result" }] } });
};
out({ type: "system", subtype: "init" });
if (mode === "slow") for (let n = 0; ; n++) (step(n), await sleep(1000));
if (mode === "turns") for (let n = 0; n < 500; n++) (step(n), await sleep(20));
for (let n = 0; n < 3; n++) (step(n), await sleep(300));
if (mode === "outside") fs.appendFileSync("app/globals.css", "\n/* fake-claude: an edit outside the flagged blocks */\n");
// "css-move": a CSS-only edit that pushes the blocks of the second section down the page.
if (mode === "css-move") fs.appendFileSync("app/globals.css", "\n/* fake-claude: css-move */\nmain > section:nth-of-type(2) { padding-top: 30rem; }\n");
// "inside": changes the words inside the Magnetic block of the starter page.
if (mode === "inside") fs.writeFileSync("app/page.tsx", fs.readFileSync("app/page.tsx", "utf8").replace("Call to action", "Call to action, changed by the stub"));
// "after-tag": adds a line right after the closing tag of the PinScrub block.
if (mode === "after-tag") fs.writeFileSync("app/page.tsx", fs.readFileSync("app/page.tsx", "utf8").replace("</PinScrub>", '</PinScrub>\n      <p className="sr-only">Added after the block by the stub.</p>'));
out({ type: "result", subtype: "success", is_error: false, result: "Fake build finished.", total_cost_usd: mode === "cost" ? 99 : 0.01, num_turns: 4 });
