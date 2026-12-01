// Files at the top of a site folder that decide what "npm run build" and "npm run lint"
// run, or that run as code themselves when those commands start. The unattended build may
// not change or create them: the edit hook denies it, the command hook checks the two
// scripts before every command, and the build runner puts back any that changed anyway.
import fs from "node:fs";
import path from "node:path";

export const GUARDED = /^(package\.json|package-lock\.json|\.npmrc|(next|eslint|postcss)\.config\.(ts|mts|js|mjs|cjs))$/i;

/** What the two commands must be. Every site and the template have exactly these. */
export const SCRIPTS = { build: "next build", lint: "eslint" };

/** Why the site's scripts may not be run, or "". */
export function scriptsProblem(dir) {
  let scripts;
  try {
    scripts = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts ?? {};
  } catch {
    return "package.json could not be read.";
  }
  for (const [name, command] of Object.entries(SCRIPTS)) {
    if (scripts[name] !== command) return `the "${name}" script in package.json is not "${command}".`;
  }
  for (const name of Object.keys(scripts)) {
    if (/^(pre|post)(build|lint)$/.test(name)) return `package.json has a "${name}" script, which would run with the command.`;
  }
  if (fs.existsSync(path.join(dir, ".npmrc"))) return "the site folder has an .npmrc file.";
  return "";
}

/** The guarded files a site folder has now: { name: contents }. */
export function readGuarded(dir) {
  const found = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && GUARDED.test(entry.name)) found[entry.name] = fs.readFileSync(path.join(dir, entry.name));
  }
  return found;
}

/**
 * Puts a site's guarded files back to how `before` (from readGuarded) had them: a changed
 * or deleted one is rewritten, a new one is removed. Returns the names it had to touch.
 */
export function restoreGuarded(dir, before) {
  const now = readGuarded(dir);
  const touched = [];
  for (const [name, contents] of Object.entries(before)) {
    if (!now[name] || !now[name].equals(contents)) {
      fs.writeFileSync(path.join(dir, name), contents);
      touched.push(name);
    }
  }
  for (const name of Object.keys(now)) {
    if (!(name in before)) {
      fs.rmSync(path.join(dir, name), { force: true });
      touched.push(name);
    }
  }
  return touched;
}
