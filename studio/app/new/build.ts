import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { validSiteName } from "./brief-schema";

/*
  Starts and reads an unattended Claude Code build of one site.

  The build itself is scripts/build-runner.mjs. It runs as its own process, cut loose from
  the studio, so closing the studio does not end it. `npm run build:stop` does. The runner
  makes a snapshot commit before and after, runs `claude -p` in the site's folder under
  studio/build-locks.json, enforces the limits in studio/build-config.json, then runs the QA
  gate. This file only starts it and reads what it writes into sites/<name>/.studio-build/.
*/

const root = () => path.join(process.cwd(), "..");
const siteDir = (name: string) => path.join(root(), "sites", name);
const buildDir = (name: string) => path.join(siteDir(name), ".studio-build");

/** Starts the build in the background and returns at once. */
export function startBuild(name: string): { started: boolean; error?: string } {
  if (!validSiteName(name)) return { started: false, error: "Bad site name." };
  if (!fs.existsSync(path.join(root(), "studio", "build-locks.json"))) {
    return { started: false, error: "studio/build-locks.json is missing. The build will not run without its locks." };
  }
  // No shell, a fixed script, and a name that passed the pattern above.
  const run = spawnSync(process.execPath, [path.join(root(), "scripts", "build-runner.mjs"), name, "--detach"], {
    cwd: root(),
    encoding: "utf8",
    windowsHide: true,
  });
  try {
    const answer = JSON.parse((run.stdout || "").trim().split("\n").pop() || "");
    return answer.started ? { started: true } : { started: false, error: String(answer.error || "Could not start the build.") };
  } catch {
    return { started: false, error: (run.stderr || "Could not start the build.").trim().slice(0, 300) };
  }
}

export type QaPass = { id: string; pass: boolean; failures: string[]; screenshot: string; consoleErrors: number; failedRequests: number };

export type BuildStatus = {
  state: "none" | "running" | "done" | "failed" | "failed-budget" | "stopped";
  /** "snapshot", "build", "qa" or "finished". */
  phase: string;
  /** Number of actions (file reads, edits, commands) so far. */
  steps: number;
  turns: number;
  /** Model answers and tool results so far. maxTurns limits the tool results. */
  answers: number;
  toolResults: number;
  cost: number;
  /** Cost worked out from the tokens in the log. The only figure for a run that was cut off. */
  costEstimated: number;
  /** The latest action, in plain words. */
  last: string;
  /** Claude's closing summary, when done. */
  summary: string;
  /** Why it stopped, when it did not finish. */
  reason: string;
  started: string | null;
  limits: { maxTurns: number; maxCostUsd: number; maxMinutes: number } | null;
  /** The QA gate's verdict. Null until it has run. */
  qa: { pass: boolean; error: string; passes: QaPass[] } | null;
  placeholders: { open: number; total: number };
};

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const readJson = (file: string) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

export function readBuild(name: string): BuildStatus {
  const status: BuildStatus = {
    state: "none",
    phase: "",
    steps: 0,
    turns: 0,
    answers: 0,
    toolResults: 0,
    cost: 0,
    costEstimated: 0,
    last: "",
    summary: "",
    reason: "",
    started: null,
    limits: null,
    qa: null,
    placeholders: { open: 0, total: 0 },
  };
  if (!validSiteName(name)) return status;

  const list = readJson(path.join(siteDir(name), "placeholders.json"));
  if (Array.isArray(list)) {
    status.placeholders = { total: list.length, open: list.filter((e) => e?.status !== "resolved").length };
  }

  const file = readJson(path.join(buildDir(name), "status.json"));
  if (!file) return status;

  const states = ["running", "done", "failed", "failed-budget", "stopped"];
  status.state = states.includes(file.state) ? file.state : "failed";
  status.phase = String(file.phase ?? "");
  status.steps = Number(file.steps) || 0;
  status.turns = Number(file.turns) || 0;
  status.answers = Number(file.answers) || 0;
  status.toolResults = Number(file.toolResults) || 0;
  status.cost = Number(file.cost) || 0;
  status.costEstimated = Number(file.costEstimated) || 0;
  status.last = String(file.last ?? "");
  status.summary = String(file.summary ?? "");
  status.reason = String(file.reason ?? "");
  status.started = typeof file.started === "string" ? file.started : null;
  status.limits = file.limits ?? null;

  // The runner ended without writing an outcome: it crashed or was killed from outside.
  // A job waiting in studio/queue.json has no process yet. That is not a crash.
  const queued = () => {
    const jobs = readJson(path.join(root(), "studio", "queue.json"))?.jobs;
    return Array.isArray(jobs) && jobs.some((j) => j?.id === file.queueId && (j.state === "queued" || j.state === "running"));
  };
  if (status.state === "running" && !alive(Number(file.runnerPid)) && !queued()) {
    status.state = "failed";
    status.reason = "The build stopped without finishing.";
  }

  const report = status.state === "running" ? null : readJson(path.join(buildDir(name), "qa", "report.json"));
  if (report) {
    status.qa = {
      pass: report.pass === true,
      error: String(report.error ?? ""),
      passes: (Array.isArray(report.passes) ? report.passes : []).map((p: Record<string, unknown>) => ({
        id: String(p.id),
        pass: p.pass === true,
        failures: Array.isArray(p.failures) ? p.failures.map(String) : [],
        screenshot: String(p.screenshot ?? ""),
        consoleErrors: Array.isArray(p.consoleErrors) ? p.consoleErrors.length : 0,
        failedRequests: Array.isArray(p.failedRequests) ? p.failedRequests.length : 0,
      })),
    };
  }
  return status;
}

/** A QA screenshot of a site, or null. Only names the gate itself writes are accepted. */
export function readShot(name: string, file: string, set = "qa", page = ""): Buffer | null {
  if (!validSiteName(name) || !/^[a-z0-9-]{1,80}\.png$/.test(file)) return null;
  // A page other than the home page keeps its pictures in qa/pages/<slug>/.
  if (page && (set !== "qa" || !/^[A-Za-z0-9-]{1,80}$/.test(page))) return null;
  // "qa" is the last QA run, "scope" the before and after pictures of the last fix.
  const folder = set === "scope" ? "scope-visual" : "qa";
  try {
    return fs.readFileSync(path.join(buildDir(name), folder, ...(page ? ["pages", page] : []), file));
  } catch {
    return null;
  }
}
