// The review desk of a site, as a command. The studio's review page calls this.
//   npm run review -- state <name>                      everything the dashboard shows, as JSON
//   npm run review -- note-add <name>                   note from stdin: {"pass","x","y","text","block"}
//   npm run review -- note-resolve <name> <id>
//   npm run review -- placeholder-resolve <name> <id>   records who and when
//   npm run review -- approve <name>                    refuses while a gate is open
//   npm run review -- request-fixes <name> [--no-run] [--stub <script>]
//
// Every command prints one JSON object. Exit 1 means it refused: see "error".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { alive, buildDir, readJson, root, siteDir, validName, writeJson } from "./lib.mjs";
import { activeJob, readQueue } from "./queue.mjs";
import { scan } from "./placeholders.mjs";
import { PASSES, diffSummary, gates, history, lastSnapshot, placeholders, qaProblems, qaReport, readOnly, readReview, setStatus, writeReview } from "./review-lib.mjs";

const [command, name, ...rest] = process.argv.slice(2);
const out = (o) => {
  console.log(JSON.stringify(o));
  process.exit(o.ok === false ? 1 : 0);
};
const refuse = (error) => out({ ok: false, error });

if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) refuse("That site does not exist.");
const dir = siteDir(name);
const mustWrite = () => {
  if (readOnly(name)) refuse("This site was made before the review system. It is read-only here.");
};
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
const jobActive = () => activeJob(name)?.kind === "fix";

/* A job whose runner has gone without finishing (stopped, or the computer restarted). */
function reconcile() {
  if (readOnly(name)) return;
  const review = readReview(name);
  // Reading the queue marks dead jobs and starts the worker when jobs wait.
  const live = new Set(readQueue().jobs.filter((j) => j.site === name && (j.state === "queued" || j.state === "running")).map((j) => j.fixJob));
  const lost = review.fixJobs.filter((j) => (j.state === "queued" || j.state === "running") && j.queueId && !live.has(j.id));
  if (!lost.length) return;
  for (const job of lost) job.state = "stopped";
  if (review.status === "fixes-requested") {
    review.status = "in-review";
    review.approvals.push({ ts: new Date().toISOString(), action: "fix-stopped" });
  }
  writeReview(name, review);
}

function state() {
  reconcile();
  const report = qaReport(name);
  const runs = history(name);
  const status = readJson(path.join(buildDir(name), "status.json"));
  return {
    ok: true,
    name,
    readOnly: readOnly(name),
    review: readReview(name),
    qa: report,
    problems: qaProblems(report),
    placeholders: placeholders(name),
    blocksUsed: scan(dir).blocksUsed,
    history: runs,
    totalCost: runs.reduce((sum, r) => sum + (typeof r.cost === "number" ? r.cost : 0), 0),
    // Runs that were cut off report no cost. Theirs is estimated from the tokens in the log.
    totalEstimated: runs.reduce((sum, r) => sum + (!r.costReported && typeof r.costEstimated === "number" ? r.costEstimated : 0), 0),
    diff: diffSummary(name, lastSnapshot("pre-build", name)),
    gates: gates(name),
    job: status,
    jobRunning: status?.state === "running" && (alive(status.runnerPid) || Boolean(activeJob(name))),
    scope: readJson(path.join(buildDir(name), "scope-report.json")),
    queue: readQueue({ start: false }).jobs.filter((j) => j.state === "queued" || j.state === "running"),
  };
}

/* Any change to the notes or the placeholders takes back an approval. */
function reopen(review) {
  if (review.status !== "approved") return;
  review.status = "in-review";
  review.approvals.push({ ts: new Date().toISOString(), action: "in-review" });
}

if (command === "state") out(state());

if (command === "note-add") {
  mustWrite();
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    refuse("The note was not valid JSON.");
  }
  const text = typeof input.text === "string" ? input.text.trim() : "";
  const block = typeof input.block === "string" ? input.block : "";
  const num = (v) => (typeof v === "number" && v >= 0 && v <= 100 ? Math.round(v * 100) / 100 : null);
  const x = num(input.x);
  const y = num(input.y);
  if (!PASSES.includes(input.pass)) refuse("Unknown screenshot.");
  if (x === null || y === null) refuse("The position must be between 0 and 100 percent.");
  if (text.length < 1 || text.length > 500) refuse("A note needs 1 to 500 characters of text.");
  if (block && !scan(dir).blocksUsed.includes(block)) refuse(`This site does not use a block called "${block}".`);
  const review = readReview(name);
  const note = { id: newId("note"), pass: input.pass, x, y, text, block, resolved: false };
  review.notes.push(note);
  reopen(review);
  writeReview(name, review);
  out({ ok: true, note });
}

