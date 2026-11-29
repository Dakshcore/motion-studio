// Shared by the build, QA, placeholder and publish scripts.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Folder names: lowercase words joined by single hyphens, 40 characters at most.
// The same rule is in studio/app/new/brief-schema.ts. Change both together.
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9]|node-modules|template|studio)$/;
export const validName = (name) => typeof name === "string" && name.length <= 40 && NAME.test(name) && !RESERVED.test(name);

export const siteDir = (name) => path.join(root, "sites", name);
export const buildDir = (name) => path.join(siteDir(name), ".studio-build");

/**
 * The pages of a site that have a fixed address: every page file under app/ whose path has no
 * [dynamic] part. "/" comes first. A (group) folder adds nothing to the address, and a
 * folder that starts with _ or @ is not a page.
 */
export function siteRoutes(dir) {
  const app = path.join(dir, "app");
  const routes = new Set();
  const dynamic = [];
  if (!fs.existsSync(app)) return ["/"];
  for (const entry of fs.readdirSync(app, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/^page\.(tsx|jsx|ts|js|mdx)$/.test(entry.name)) continue;
    const parts = path.relative(app, entry.parentPath).split(path.sep).filter(Boolean);
    if (parts.some((p) => p.startsWith("_") || p.startsWith("@"))) continue;
    const kept = parts.filter((p) => !/^\(.*\)$/.test(p));
    if (parts.some((p) => p.includes("["))) dynamic.push(kept);
    else routes.add("/" + kept.join("/"));
  }
  routes.add("/");
  // A [dynamic] page is checked at one sample address the brief gives, e.g.
  //   - Sample routes: /work/example, /blog/hello-world
  // An address counts only when it fits one of the site's dynamic page patterns.
  try {
    const brief = fs.readFileSync(path.join(dir, "brief.md"), "utf8");
    const line = /^[-*]\s*Sample routes:\s*(.+)$/im.exec(brief)?.[1] ?? "";
    for (const raw of line.split(",").map((x) => x.trim()).filter(Boolean)) {
      if (!/^\/[A-Za-z0-9._~\/-]*$/.test(raw) || raw.includes("..") || raw.includes("//")) continue;
      const segs = raw.split("/").filter(Boolean);
      const fits = dynamic.some((pat) => pat.length === segs.length && pat.every((seg, i) => (seg.startsWith("[") && seg.endsWith("]") ? true : seg === segs[i])));
      if (fits) routes.add("/" + segs.join("/"));
    }
  } catch {}
  return [...routes].sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a < b ? -1 : 1));
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

/** Writes through a temporary file so a reader never sees half a file. */
export function writeJson(file, value) {
  const text = JSON.stringify(value, null, 2) + "\n";
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch {
    fs.writeFileSync(file, text);
    fs.rmSync(tmp, { force: true });
  }
}

export function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Ends a process and everything it started. */
export function killTree(pid) {
  if (!alive(pid)) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
  }
}

/**
 * The environment for a build: an allowlist. Anything not named here (API keys, tokens,
 * cloud credentials, the studio's own dev-server and Claude session settings) is dropped,
 * so a build or a page rendered at build time cannot read or send it.
 */
const ENV_ALLOW = new Set(
  [
    "PATH", "PATHEXT", "COMSPEC", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "TEMP", "TMP", "TMPDIR",
    "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA",
    "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMDATA", "PROGRAMW6432",
    "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE", "LANG", "LC_ALL", "TERM", "SHELL", "USER", "LOGNAME",
  ].map((k) => k.toUpperCase()),
);
export function cleanEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) if (ENV_ALLOW.has(key.toUpperCase())) env[key] = value;
  return env;
}

/**
 * A SHA-256 of every file in a site that the build can read (path and bytes, sorted).
 * Same file set as the old mtime walk: what the build writes and the studio's own
 * records are left out. Unlike a modification time it cannot be fooled by touch,
 * clock skew or a checkout, and an edit that is undone gives the same hash again.
 */
