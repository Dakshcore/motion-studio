#!/usr/bin/env node
// PreToolUse hook for the unattended site build (registered in studio/build-locks.json).
//
// Denies Edit, Write, MultiEdit and NotebookEdit when the real path of the target lies
// outside the folder the build was started in, or on one of the protected paths inside it.
// A denial is exit code 2 with the reason on stderr. Anything this script cannot
// understand is denied too.
import fs from "node:fs";
import path from "node:path";
import { GUARDED } from "./guarded.mjs";

const EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
// Inside the site folder, but not the build's to change: its own log and status, and the
// switch that lets search engines in. guarded.mjs lists the files that are protected as well
// because they decide what the build commands run.
const PROTECTED = [".studio-build", "site.config.json", "review.json", "placeholders.json"];

const deny = (reason) => {
  process.stderr.write(`Blocked by the studio build lock: ${reason}\n`);
  process.exit(2);
};

/** Real path of a file that may not exist yet: resolve the nearest folder that does. */
function realTarget(target) {
  let existing = target;
  const rest = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    rest.unshift(path.basename(existing));
    existing = parent;
  }
  return path.join(fs.realpathSync.native(existing), ...rest);
}

const fold = (p) => (process.platform === "win32" ? p.toLowerCase() : p);

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  deny("the hook could not read the tool call.");
}

if (!EDIT_TOOLS.has(input.tool_name)) process.exit(0);

// The launcher names the site folder. Without it, the scope is the session's working folder.
const scopeDir = process.env.STUDIO_BUILD_SCOPE || input.cwd || process.cwd();
const given = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
if (typeof given !== "string" || !given) deny("the tool call names no file.");

let scope;
let target;
try {
  scope = fs.realpathSync.native(scopeDir);
  target = realTarget(path.resolve(scopeDir, given));
} catch {
  deny("the path could not be resolved.");
}

const relative = path.relative(fold(scope), fold(target));
if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
  deny(`${given} is outside this site's folder. Only files inside ${scope} may be changed.`);
}
const top = relative.split(path.sep)[0];
if (PROTECTED.includes(top)) deny(`${top} is managed by the studio and may not be changed by the build.`);
// The files that decide what "npm run build" and "npm run lint" run, at the top of the folder.
if (!relative.includes(path.sep) && GUARDED.test(top)) {
  deny(`${top} decides what the build commands run, so the build may not change or create it. If the site needs a change there, say so in your summary for the owner.`);
}

process.exit(0);
