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
import ts from "typescript";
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
  // The other pages of a site with more than one. The pass carries the page's address.
  for (const page of Array.isArray(report.pages) ? report.pages : []) {
    for (const p of page.passes ?? []) {
      for (const item of p.problems ?? []) out.push({ pass: `${p.id} ${page.route}`, route: page.route, kind: item.kind, block: item.block || "page", text: item.text });
    }
  }
  for (const f of report.assets?.failures ?? []) out.push({ pass: "all", kind: "video", block: "page", text: `video clip: ${f}` });
  for (const f of report.seo?.failures ?? []) out.push({ pass: "all", kind: "seo", block: "page", text: `link or SEO check: ${f}` });
  if (report.routesSkipped?.length) out.push({ pass: "all", kind: "not-checked", block: "page", text: `These pages were not checked (over qa.maxRoutes): ${report.routesSkipped.join(", ")}` });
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
  else if (report.stale) reasons.push(`QA is out of date. ${report.stale.reason ?? ""} Run: npm run qa -- ${name}`);
  else if (report.pass !== true) reasons.push("The latest QA report failed.");
  if (!fs.existsSync(path.join(siteDir(name), "placeholders.json"))) reasons.push("placeholders.json is missing.");
  if (open.length) reasons.push(`${open.length} placeholder${open.length === 1 ? " is" : "s are"} unresolved.`);
  if (notes.length) reasons.push(`${notes.length} note${notes.length === 1 ? " is" : "s are"} unresolved.`);
  return { qaPass: report?.pass === true && !report.stale, qaStale: Boolean(report?.stale), openPlaceholders: open.length, openNotes: notes.length, reasons, canApprove: reasons.length === 0 };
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

/*
  Which blocks each line of a page file sits in. The file is parsed with the TypeScript
  compiler, so each block has the exact first and last line of its JSX element. A line
  inside nested blocks gets the whole path, outermost first. A line in no block is "page".
  Returns (line) => { label: "Outer > Inner", names: ["Outer", "Inner"] }.
*/
export function blockSpans(text, blocks, fileName = "page.tsx") {
  const wanted = new Set(blocks);
  const spans = [];
  const kind = /\.jsx?$/.test(fileName) ? ts.ScriptKind.JSX : ts.ScriptKind.TSX;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const lineOf = (pos) => source.getLineAndCharacterOfPosition(pos).line + 1;
  const visit = (node, outer) => {
    let pathHere = outer;
    const tag = ts.isJsxElement(node) ? node.openingElement.tagName : ts.isJsxSelfClosingElement(node) ? node.tagName : null;
    if (tag) {
      const name = tag.getText(source).split(".").pop();
      if (wanted.has(name)) {
        pathHere = [...outer, name];
        spans.push({ start: lineOf(node.getStart(source)), end: lineOf(node.getEnd() - 1), names: pathHere });
      }
    }
    ts.forEachChild(node, (child) => visit(child, pathHere));
  };
  visit(source, []);
  return (line) => {
    // The innermost element that holds the line is the one with the longest path.
    let best = null;
    for (const span of spans) if (span.start <= line && line <= span.end && (!best || span.names.length > best.names.length)) best = span;
    return best ? { label: best.names.join(" > "), names: best.names } : { label: "page", names: ["page"] };
  };
}

/* Files the compiler cannot read (MDX): the block whose tag opens last before the line. */
function tagOwners(text, blocks) {
  const tags = [];
  for (const block of blocks) {
    for (const m of text.matchAll(new RegExp(`<${block}[\\s/>]`, "g"))) tags.push({ line: text.slice(0, m.index).split("\n").length, block });
  }
  tags.sort((x, y) => x.line - y.line);
  return (line) => {
    const block = tags.filter((x) => x.line <= line).pop()?.block ?? "page";
    return { label: block, names: [block] };
  };
}

/**
 * Compares two commits and says which blocks the changes sit in. `flagged` is the list of
 * blocks the fix was asked to touch ("page" stands for anything outside a block).
 * `visual` is the result of visualCheck (scripts/visual-diff.mjs), or null when it did not run.
 * This is advice, not proof: see `limits` in the report.
 */
export function scopeReport(name, pre, post, flagged, job = "", visual = null) {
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
    const exact = /\.(tsx|jsx)$/.test(file);
    const ownerOf = exact ? blockSpans(text, allBlocks, file) : tagOwners(text, allBlocks);
    const hunks = git("diff", "-U0", pre, post, "--", full);
    const seen = new Map();
    for (const m of (hunks.stdout || "").matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const start = Math.max(1, Number(m[1]));
      const count = m[2] === undefined ? 1 : Number(m[2]);
      const end = count === 0 ? start : start + count - 1;
      const onlyImports = count > 0 && lines.slice(start - 1, end).every((l) => IMPORT_LINE.test(l)) && ownerOf(start).label === "page";
      for (let line = start; line <= end; line++) {
        const owner = onlyImports ? { label: "imports", names: ["imports"] } : ownerOf(line);
        const range = seen.get(owner.label);
        if (range) range.last = line;
        else seen.set(owner.label, { first: line, last: line, names: owner.names });
      }
    }
    for (const [block, range] of seen) {
      // A line inside nested blocks is in scope when any block on its path was flagged.
      const inScope = block === "imports" || range.names.some((n) => flaggedSet.has(n));
      changes.push({ file, block, path: range.names, lines: range.first === range.last ? String(range.first) : `${range.first}-${range.last}`, inScope, why: exact ? "" : "matched by tag order, not parsed" });
    }
  }

  const outside = changes.filter((c) => !c.inScope);

  // Server-side code runs with the host's secrets and handles visitor input, so a human
  // reads every change to it before approving, whatever block it sits in.
  const SERVER_FILE = /(^|\/)(action|actions|middleware|proxy|route|limit)\.(ts|js|mjs)$|^(next\.config\.(ts|js|mjs)|package\.json|package-lock\.json)$|^app\/api\//;
  const serverFiles = [];
  for (const full of files) {
    const file = full.replace(prefix, "");
    if (IGNORED.has(file)) continue;
    let why = SERVER_FILE.test(file) ? "server, headers or build configuration" : "";
    if (!why && /\.(ts|tsx|js|jsx|mjs)$/.test(file)) {
      const after = git("show", `${post}:${full}`);
      if (after.status === 0 && /^\s*["']use server["']/m.test(after.stdout)) why = 'contains "use server"';
    }
    if (why) serverFiles.push({ file, why });
  }

  const report = {
    site: name,
    job,
    pre,
    post,
    checked: new Date().toISOString(),
    flagged: [...flaggedSet],
    changes,
    outside,
    serverFiles,
    serverReview: serverFiles.length ? "Server files touched. The owner must review these before approving." : "",
    visual,
    visualWarnings: visual?.warnings ?? [],
    warning: outside.length > 0 || serverFiles.length > 0 || (visual?.warnings?.length ?? 0) > 0,
    limits:
      "Advice only. Source: each changed line of a .tsx or .jsx file is given to the JSX element of the block it sits in, read with the " +
      "TypeScript compiler; a line inside nested blocks is in scope when any block on its path was flagged. Changes to shared files " +
      "(CSS, layout) count as \"page\". A note with no block tag flags \"page\". Visual: each block's box is compared in the QA " +
      "screenshots from before and after the fix. Animated blocks (shaders, video) can differ between two runs with no change at all, " +
      "and a block with no box in the QA report is not compared. Neither check judges whether a change inside a flagged block was the one asked for.",
  };
  writeJson(path.join(buildDir(name), "scope-report.json"), report);
  return report;
}
