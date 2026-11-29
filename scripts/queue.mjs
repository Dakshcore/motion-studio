// The job queue: studio/queue.json. Builds and fix passes, one at a time, in order.
//   node scripts/queue.mjs list     print the queue as JSON (also starts the worker if jobs wait)
//   node scripts/queue.mjs work     the worker: runs queued jobs until none is left
//   npm run queue -- prune [--dry-run]   remove old finished jobs and jobs of deleted sites
//
// A job is { id, site, kind, state, queuedAt, startedAt, finishedAt } plus what the runner
// needs (fixJob, stub) and the pid while it runs. States: queued, running, then done,
// failed, failed-budget, stopped or cancelled.
//
// The file is the queue. A queued job needs no process, so it survives a restart of the
// studio or of the computer: the next read starts a worker again. A job left "running"
// whose process has gone is marked "stopped" at the next read.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { alive, buildDir, readJson, root, siteDir, writeJson } from "./lib.mjs";

const queueFile = path.join(root, "studio", "queue.json");
const guard = path.join(root, "studio", ".queue-guard");
const KEEP_FINISHED = 30;
const ACTIVE = ["queued", "running"];

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/* Read, change and write the queue with no other process in between. */
function locked(change) {
  let held = false;
  for (let attempt = 0; attempt < 400 && !held; attempt++) {
    try {
      fs.mkdirSync(guard);
      held = true;
    } catch {
      // A guard left by a process that died is older than any honest hold.
      try {
        if (Date.now() - fs.statSync(guard).mtimeMs > 5000) fs.rmdirSync(guard);
      } catch {}
      pause(25);
    }
  }
  try {
    const file = readJson(queueFile, {}) ?? {};
    const queue = { worker: file.worker ?? null, jobs: Array.isArray(file.jobs) ? file.jobs : [] };
    const before = JSON.stringify(queue);
    const result = change(queue);
    const finished = queue.jobs.filter((j) => !ACTIVE.includes(j.state));
    if (finished.length > KEEP_FINISHED) {
      const drop = new Set(finished.slice(0, finished.length - KEEP_FINISHED).map((j) => j.id));
      queue.jobs = queue.jobs.filter((j) => !drop.has(j.id));
    }
    if (JSON.stringify(queue) !== before) writeJson(queueFile, queue);
    return result;
  } finally {
    if (held) fs.rmSync(guard, { recursive: true, force: true });
  }
}

const now = () => new Date().toISOString();
const end = (job, state, reason = "") => {
  job.state = state;
  job.finishedAt = now();
  if (reason) job.reason = reason;
  delete job.pid;
};

/* The site's own status file must not go on saying "running" for a job that has ended. */
function closeStatus(job, reason) {
  const statusFile = path.join(buildDir(job.site), "status.json");
  const status = readJson(statusFile);
  if (status?.state === "running" && status.queueId === job.id) {
    writeJson(statusFile, { ...status, state: "stopped", phase: "finished", last: "", reason: status.reason || reason, updated: now() });
  }
}

/* Jobs whose process has gone. Runs inside every read. */
function reconcile(queue) {
  for (const job of queue.jobs) {
    if (job.state === "running" && !alive(job.pid)) {
      end(job, "stopped", "Its process was gone at the next read of the queue.");
      closeStatus(job, job.reason);
    }
    // A job run by hand in a terminal waits in its own process.
    if (job.state === "queued" && job.foreground && !alive(job.foreground)) end(job, "cancelled", "The terminal that asked for it was closed.");
  }
  if (queue.worker && !alive(queue.worker.pid)) queue.worker = null;
}

/** The queue as it stands, after marking lost jobs. Starts a worker when jobs wait. */
export function readQueue({ start = true } = {}) {
  const queue = locked((q) => (reconcile(q), structuredClone(q)));
  if (start) ensureWorker(queue);
  return queue;
}

/** Adds a job at the end. `extra` holds fixJob, stub, stubMode or foreground. */
export function enqueue(site, kind, extra = {}) {
  const job = { id: `job-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`, site, kind, state: "queued", queuedAt: now(), startedAt: null, finishedAt: null, ...extra };
  locked((q) => (reconcile(q), q.jobs.push(job)));
  return job;
}

/** Whether a site has a job waiting or running. */
export const activeJob = (site, queue = readQueue({ start: false })) => queue.jobs.find((j) => j.site === site && ACTIVE.includes(j.state)) ?? null;

/** Called by the runner when it starts work. False when the job is no longer its to run. */
export function markRunning(id, pid) {
  return locked((q) => {
    const job = q.jobs.find((j) => j.id === id);
    if (!job || !ACTIVE.includes(job.state)) return false;
    job.state = "running";
    job.startedAt ??= now();
    job.pid = pid;
    return true;
  });
}

/** Called by the runner when it ends. */
export function markFinished(id, state, reason = "") {
  locked((q) => {
    const job = q.jobs.find((j) => j.id === id);
    if (job && ACTIVE.includes(job.state)) end(job, state, reason);
  });
}

/** Cancels the queued jobs of one site, or of every site. Returns the cancelled jobs. */
export function cancelQueued(site) {
  return locked((q) => {
    const hit = q.jobs.filter((j) => j.state === "queued" && (!site || j.site === site));
    for (const job of hit) end(job, "cancelled", "Cancelled with npm run build:stop before it started.");
    return structuredClone(hit);
  });
}

/** Marks the running job of a site as stopped (its process was just killed). */
export function stopRunning(site, reason) {
  locked((q) => {
    for (const job of q.jobs) if (job.state === "running" && job.site === site) end(job, "stopped", reason);
  });
}

