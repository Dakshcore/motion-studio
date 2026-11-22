import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

/*
  Starts and reads an unattended Claude Code build of one site.

  The build is `claude -p` running inside the site's own folder. It may read and search
  anywhere, edit files in that folder only (acceptEdits covers the working folder, and Edit and
  Write are not allowed outside it), and run the build and lint scripts. No other shell
  commands, so it cannot deploy, commit or install. Its output is a stream of JSON lines in
  sites/<name>/.studio-build/log.jsonl, which `readBuild` turns into a status.
*/

export const SITE_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

const root = () => path.join(process.cwd(), "..");
const siteDir = (name: string) => path.join(root(), "sites", name);
const buildDir = (name: string) => path.join(siteDir(name), ".studio-build");

const TOOLS = ["Read", "Glob", "Grep", "Bash(npm run build)", "Bash(npm run lint)"];

const prompt = (name: string) => `Build this client site from brief.md. You are in the site's folder, sites/${name}, inside the motion-studio workspace.

Read ../../AGENTS.md first and follow it from step 2 to step 4.
- Where the brief says "not set", choose something that fits the rest of the brief.
- Set colours and type in app/globals.css and app/layout.tsx, then build app/page.tsx from the blocks in ./motion. Use the signature moment from the brief once.
- Write real first-draft copy for this client. No lorem ipsum, no invented numbers, client logos or testimonials.
- If a block needs a video or image the client has not supplied, do not use that block. Pick another.
- This is Next.js 16. Read ../../node_modules/next/dist/docs before using an API you are unsure of.
- Only change files inside this folder. Do not touch .studio-build. Do not deploy, commit, or install packages.
- The only commands you may run are exactly "npm run build" and "npm run lint", in this folder. Do not build, clean or inspect other sites.
- Run "npm run build" and "npm run lint" and fix problems until both pass. You cannot open a browser, so say that the motion was not checked by eye.
- Last, replace the "Open items" list in brief.md with what is still a placeholder or a guess.

End with a short plain summary: what you built, which choices you made for "not set" answers, and what the owner should check.`;

/** Starts the build in the background and returns at once. */
export function startBuild(name: string): { started: boolean; error?: string } {
  if (!SITE_NAME.test(name)) return { started: false, error: "Bad site name." };
  const dir = buildDir(name);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const out = fs.openSync(path.join(dir, "log.jsonl"), "w");
    const err = fs.openSync(path.join(dir, "error.txt"), "w");

    // The build runs as the user's own logged-in `claude`, not as part of whatever Claude
    // session started the studio, so none of that session's settings are passed on.
    const env = { ...process.env };
    // The studio's dev-server settings go too: with NODE_ENV=development, `next build` fails.
    for (const key of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|NODE_ENV$|__NEXT|NEXT_|TURBOPACK|PORT$)/i.test(key)) delete env[key];

    // The command line holds only fixed text. The prompt goes in through stdin.
    const command = [
      "claude -p --model sonnet --permission-mode acceptEdits --output-format stream-json --verbose",
      "--allowedTools",
      ...TOOLS.map((t) => `"${t}"`),
    ].join(" ");
    // Not detached: on Windows a detached child writes nothing to the log. The build therefore
    // lives as long as the studio server does.
    const child = spawn(command, { cwd: siteDir(name), env, shell: true, windowsHide: true, stdio: ["pipe", out, err] });
    child.on("error", () => {});
    child.stdin?.end(prompt(name));
    child.unref();
    fs.writeFileSync(path.join(dir, "pid"), String(child.pid ?? ""));
    fs.writeFileSync(path.join(dir, "started"), new Date().toISOString());
    return { started: true };
  } catch (e) {
    return { started: false, error: e instanceof Error ? e.message : "Could not start the build." };
  }
}

export type BuildStatus = {
  state: "none" | "running" | "done" | "failed";
  /** Number of actions (file reads, edits, commands) so far. */
  steps: number;
  /** The latest action, in plain words. */
  last: string;
  /** Claude's closing summary, when done. */
  summary: string;
  started: string | null;
};

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const describe = (tool: string, input: Record<string, unknown>) => {
  const file = typeof input.file_path === "string" ? input.file_path.replace(/\\/g, "/").split("/sites/").pop() : "";
  if (tool === "Bash") return `Running: ${String(input.command ?? "").slice(0, 80)}`;
  if (tool === "Read") return `Reading ${file || "a file"}`;
  if (tool === "Edit" || tool === "Write") return `Writing ${file || "a file"}`;
  return tool === "Glob" || tool === "Grep" ? "Searching the project" : tool;
};

export function readBuild(name: string): BuildStatus {
  const status: BuildStatus = { state: "none", steps: 0, last: "", summary: "", started: null };
  if (!SITE_NAME.test(name)) return status;
  const dir = buildDir(name);
  if (!fs.existsSync(path.join(dir, "log.jsonl"))) return status;

  const read = (file: string) => {
    try {
      return fs.readFileSync(path.join(dir, file), "utf8");
    } catch {
      return "";
    }
  };
  status.started = read("started") || null;
  status.state = "running";
  status.last = "Starting Claude Code";

  for (const line of read("log.jsonl").split("\n")) {
    if (!line.trim()) continue;
    let event: { type?: string; is_error?: boolean; result?: string; message?: { content?: unknown } };
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "assistant" && Array.isArray(event.message?.content)) {
      for (const part of event.message.content as Array<{ type?: string; name?: string; input?: Record<string, unknown> }>) {
        if (part.type === "tool_use" && part.name) {
          status.steps += 1;
          status.last = describe(part.name, part.input ?? {});
        }
      }
    }
    if (event.type === "result") {
      status.state = event.is_error ? "failed" : "done";
      status.summary = typeof event.result === "string" ? event.result : "";
      if (/not logged in/i.test(status.summary)) {
        status.summary = "Claude Code is not logged in on this computer. Open a terminal, run `claude`, type /login, then try again.";
      }
    }
  }

  // The process ended without a result line: it crashed or could not start.
  if (status.state === "running" && !alive(Number(read("pid")))) {
    status.state = "failed";
    status.summary = read("error.txt").trim().slice(0, 600) || "The build stopped without finishing.";
  }
  return status;
}
