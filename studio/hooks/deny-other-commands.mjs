#!/usr/bin/env node
// PreToolUse hook for the unattended site build (registered in studio/build-locks.json).
//
// The build may run two shell commands: "npm run build" and "npm run lint", in the site's
// own folder. Each may send its output through tail or head. Every other command is denied,
// and so is the PowerShell tool. A command is also denied when the site's "build" or "lint"
// script is not the studio's own (see guarded.mjs). A denial is exit code 2 with the reason on stderr.
import fs from "node:fs";
import { scriptsProblem } from "./guarded.mjs";

const ALLOWED = /^npm run (build|lint)( 2>&1)?( \| (tail|head)( -n)? ?-?\d+)?$/;

const deny = (reason) => {
  process.stderr.write(`Blocked by the studio build lock: ${reason}\n`);
  process.exit(2);
};

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  deny("the hook could not read the tool call.");
}

if (input.tool_name !== "Bash") deny(`the ${input.tool_name} tool is not available to this build.`);

const command = String(input.tool_input?.command ?? "").trim();
if (!ALLOWED.test(command)) {
  deny('the only commands this build may run are exactly "npm run build" and "npm run lint", from the site folder, with no cd.');
}
// The two commands are only as safe as the scripts behind them.
const problem = scriptsProblem(process.env.STUDIO_BUILD_SCOPE || input.cwd || process.cwd());
if (problem) deny(`${problem} The build commands will not run until the owner puts it back.`);
process.exit(0);
