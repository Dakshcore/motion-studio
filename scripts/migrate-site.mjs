// Brings a site made before the publish gate up to date, without touching its pages.
//   npm run migrate -- <name>             do it
//   npm run migrate -- <name> --dry-run   say what it would do, change nothing
//
// It adds only what is missing:
//   site.config.json   { "indexable": false }
//   app/robots.ts      reads the config
//   app/layout.tsx     one import and one `robots:` line that read the config
//   placeholders.json  every [CLIENT: ...] marker in brief.md and in the source
//   review.json        status "draft"
// A git snapshot is committed before and after. It never changes app/page.tsx, any other
// page, the CSS, the blocks or the brief.
import fs from "node:fs";
import path from "node:path";
import { head, readJson, root, siteDir, snapshot, validName, writeJson } from "./lib.mjs";
import { scan, syncPlaceholders } from "./placeholders.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) fail("Give an existing site: npm run migrate -- <name> [--dry-run]");

const dir = siteDir(name);
const template = path.join(root, "template");
const steps = []; // { what, run }
const warnings = [];
const add = (what, run) => steps.push({ what, run });

// 1. The search engine switch.
const configFile = path.join(dir, "site.config.json");
if (typeof readJson(configFile)?.indexable !== "boolean") {
  add("add site.config.json with indexable: false", () => writeJson(configFile, { indexable: false }));
}

// 2. robots.ts.
const robotsFile = path.join(dir, "app", "robots.ts");
if (!fs.existsSync(robotsFile)) {
  add("add app/robots.ts (copied from template/)", () => fs.copyFileSync(path.join(template, "app", "robots.ts"), robotsFile));
}

// 3. The layout reads the switch.
const IMPORT = 'import site from "../site.config.json";';
const ROBOTS = "  // Hidden from search engines until the site is published. See site.config.json.\n  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },";
const layoutFile = path.join(dir, "app", "layout.tsx");
const layout = fs.existsSync(layoutFile) ? fs.readFileSync(layoutFile, "utf8") : "";
if (!layout) {
  warnings.push("app/layout.tsx is missing. The robots line could not be added.");
} else if (!layout.includes("site.indexable")) {
  const lines = layout.split("\n");
  const open = lines.findIndex((l) => /^export const metadata\b.*=\s*\{\s*$/.test(l));
  const close = open === -1 ? -1 : lines.findIndex((l, i) => i > open && /^\};?\s*$/.test(l));
  const lastImport = lines.reduce((at, l, i) => (/^import\s/.test(l) ? i : at), -1);
  if (open === -1 || close === -1 || lastImport === -1 || lastImport > open) {
    warnings.push("app/layout.tsx does not have a plain `export const metadata = { ... }` block. Add the import and the robots line by hand (see template/app/layout.tsx).");
  } else {
    const oldRobots = lines.findIndex((l, i) => i > open && i < close && /^\s*robots\s*:/.test(l));
    const oneLine = oldRobots !== -1 && /,\s*$/.test(lines[oldRobots]);
    if (oldRobots !== -1 && !oneLine) {
      warnings.push("app/layout.tsx has a `robots:` entry that spans several lines. Replace it by hand (see template/app/layout.tsx).");
    } else {
      add(
        oldRobots !== -1
          ? `change app/layout.tsx: import the config and replace the fixed line \`${lines[oldRobots].trim()}\` with one that reads it`
          : "change app/layout.tsx: import the config and add a robots line that reads it",
        () => {
          const next = [...lines];
          if (oldRobots !== -1) next.splice(oldRobots, 1, ...ROBOTS.split("\n"));
          else next.splice(close, 0, ...ROBOTS.split("\n"));
          // Before the CSS import when that is last, so the imports stay in the template's order.
          const at = /^import\s+["']/.test(next[lastImport]) ? lastImport : lastImport + 1;
          if (!next.includes(IMPORT)) next.splice(at, 0, IMPORT);
          fs.writeFileSync(layoutFile, next.join("\n"));
        },
      );
    }
  }
}

// 4. Placeholders: markers in the brief, then markers in the source.
const placeholdersFile = path.join(dir, "placeholders.json");
if (!fs.existsSync(placeholdersFile)) {
  const brief = fs.existsSync(path.join(dir, "brief.md")) ? fs.readFileSync(path.join(dir, "brief.md"), "utf8") : "";
  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const fromBrief = [...new Set([...brief.matchAll(/\[CLIENT:\s*([^\]\n]+?)\s*\]/g)].map((m) => m[1]))].map((need) => ({ id: `brief-${slug(need)}`, block: "brief", need, status: "open" }));
  const inSource = scan(dir).markers.length;
  add(`add placeholders.json (${fromBrief.length} from brief.md, ${inSource} from the source)`, () => {
    writeJson(placeholdersFile, fromBrief);
    syncPlaceholders(dir);
  });
}

// 5. The review record.
const reviewFile = path.join(dir, "review.json");
if (!fs.existsSync(reviewFile)) {
  add('add review.json with status "draft"', () =>
    writeJson(reviewFile, { status: "draft", notes: [], approvals: [{ ts: new Date().toISOString(), action: "migrated" }], fixJobs: [] }),
  );
}

// Things the owner should know, but that this script does not decide.
if (fs.existsSync(path.join(dir, ".vercel"))) {
  warnings.push("This site has a .vercel folder, so it has been deployed. After the migration it is noindex until it goes through `npm run publish`. A deploy made any other way would ship it hidden from search engines.");
}
if (!fs.existsSync(path.join(dir, "motion", "slots.json"))) {
  warnings.push("Its motion/ folder is older than the studio's (no slots.json, no data-block). Block targeting on the review page needs `npm run sync-blocks`, which this script does not run.");
}

console.log(`${dry ? "Dry run. " : ""}Migration of sites/${name}:`);
if (!steps.length) console.log("  Nothing to add. The site already has every file.");
for (const step of steps) console.log(`  ${dry ? "would" : "will"} ${step.what}`);
for (const warning of warnings) console.log(`  note: ${warning}`);
if (dry) {
  console.log("Nothing was changed.");
  process.exit(0);
}
if (!steps.length) process.exit(0);

const pre = snapshot("pre-migrate", name);
if (pre) fail(`No snapshot could be made, so nothing was changed: ${pre}`);
const before = head();
for (const step of steps) step.run();
const post = snapshot("post-migrate", name);
if (post) console.log(`  note: no post-migrate snapshot: ${post}`);
console.log(`Done. Snapshots: ${before.slice(0, 7)} (before), ${head().slice(0, 7)} (after). Now run: npm run qa -- ${name}`);
