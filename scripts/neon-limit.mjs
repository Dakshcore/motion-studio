// Give one site's contact form a rate limit that is counted in a Neon Postgres database.
//   npm run neon-limit -- <name> [--dry-run]
//
// The template's limit is counted in the server's memory, which is weak on a host that runs
// many copies of the site. This adds app/contact/limit-db.ts, points app/contact/action.ts at
// it and adds @neondatabase/serverless to the site's package.json. It never installs and
// never deploys: it prints what to run. No connection string is asked for or written anywhere.
// The client owns the Neon account and pastes DATABASE_URL into the host's settings.
import fs from "node:fs";
import path from "node:path";
import { readJson, root, siteDir, validName, writeJson } from "./lib.mjs";

const PACKAGE = "@neondatabase/serverless";
const VERSION = "1.2.2";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(siteDir(name))) fail("Give an existing site: npm run neon-limit -- <name>");
const dir = siteDir(name);
const actionFile = path.join(dir, "app", "contact", "action.ts");
const limitFile = path.join(dir, "app", "contact", "limit.ts");
const target = path.join(dir, "app", "contact", "limit-db.ts");
const packageFile = path.join(dir, "package.json");

if (!fs.existsSync(actionFile) || !fs.existsSync(limitFile)) {
  fail(`sites/${name} has no contact form (app/contact/action.ts and limit.ts). Nothing to limit.`);
}
if (fs.existsSync(target)) fail(`sites/${name} already has app/contact/limit-db.ts. Nothing changed.`);

const IMPORT = 'import { limited, visitorKey } from "./limit";';
const CALL = "if (limited(visitorKey((name) => incoming.get(name)))) {";
const action = fs.readFileSync(actionFile, "utf8");
if (!action.includes(IMPORT) || !action.includes(CALL)) {
  fail(`app/contact/action.ts of sites/${name} is not the template's any more, so it was not changed. Nothing changed.`);
}
const pkg = readJson(packageFile);
if (!pkg) fail(`sites/${name}/package.json could not be read. Nothing changed.`);

const next = action
  .replace(IMPORT, 'import { visitorKey } from "./limit";\nimport { rateLimit } from "./limit-db";')
  .replace(CALL, "if (await rateLimit(visitorKey((name) => incoming.get(name)))) {")
  .replace("See limit.ts for the two limits.", "See limit.ts for the two limits and limit-db.ts for where they are counted.");

const has = pkg.dependencies?.[PACKAGE];
console.log(`${dry ? "Would change" : "Changed"} sites/${name}:`);
console.log("  app/contact/limit-db.ts   new: the count in Neon, with the in-memory count as the fallback");
console.log("  app/contact/action.ts     calls rateLimit() instead of limited()");
console.log(has ? `  package.json              already has ${PACKAGE} ${has}` : `  package.json              adds ${PACKAGE} ${VERSION}`);

if (!dry) {
  fs.copyFileSync(path.join(root, "scripts", "neon-limit", "limit-db.ts"), target);
  fs.writeFileSync(actionFile, next);
  if (!has) {
    pkg.dependencies = Object.fromEntries(Object.entries({ ...pkg.dependencies, [PACKAGE]: VERSION }).sort(([a], [b]) => a.localeCompare(b)));
    writeJson(packageFile, pkg);
  }
}

console.log(`
Next, by hand:
  1. npm install                       (in the studio folder; it changes the root package-lock.json,
                                        so every site's QA report is out of date for publish)
  2. The client makes a project at neon.tech and copies its connection string.
  3. In Vercel: Project, Settings, Environment Variables, add DATABASE_URL with that string.
     Never put it in a file and never prefix it NEXT_PUBLIC_.
  4. npm run qa -- ${name}, then npm run security -- ${name}. The security check will print a
     Database note: that is this package.
Without DATABASE_URL the form counts in memory as before.`);
