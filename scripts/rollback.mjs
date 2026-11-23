// Puts one site's folder back to how it was before its latest build or fix.
//   npm run rollback -- <name>                the latest "pre-build" or "pre-fix" snapshot
//   npm run rollback -- <name> --to pre-build the latest snapshot with that label
//   npm run rollback -- <name> --dry-run      say what would change, change nothing
//
// Only sites/<name> is restored. Everything else in the repository, committed or not, is
// left as it is. History is not rewritten: the state before the rollback is committed as
// "pre-rollback" and the restored state as "post-rollback", so a rollback can be undone
// by hand from the log.
//
// After a rollback the records no longer describe the files, so they are put right:
//   - the QA report is marked stale (publish and approve refuse it until a new QA run),
//   - the scope report of the last fix is removed,
//   - review.json is kept as it was before the rollback, not restored: notes and history
//     are a record of the review, not part of the site. An approved or published site
//     goes back to "in-review", with a history entry.
import fs from "node:fs";
import path from "node:path";
import { buildDir, dirtyOutside, git, head, readJson, siteDir, snapshot, validName, writeJson } from "./lib.mjs";
import { readReview, setStatus } from "./review-lib.mjs";
import { activeJob } from "./queue.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");
const toAt = args.indexOf("--to");
const label = toAt >= 0 ? args[toAt + 1] : "";
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) fail("That site does not exist.");
if (label && !/^pre-(build|fix|migrate|sync)$/.test(label)) fail("--to takes pre-build, pre-fix, pre-migrate or pre-sync.");
if (activeJob(name)) fail("A job of this site is queued or running. Stop it first: npm run build:stop -- " + name);

const site = `sites/${name}`;
const pattern = label ? `^${label} ${name} ` : `^pre-(build|fix) ${name} `;
const found = git("log", "-1", "-E", "--format=%H %s", `--grep=${pattern}`);
const [target, ...subject] = found.status === 0 ? found.stdout.trim().split(" ") : [];
if (!target) fail(`There is no ${label || "pre-build or pre-fix"} snapshot of ${name}.`);

const diff = git("diff", "--name-status", target, "--", site);
const tracked = diff.stdout.split("\n").filter(Boolean);
const untracked = git("ls-files", "--others", "--exclude-standard", "--", site).stdout.split("\n").filter(Boolean);
console.log(`${dry ? "Dry run. " : ""}Rollback of ${site} to ${target.slice(0, 7)} (${subject.join(" ")}):`);
if (!tracked.length && !untracked.length) {
  console.log("  The folder already matches that snapshot. Nothing to do.");
  process.exit(0);
}
for (const line of tracked) console.log(`  ${dry ? "would restore" : "restoring"} ${line.replace(/\t/g, " ")}`);
for (const file of untracked) console.log(`  ${dry ? "would remove" : "removing"} new file ${file}`);
if (dry) {
  console.log("Nothing was changed.");
  process.exit(0);
}

const outside = dirtyOutside(name);
const pre = snapshot("pre-rollback", name);
if (pre) fail(`No snapshot could be made, so nothing was changed: ${pre}`);
const before = head();
const reviewFile = path.join(siteDir(name), "review.json");
const reviewBefore = fs.existsSync(reviewFile) ? fs.readFileSync(reviewFile) : null;
// With a source, restore also removes tracked files the snapshot does not have. The
// pre-rollback snapshot has just made every file of the folder tracked.
const restore = git("restore", `--source=${target}`, "--staged", "--worktree", "--", site);
if (restore.status !== 0) fail(`git restore failed, nothing was committed: ${(restore.stderr || "").trim()}`);
// The records, before the post-rollback snapshot so that it holds the true review state.
const what = subject.slice(0, 1).join("") || "a snapshot";
if (reviewBefore) {
  fs.writeFileSync(reviewFile, reviewBefore);
  const status = readReview(name).status;
  if (status === "approved" || status === "published") {
    setStatus(name, "in-review", `rollback to ${what} (was ${status})`);
    console.log(`  The site was ${status}. It is back in review.`);
  }
}
const reportFile = path.join(buildDir(name), "qa", "report.json");
const report = readJson(reportFile);
if (report) {
  writeJson(reportFile, { ...report, stale: { since: new Date().toISOString(), reason: `The site was rolled back to ${what} (${target.slice(0, 7)}) after this report.` } });
  console.log("  The QA report is marked out of date.");
}
for (const old of ["scope-report.json", "scope-visual"]) {
  if (fs.existsSync(path.join(buildDir(name), old))) {
    fs.rmSync(path.join(buildDir(name), old), { recursive: true, force: true });
    console.log(`  Removed ${old}: it described the fix that was rolled back.`);
  }
}
const post = snapshot("post-rollback", name);
if (post) console.log(`  note: no post-rollback snapshot: ${post}`);
console.log(`Done. Snapshots: ${before.slice(0, 7)} (before), ${head().slice(0, 7)} (after).`);
if (outside.length) console.log(`  ${outside.length} uncommitted file${outside.length === 1 ? "" : "s"} outside the site ${outside.length === 1 ? "was" : "were"} left alone.`);
console.log(`Now run: npm run qa -- ${name}`);