/** True when it is this foreground job's turn: nothing runs and it is first in line. */
export function myTurn(id) {
  return locked((q) => {
    reconcile(q);
    if (q.jobs.some((j) => j.state === "running")) return false;
    return q.jobs.find((j) => j.state === "queued")?.id === id;
  });
}

/** How many days a finished job is kept: "queue.pruneDays" in studio/build-config.json. */
export function pruneDays() {
  const days = readJson(path.join(root, "studio", "build-config.json"), {})?.queue?.pruneDays;
  return typeof days === "number" && days >= 0 ? days : 14;
}

/**
 * Removes finished jobs older than the configured number of days, and finished jobs whose
 * site folder is gone. A queued or running job is never removed, whatever its site or age.
 */
export function prune({ dry = false, at = Date.now() } = {}) {
  const days = pruneDays();
  const limit = at - days * 24 * 60 * 60 * 1000;
  return locked((q) => {
    reconcile(q);
    const removed = [];
    const kept = [];
    for (const job of q.jobs) {
      let why = "";
      if (!ACTIVE.includes(job.state)) {
        if (!fs.existsSync(path.join(siteDir(job.site), "package.json"))) why = "its site no longer exists";
        else if (Date.parse(job.finishedAt ?? job.queuedAt) < limit) why = `finished more than ${days} day${days === 1 ? "" : "s"} ago`;
      }
      if (why) removed.push({ id: job.id, site: job.site, kind: job.kind, state: job.state, finishedAt: job.finishedAt, why });
      else kept.push(job);
    }
    if (!dry) q.jobs = kept;
    return { days, dry, removed, kept: kept.length, active: kept.filter((j) => ACTIVE.includes(j.state)).length };
  });
}

/** Starts the worker, cut loose from this process, unless one is alive or nothing waits. */
export function ensureWorker(queue = readQueue({ start: false })) {
  if (queue.worker || !queue.jobs.some((j) => j.state === "queued" && !j.foreground)) return;
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "work"], { cwd: root, detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

/* ------------------------------------------------------------------ the worker */

async function work() {
  // One worker. The claim is made under the guard, so two cannot both win.
  const mine = locked((q) => {
    reconcile(q);
    if (q.worker) return false;
    q.worker = { pid: process.pid, started: now() };
    return true;
  });
  if (!mine) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // One job at a time runs the agent. While a job is in its QA phase (browser and CPU, no
  // model), the next job of ANOTHER site may start: a build waits on the API, QA waits on
  // Playwright, so the two overlap. At most two jobs run, the queue file has this one writer,
  // and "queue.overlapQa": false in studio/build-config.json turns it off.
  const overlapQa = readJson(path.join(root, "studio", "build-config.json"), {})?.queue?.overlapQa !== false;
  const phaseOf = (site) => readJson(path.join(buildDir(site), "status.json"))?.phase;
  const live = new Set();

  const runJob = async (next) => {
    const args = [path.join(root, "scripts", "build-runner.mjs"), next.site, "--job", next.id];
    if (next.fixJob) args.push("--fix", next.fixJob);
    if (next.stub) args.push("--stub", next.stub);
    const env = { ...process.env };
    if (next.stubMode) env.FAKE_MODE = next.stubMode;
    else delete env.FAKE_MODE;
    await new Promise((resolve) => {
      const child = spawn(process.execPath, args, { cwd: root, env, stdio: "ignore", windowsHide: true });
      child.on("error", resolve);
      child.on("close", resolve);
    });
    // The runner marks its own end. If it was killed first, it never did.
    markFinished(next.id, "stopped", "The runner ended without finishing (killed or crashed).");
    closeStatus(next, "The runner ended without finishing (killed or crashed).");
  };

  try {
    for (;;) {
      const next = locked((q) => {
        reconcile(q);
        const first = q.jobs.find((j) => j.state === "queued");
        if (!first) return null;
        if (first.foreground) return "wait";
        const running = q.jobs.filter((j) => j.state === "running");
        if (running.length) {
          const free = overlapQa && running.length < 2 && running.every((j) => j.site !== first.site && phaseOf(j.site) === "qa");
          if (!free) return "wait";
        }
        // Claimed here, so a cancel that comes after this point has to stop a running job.
        first.state = "running";
        first.startedAt = now();
        first.pid = process.pid;
        return structuredClone(first);
      });
      if (next === null) {
        // Nothing queued. Stay while a started job runs: it may queue a look pass.
        if (!live.size) break;
        await Promise.race([...live, sleep(1000)]);
        continue;
      }
      if (next === "wait") {
        await sleep(1000);
        continue;
      }
      const task = runJob(next).finally(() => live.delete(task));
      live.add(task);
    }
  } finally {
    locked((q) => {
      if (q.worker?.pid === process.pid) q.worker = null;
    });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const command = process.argv[2];
  if (command === "work") await work();
  else if (command === "list") console.log(JSON.stringify({ ok: true, ...readQueue() }));
  else if (command === "prune") {
    const out = prune({ dry: process.argv.includes("--dry-run") });
    if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: true, ...out }));
    else {
      for (const j of out.removed) console.log(`${out.dry ? "would remove" : "removed"} ${j.id}  ${j.site} ${j.kind} ${j.state}: ${j.why}`);
      console.log(`${out.dry ? "Dry run. Would remove" : "Removed"} ${out.removed.length} job${out.removed.length === 1 ? "" : "s"}. ${out.kept} kept, ${out.active} of them queued or running. Finished jobs are kept for ${out.days} day${out.days === 1 ? "" : "s"}.`);
    }
  } else {
    console.error("Commands: list, work, prune [--dry-run].");
    process.exit(1);
  }
}