export function sourceHash(name) {
  const dir = siteDir(name);
  const skipDirs = new Set([".next", ".studio-build", "node_modules", ".git", ".vercel", "out"]);
  const skipFiles = new Set(["brief.md", "README.md", "review.json", "placeholders.json", "next-env.d.ts", "tsconfig.tsbuildinfo", ".gitignore"]);
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(file);
      } else if (entry.isFile() && !(folder === dir && skipFiles.has(entry.name))) files.push(file);
    }
  };
  walk(dir);
  const rel = files.map((f) => path.relative(dir, f).split(path.sep).join("/")).sort();
  const h = crypto.createHash("sha256");
  for (const r of rel) h.update(r).update("\0").update(fs.readFileSync(path.join(dir, r))).update("\0");
  return h.digest("hex");
}

/**
 * Why the security check blocks a gate, as a list of reasons (empty when it is fine).
 * It must exist, have passed, and be newer than the QA report.
 */
export function securityProblems(name, qaChecked) {
  const sec = readJson(path.join(buildDir(name), "security.json"));
  const fix = `Run: npm run security -- ${name}`;
  if (!sec) return [`There is no security check. ${fix}`];
  const failed = (sec.results ?? []).filter((r) => r.kind === "FAIL");
  const out = [];
  if (sec.pass !== true || failed.length) out.push(`The security check failed${failed.length ? ` (${failed.length} item${failed.length > 1 ? "s" : ""})` : ""}. Fix the site, then ${fix.toLowerCase()}`);
  const secTime = Date.parse(sec.checked);
  const qaTime = Date.parse(qaChecked ?? "");
  if (!Number.isFinite(secTime) || (Number.isFinite(qaTime) && secTime < qaTime)) out.push(`The security check is older than the QA report. ${fix}`);
  if (sec.sourceHash && sec.sourceHash !== sourceHash(name)) out.push(`The site changed after the security check. ${fix}`);
  return out;
}

/**
 * The one place the limits are set: studio/build-config.json.
 * A fix pass ("fix") has its own, smaller limits under the "fix" key.
 */
export function buildConfig(kind = "build") {
  const fix = kind === "fix";
  const defaults = fix ? { model: "sonnet", maxTurns: 40, maxCostUsd: 2, maxMinutes: 8 } : { model: "sonnet", maxTurns: 90, maxCostUsd: 4, maxMinutes: 15 };
  const whole = readJson(path.join(root, "studio", "build-config.json"), {}) ?? {};
  const file = fix ? (whole.fix ?? {}) : whole;
  const num = (key) => (typeof file[key] === "number" && file[key] > 0 ? file[key] : defaults[key]);
  return {
    model: typeof whole.model === "string" && /^[a-z0-9.-]+$/.test(whole.model) ? whole.model : defaults.model,
    maxTurns: num("maxTurns"),
    maxCostUsd: num("maxCostUsd"),
    maxMinutes: num("maxMinutes"),
  };
}

/**
 * US dollars per million tokens for a model, from the "prices" key of
 * studio/build-config.json. A key matches when the model's name contains it. null when
 * no key matches: then no cost is estimated.
 */
export function priceFor(model) {
  const table = (readJson(path.join(root, "studio", "build-config.json"), {}) ?? {}).prices ?? {};
  const key = Object.keys(table).find((k) => String(model).includes(k));
  return key ? table[key] : null;
}

/** The cost of a token count { input, output, cacheRead, cacheWrite5m, cacheWrite1h } at a price row. */
export function estimateCost(tokens, price) {
  if (!price) return 0;
  const usd =
    tokens.input * (price.inputPerM ?? 0) +
    tokens.output * (price.outputPerM ?? 0) +
    tokens.cacheRead * (price.cacheReadPerM ?? 0) +
    tokens.cacheWrite5m * (price.cacheWrite5mPerM ?? 0) +
    tokens.cacheWrite1h * (price.cacheWrite1hPerM ?? 0);
  return Math.round(usd) / 1e6;
}

/**
 * Counts the tokens of a run from the events of its stream log. Feed it every event in
 * order. Token use is kept per model answer, by message id: the log repeats a message once
 * per part and its counts only grow, so the largest value seen is kept. The end of an
 * answer (message_delta) gives the cache writes as one number, without the split by
 * lifetime that the start gave, so that number is used only when no split was seen.
 */
