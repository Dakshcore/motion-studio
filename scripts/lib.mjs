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

/** The environment for a build: none of the settings of the studio's dev server or of a Claude session. */
export function cleanEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|NODE_ENV$|__NEXT|NEXT_|TURBOPACK|PORT$)/i.test(key)) delete env[key];
  return env;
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