if (command === "note-resolve") {
  mustWrite();
  const review = readReview(name);
  const note = review.notes.find((n) => n.id === rest[0]);
  if (!note) refuse("No note with that id.");
  note.resolved = true;
  note.resolvedAt = new Date().toISOString();
  writeReview(name, review);
  out({ ok: true, note });
}

if (command === "placeholder-resolve") {
  mustWrite();
  const file = path.join(dir, "placeholders.json");
  const list = placeholders(name);
  const entry = list.find((e) => e.id === rest[0]);
  if (!entry) refuse("No placeholder with that id.");
  if (entry.id.startsWith("copy-") && entry.status !== "resolved") {
    refuse("Its [CLIENT: ...] marker is still in the site's source. It closes by itself once real content replaces the marker.");
  }
  entry.status = "resolved";
  entry.resolvedBy = os.userInfo().username;
  entry.resolvedAt = new Date().toISOString();
  writeJson(file, list);
  out({ ok: true, placeholder: entry });
}

if (command === "approve") {
  mustWrite();
  reconcile();
  if (jobActive(readReview(name))) refuse("A fix is still running.");
  const check = gates(name);
  if (!check.canApprove) refuse(check.reasons.join(" "));
  const review = setStatus(name, "approved", "approved");
  out({ ok: true, status: review.status, approval: review.approvals.at(-1) });
}

if (command === "request-fixes") {
  mustWrite();
  reconcile();
  const review = readReview(name);
  if (jobActive()) refuse("A fix is already queued or running for this site.");
  const status = readJson(path.join(buildDir(name), "status.json"));
  if ((status?.state === "running" && alive(status.runnerPid)) || activeJob(name)) refuse("A job for this site is already queued or running.");

  const problems = qaProblems(qaReport(name));
  const open = placeholders(name).filter((e) => e.status !== "resolved");
  const notes = review.notes.filter((n) => !n.resolved);
  if (!problems.length && !open.length && !notes.length) refuse("There is nothing to fix: no failing QA item, no open placeholder, no open note.");

  const lines = [
    `# Fix brief for ${name}`,
    "",
    `Written ${new Date().toISOString()}. Three sources: failing QA items, unresolved placeholders, review notes.`,
    "",
    "## Failing QA items",
    "",
    ...(problems.length ? problems.map((p) => `- [${p.pass}] block: ${p.block}. ${p.text}`) : ["None."]),
    "",
    "## Unresolved placeholders",
    "",
    "Fill one only if the real content is in brief.md or in a review note below. Otherwise leave its [CLIENT: ...] marker.",
    "",
    ...(open.length ? open.map((e) => `- ${e.id} (block: ${e.block}): ${e.need}`) : ["None."]),
    "",
    "## Review notes",
    "",
    "Each note was pinned on a screenshot. The position is in percent of the full-page screenshot, from its top left.",
    "",
    ...(notes.length ? notes.map((n) => `- ${n.id} [${n.pass}] at x ${n.x}%, y ${n.y}%, block: ${n.block || "none given"}. ${n.text.replace(/\s+/g, " ")}`) : ["None."]),
    "",
  ];
  fs.mkdirSync(buildDir(name), { recursive: true });
  fs.writeFileSync(path.join(buildDir(name), "fix-brief.md"), lines.join("\n"));

  const flagged = [...new Set([...problems.map((p) => p.block), ...open.map((e) => e.block || "page"), ...notes.map((n) => n.block || "page")])];
  const job = { id: newId("fix"), ts: new Date().toISOString(), state: "queued", flagged };
  review.fixJobs.push(job);
  review.status = "fixes-requested";
  review.approvals.push({ ts: job.ts, action: "fixes-requested" });
  writeReview(name, review);

  if (!rest.includes("--no-run")) {
    const stub = rest.includes("--stub") ? ["--stub", rest[rest.indexOf("--stub") + 1] ?? ""] : [];
    const run = spawnSync(process.execPath, [path.join(root, "scripts", "build-runner.mjs"), name, "--fix", job.id, "--detach", ...stub], { cwd: root, encoding: "utf8", windowsHide: true });
    let started = null;
    try {
      started = JSON.parse(run.stdout.trim().split("\n").pop());
    } catch {}
    const after = readReview(name);
    const mine = after.fixJobs.find((j) => j.id === job.id);
    if (started?.started) {
      mine.queueId = started.job;
      writeReview(name, after);
    } else {
      mine.state = "failed";
      after.status = "in-review";
      after.approvals.push({ ts: new Date().toISOString(), action: "in-review" });
      writeReview(name, after);
      refuse(started?.error || "The fix could not be started.");
    }
    job.queueId = started.job;
  }
  out({ ok: true, job, sources: { qa: problems.length, placeholders: open.length, notes: notes.length }, brief: `sites/${name}/.studio-build/fix-brief.md` });
}

refuse("Commands: state, note-add, note-resolve, placeholder-resolve, approve, request-fixes.");
