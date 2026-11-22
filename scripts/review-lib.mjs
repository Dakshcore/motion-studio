// The review record of a site: sites/<name>/review.json, and what is worked out from it.
//
// review.json:
//   status     draft | in-review | fixes-requested | approved | published
//   notes      [{ id, pass, x, y, text, block, resolved }]   x and y are percent of the screenshot
//   approvals  [{ ts, action }]                              every change of status, newest last
//   fixJobs    [{ id, ts, state, flagged }]                  state: queued | running | done | failed | failed-budget | stopped
//
// A site made before the publish gate (no site.config.json) is read-only here.
import fs from "node:fs";
import path from "node:path";
import { buildDir, git, readJson, siteDir, writeJson } from "./lib.mjs";
import { scan, syncPlaceholders } from "./placeholders.mjs";

export const STATUSES = ["draft", "in-review", "fixes-requested", "approved", "published"];
export const PASSES = ["desktop-motion", "desktop-reduce", "iphone13-motion", "iphone13-reduce"];

export const reviewFile = (name) => path.join(siteDir(name), "review.json");
export const readOnly = (name) => !fs.existsSync(path.join(siteDir(name), "site.config.json"));

export function readReview(name) {
  const file = readJson(reviewFile(name), {}) ?? {};
  return {
    status: STATUSES.includes(file.status) ? file.status : "draft",
    notes: Array.isArray(file.notes) ? file.notes : [],
    approvals: Array.isArray(file.approvals) ? file.approvals : [],
    fixJobs: Array.isArray(file.fixJobs) ? file.fixJobs : [],
  };
}

export const writeReview = (name, review) => writeJson(reviewFile(name), review);

/** Changes the status and writes the change down with its time. */
export function setStatus(name, status, action = status) {
  const review = readReview(name);
  review.status = status;
  review.approvals.push({ ts: new Date().toISOString(), action });
  writeReview(name, review);
  return review;
}

export function setJobState(name, id, state) {
  const review = readReview(name);
  const job = review.fixJobs.find((j) => j.id === id);
  if (!job) return;
  job.state = state;
  writeReview(name, review);
}

// ---------------------------------------------------------------- history

const historyFile = (name) => path.join(buildDir(name), "history.json");

/** Every finished run of this site, oldest first. A site from before the history has its one result. */
export function history(name) {
  const list = readJson(historyFile(name));
  if (Array.isArray(list)) return list;
  const one = readJson(path.join(buildDir(name), "result.json"));
  return one ? [one] : [];
}

export function appendHistory(name, entry) {
  const list = history(name).filter((e) => e.finished !== entry.finished);
  list.push(entry);
  writeJson(historyFile(name), list);
}

// ---------------------------------------------------------------- gates

export const qaReport = (name) => readJson(path.join(buildDir(name), "qa", "report.json"));

/** Every QA fault of the latest report: { pass, kind, block, text }. */
export function qaProblems(report) {
  if (!report) return [];
  const out = [];
  if (report.error) out.push({ pass: "all", kind: "error", block: "page", text: report.error });
  for (const p of Array.isArray(report.passes) ? report.passes : []) {
    const list = Array.isArray(p.problems) ? p.problems : (p.failures ?? []).map((text) => ({ kind: "fault", block: "page", text }));
    for (const item of list) out.push({ pass: p.id, kind: item.kind, block: item.block || "page", text: item.text });
  }
  return out;
}

/** The placeholder list. Brought in line with the source first, unless the site is read-only. */
export function placeholders(name) {
  if (!readOnly(name) && fs.existsSync(path.join(siteDir(name), "placeholders.json"))) return syncPlaceholders(siteDir(name)).placeholders;
  const list = readJson(path.join(siteDir(name), "placeholders.json"), []);
  return Array.isArray(list) ? list : [];
}

/** What stands between this site and an approval. */
export function gates(name) {
  const report = qaReport(name);
  const open = placeholders(name).filter((e) => e.status !== "resolved");
  const notes = readReview(name).notes.filter((n) => !n.resolved);
  const reasons = [];
  if (readOnly(name)) reasons.push("This site was made before the review system. It is read-only here.");
  if (!report) reasons.push("There is no QA report.");
  else if (report.pass !== true) reasons.push("The latest QA report failed.");
  if (!fs.existsSync(path.join(siteDir(name), "placeholders.json"))) reasons.push("placeholders.json is missing.");
  if (open.length) reasons.push(`${open.length} placeholder${open.length === 1 ? " is" : "s are"} unresolved.`);
  if (notes.length) reasons.push(`${notes.length} note${notes.length === 1 ? " is" : "s are"} unresolved.`);
  return { qaPass: report?.pass === true, openPlaceholders: open.length, openNotes: notes.length, reasons, canApprove: reasons.length === 0 };
}

// ---------------------------------------------------------------- git

