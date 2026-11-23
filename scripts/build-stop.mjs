// Stops unattended jobs (builds and fix passes).
//   npm run build:stop             stop the running job and cancel every queued one
//   npm run build:stop -- <name>   the same, for one site only
import fs from "node:fs";
import path from "node:path";
import { alive, buildDir, killTree, readJson, root, validName, writeJson } from "./lib.mjs";
import { cancelQueued, readQueue, stopRunning } from "./queue.mjs";
import { appendHistory, readOnly, readReview, writeReview } from "./review-lib.mjs";

const wanted = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (wanted && !validName(wanted)) {
  console.error("That is not a site name.");
  process.exit(1);
}

const sites = wanted ? [wanted] : fs.readdirSync(path.join(root, "sites"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

/* A fix job that will not run: its review record goes back to "in-review". */
function closeFix(name, fixJob) {
  if (!fixJob || readOnly(name)) return;
  const review = readReview(name);
  const job = review.fixJobs.find((j) => j.id === fixJob);
  if (!job || (job.state !== "queued" && job.state !== "running")) return;
  job.state = "stopped";
  if (review.status === "fixes-requested") {
    review.status = "in-review";
    review.approvals.push({ ts: new Date().toISOString(), action: "fix-stopped" });
  }
  writeReview(name, review);
}

let stopped = 0;
// Queued jobs first, so the worker cannot start one while the running job is being stopped.
for (const job of cancelQueued(wanted)) {
  const statusFile = path.join(buildDir(job.site), "status.json");
  const status = readJson(statusFile);
  if (status?.queueId === job.id) writeJson(statusFile, { ...status, state: "stopped", phase: "finished", last: "", reason: "Cancelled with npm run build:stop before it started.", updated: new Date().toISOString() });
  closeFix(job.site, job.fixJob);
  stopped += 1;
  console.log(`Cancelled the queued ${job.kind} of ${job.site} (${job.id}). It will not start.`);
}

for (const name of sites) {
  const dir = buildDir(name);
  const statusFile = path.join(dir, "status.json");
  const status = readJson(statusFile);
  if (!status || status.state !== "running" || status.phase === "queued") continue;

  const wasAlive = alive(status.runnerPid) || alive(status.childPid);
  // The runner first, so it cannot start another step, then whatever it left behind.
  killTree(status.runnerPid);
  killTree(status.childPid);

  status.state = "stopped";
  status.phase = "finished";
  status.reason = wasAlive ? "Stopped with npm run build:stop." : "The build was no longer running.";
  status.last = "";
  status.updated = new Date().toISOString();
  writeJson(statusFile, status);
  stopRunning(name, status.reason);
  closeFix(name, status.job);
  if (!fs.existsSync(path.join(dir, "result.json"))) {
    const result = {
      site: name,
      kind: status.kind ?? "build",
      state: "stopped",
      reason: status.reason,
      blocksUsed: [],
      placeholders: readJson(path.join(root, "sites", name, "placeholders.json"), []),
      qaPass: null,
      cost: status.cost ?? 0,
      costReported: false,
      costEstimated: status.costEstimated ?? 0,
      tokens: status.tokens ?? null,
      answers: status.answers ?? 0,
      toolResults: status.toolResults ?? 0,
      duration: Math.round((Date.now() - Date.parse(status.started)) / 1000),
      turns: status.turns ?? 0,
      finished: new Date().toISOString(),
    };
    writeJson(path.join(dir, "result.json"), result);
    // The run history too, so the review page counts the estimated cost of a stopped run.
    appendHistory(name, result);
  }
  stopped += 1;
  console.log(`Stopped the build of ${name}.`);
}
if (!stopped) console.log(wanted ? `No job of ${wanted} is running or queued.` : "No job is running or queued.");
readQueue(); // starts the worker again if other sites still have jobs waiting