export function tokenCounter(fallbackModel) {
  const usage = new Map();
  let model = "";
  let current = "";
  const count = (id, u) => {
    if (!id || !u) return;
    const seen = usage.get(id) ?? { split: false, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 } };
    const next = { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens };
    if (u.cache_creation) {
      seen.split = true;
      next.cacheWrite5m = u.cache_creation.ephemeral_5m_input_tokens;
      next.cacheWrite1h = u.cache_creation.ephemeral_1h_input_tokens;
    } else if (!seen.split) {
      next.cacheWrite5m = u.cache_creation_input_tokens;
    }
    for (const key of Object.keys(seen.tokens)) if (typeof next[key] === "number" && next[key] > seen.tokens[key]) seen.tokens[key] = next[key];
    usage.set(id, seen);
  };
  return {
    feed(event) {
      const piece = event?.type === "stream_event" ? String(event.event?.type ?? "") : "";
      if (piece === "message_start") {
        current = event.event.message?.id ?? "";
        if (event.event.message?.model) model = event.event.message.model;
        count(current, event.event.message?.usage);
      }
      if (piece === "message_delta") count(current, event.event.usage);
      if (event?.type === "assistant" && event.message?.id) {
        if (event.message.model) model = event.message.model;
        count(event.message.id, event.message.usage);
      }
    },
    totals() {
      const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };
      for (const one of usage.values()) for (const key of Object.keys(tokens)) tokens[key] += one.tokens[key];
      return { tokens, answers: usage.size, model: model || fallbackModel, costEstimated: estimateCost(tokens, priceFor(model || fallbackModel)) };
    },
  };
}

export const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024 });

/** The current commit, or "". */
export const head = () => {
  const r = git("rev-parse", "HEAD");
  return r.status === 0 ? r.stdout.trim() : "";
};

/**
 * Commits one site's folder as a snapshot, and nothing else. Work in progress elsewhere in
 * the repository, staged or not, is left exactly as it was. Returns "" or the reason it
 * could not.
 */
export function snapshot(label, name) {
  const top = git("rev-parse", "--show-toplevel");
  if (top.status !== 0 || path.resolve(top.stdout.trim()) !== path.resolve(root)) return "motion-studio is not its own git repository.";
  const site = `sites/${name}`;
  const message = `${label} ${name} ${new Date().toISOString()}`;
  const add = git("add", "-A", "--", site);
  if (add.status !== 0) return (add.stderr || "git add failed").trim();
  // "--only" commits the named folder and ignores whatever else is staged. Git refuses
  // that form when the folder has no change, so an unchanged site gets an empty commit
  // made from HEAD's own tree: the label still has to be findable in the log.
  const changed = git("diff", "--cached", "--quiet", "HEAD", "--", site).status !== 0;
  if (changed) {
    const commit = git("commit", "-q", "--only", "-m", message, "--", site);
    return commit.status === 0 ? "" : (commit.stderr || commit.stdout || "git commit failed").trim();
  }
  const tree = git("rev-parse", "HEAD^{tree}");
  const made = tree.status === 0 ? git("commit-tree", tree.stdout.trim(), "-p", "HEAD", "-m", message) : tree;
  if (made.status !== 0) return (made.stderr || "git commit-tree failed").trim();
  const moved = git("update-ref", "-m", `snapshot: ${message}`, "HEAD", made.stdout.trim());
  return moved.status === 0 ? "" : (moved.stderr || "git update-ref failed").trim();
}

/**
 * A print of the root package-lock.json as one site sees it: every package entry except
 * those of the other sites. Making or deleting another site does not change it; a changed
 * dependency does. "" when there is no readable lockfile.
 */
export function lockPrint(name) {
  const lock = readJson(path.join(root, "package-lock.json"));
  if (!lock?.packages) return "";
  const mine = `sites/${name}`;
  const other = (p) => typeof p === "string" && p.startsWith("sites/") && p !== mine && !p.startsWith(mine + "/");
  const kept = Object.entries(lock.packages).filter(([key, value]) => !other(key) && !(value?.link && other(value.resolved)));
  kept.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return crypto.createHash("sha256").update(JSON.stringify(kept)).digest("hex").slice(0, 16);
}

/** Uncommitted files outside one site's folder: ["M studio/app/page.tsx", ...]. */
export function dirtyOutside(name) {
  const r = git("status", "--porcelain", "--", ".", `:(exclude)sites/${name}`);
  if (r.status !== 0) return [];
  return r.stdout.split("\n").filter(Boolean).map((line) => `${line.slice(0, 2).trim()} ${line.slice(3)}`);
}