/** The commit of the latest snapshot with this label for this site, or "". */
export function lastSnapshot(label, name) {
  const r = git("log", "-1", "--format=%H", `--grep=^${label} ${name} `);
  return r.status === 0 ? r.stdout.trim() : "";
}

/** Files of the site that differ from a commit: [{ file, added, removed }]. */
export function diffSummary(name, base) {
  if (!base) return { base: "", files: [], error: "There is no pre-build snapshot of this site." };
  const r = git("diff", "--numstat", base, "--", `sites/${name}`);
  if (r.status !== 0) return { base, files: [], error: (r.stderr || "git diff failed").trim().slice(0, 300) };
  const files = r.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [added, removed, file] = line.split("\t");
      return { file: file.replace(`sites/${name}/`, ""), added: Number(added) || 0, removed: Number(removed) || 0 };
    });
  return { base, files, error: "" };
}

// ---------------------------------------------------------------- scope of a fix

const IGNORED = new Set(["brief.md", "placeholders.json", "review.json"]);
const IMPORT_LINE = /^\s*(import\b.*|\}\s*from\s.*|[A-Za-z0-9_$,\s]+,?|)$/;

/* Which block each line of a page file belongs to: the block whose tag opens last before it. */
function owners(text, blocks) {
  const tags = [];
  for (const block of blocks) {
    for (const m of text.matchAll(new RegExp(`<${block}[\\s/>]`, "g"))) tags.push({ line: text.slice(0, m.index).split("\n").length, block });
  }
  tags.sort((a, b) => a.line - b.line);
  return (line) => tags.filter((t) => t.line <= line).pop()?.block ?? "page";
}

/**
 * Compares two commits and says which blocks the changes sit in. `flagged` is the list of
 * blocks the fix was asked to touch ("page" stands for anything outside a block).
 * This is advice, not proof: see `limits` in the report.
 */
export function scopeReport(name, pre, post, flagged, job = "") {
  const prefix = `sites/${name}/`;
  const blocks = scan(siteDir(name)).blocksUsed;
  const allBlocks = (() => {
    try {
      return fs.readdirSync(path.join(siteDir(name), "motion")).filter((f) => /^[A-Z].*\.tsx$/.test(f)).map((f) => f.replace(/\.tsx$/, ""));
    } catch {
      return blocks;
    }
  })();
  const flaggedSet = new Set(flagged);
  const changes = [];
  const names = git("diff", "--name-only", pre, post, "--", `sites/${name}`);
  const files = names.status === 0 ? names.stdout.split("\n").filter(Boolean) : [];

  for (const full of files) {
    const file = full.replace(prefix, "");
    if (IGNORED.has(file)) continue;
    if (file.startsWith("motion/")) {
      const base = path.basename(file).replace(/\.tsx?$/, "");
      const block = allBlocks.includes(base) ? base : "motion";
      changes.push({ file, block, lines: "", inScope: flaggedSet.has(block), why: "a block's own code changed" });
      continue;
    }
    if (!/^(app|components)\/.*\.(tsx|jsx|mdx?)$/.test(file)) {
      changes.push({ file, block: "page", lines: "", inScope: flaggedSet.has("page"), why: "a file outside any block changed" });
      continue;
    }
    const after = git("show", `${post}:${full}`);
    const text = after.status === 0 ? after.stdout : "";
    const lines = text.split("\n");
    const ownerOf = owners(text, allBlocks);
    const hunks = git("diff", "-U0", pre, post, "--", full);
    const seen = new Map();
    for (const m of (hunks.stdout || "").matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const start = Math.max(1, Number(m[1]));
      const count = m[2] === undefined ? 1 : Number(m[2]);
      const end = count === 0 ? start : start + count - 1;
      const onlyImports = count > 0 && lines.slice(start - 1, end).every((l) => IMPORT_LINE.test(l)) && ownerOf(start) === "page";
      for (let line = start; line <= end; line++) {
        const block = onlyImports ? "imports" : ownerOf(line);
        const range = seen.get(block);
        if (range) range[1] = line;
        else seen.set(block, [start, line]);
      }
    }
    for (const [block, [a, b]] of seen) {
      changes.push({ file, block, lines: a === b ? String(a) : `${a}-${b}`, inScope: block === "imports" || flaggedSet.has(block), why: "" });
    }
  }

  const outside = changes.filter((c) => !c.inScope);
  const report = {
    site: name,
    job,
    pre,
    post,
    checked: new Date().toISOString(),
    flagged: [...flaggedSet],
    changes,
    outside,
    warning: outside.length > 0,
    limits:
      "Advice only. A changed line is given to the block whose tag opens last before it in the file, so text after a block closes, " +
      "and blocks nested in other blocks, can be given to the wrong block. Changes to shared files (CSS, layout) count as \"page\". " +
      "A note with no block tag flags \"page\". It does not judge whether a change inside a flagged block was the one asked for.",
  };
  writeJson(path.join(buildDir(name), "scope-report.json"), report);
  return report;
}
