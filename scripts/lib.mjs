// Shared by the build, QA, placeholder and publish scripts.
import fs from "node:fs";
import path from "node:path";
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

/*
  One job at a time, across every site. The lock is a file that names the process holding
  it. A lock whose process has gone is taken over.
*/
const lockFile = path.join(root, "studio", ".worker-lock.json");
export function takeWorkerLock(info) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, ...info }));
      fs.closeSync(fd);
      return true;
    } catch {
      const holder = readJson(lockFile);
      if (holder && alive(holder.pid) && holder.pid !== process.pid) return false;
      fs.rmSync(lockFile, { force: true });
    }
  }
  return false;
}
export function releaseWorkerLock() {
  if (readJson(lockFile)?.pid === process.pid) fs.rmSync(lockFile, { force: true });
}
/** Who holds the worker, or null. */
export function workerHolder() {
  const holder = readJson(lockFile);
  return holder && alive(holder.pid) ? holder : null;
}

/** Commits everything as a snapshot. Returns "" or the reason it could not. */
export function snapshot(label, name) {
  const top = git("rev-parse", "--show-toplevel");
  if (top.status !== 0 || path.resolve(top.stdout.trim()) !== path.resolve(root)) return "motion-studio is not its own git repository.";
  const add = git("add", "-A");
  if (add.status !== 0) return (add.stderr || "git add failed").trim();
  const commit = git("commit", "--allow-empty", "-q", "-m", `${label} ${name} ${new Date().toISOString()}`);
  return commit.status === 0 ? "" : (commit.stderr || commit.stdout || "git commit failed").trim();
}
