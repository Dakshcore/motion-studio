// Brings a site made before the publish gate up to date, without touching its pages.
//   npm run migrate -- <name>             do it
//   npm run migrate -- <name> --dry-run   say what it would do, change nothing
//   npm run migrate -- <name> --sync-blocks   then replace motion/ with the studio's blocks
//   npm run migrate -- <name> --sync-blocks --add-packages   also add the packages the
//                                             template lists and the site does not
//
// It adds only what is missing:
//   site.config.json   { "indexable": false }
//   app/robots.ts      reads the config
//   app/layout.tsx     one import and one `robots:` line that read the config
//   placeholders.json  every [CLIENT: ...] marker in brief.md and in the source
//   review.json        status "draft"
//   the comment widget "comments": false in site.config.json, motion/preview-comments.tsx,
//                      and the two lines in app/layout.tsx that render it while it is on
// A git snapshot is committed before and after. It never changes app/page.tsx, any other
// page, the CSS or the brief. The blocks change only with --sync-blocks, which does what
// `npm run sync-blocks` does and takes its own pair of snapshots (pre-sync, post-sync), so
// it can be rolled back alone: npm run rollback -- <name> --to pre-sync
// With --add-packages the missing entries go into the site's package.json at the
// template's versions, inside the same pair of snapshots. Nothing is ever installed here:
// the script prints the one command to run.
import fs from "node:fs";
import path from "node:path";
import { head, readJson, root, siteDir, snapshot, validName, writeJson } from "./lib.mjs";
import { scan, syncPlaceholders } from "./placeholders.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");
const withSync = args.includes("--sync-blocks");
const addPackages = args.includes("--add-packages");
const INSTALL = "npm install";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) fail("Give an existing site: npm run migrate -- <name> [--dry-run]");
if (addPackages && !withSync) fail("--add-packages goes with --sync-blocks: the packages are the ones the studio's blocks need.");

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

// 3b. The comment widget for preview deploys (npm run preview). Off until asked for.
if (typeof readJson(configFile)?.comments !== "boolean") {
  add('add "comments": false to site.config.json', () => writeJson(configFile, { ...(readJson(configFile) ?? { indexable: false }), comments: false }));
}
const widgetFile = path.join(dir, "motion", "preview-comments.tsx");
if (!fs.existsSync(widgetFile) && fs.existsSync(path.join(dir, "motion"))) {
  add("add motion/preview-comments.tsx (copied from the studio)", () => fs.copyFileSync(path.join(root, "studio", "motion", "preview-comments.tsx"), widgetFile));
}
if (layout && !layout.includes("site.comments")) {
  const WIDGET_IMPORT = 'import { PreviewComments } from "@/motion/preview-comments";';
  const smooth = layout.split("\n").filter((l) => /^\s*<SmoothScroll\s*\/>\s*$/.test(l));
  if (smooth.length !== 1 || !/^import\s/m.test(layout)) {
    warnings.push("app/layout.tsx has no single <SmoothScroll /> line, so the comment widget was not wired in. Add it by hand (see template/app/layout.tsx).");
  } else {
    add("change app/layout.tsx: render the comment widget while site.config.json has comments: true", () => {
      // Read again: the robots step above may have changed the file.
      const next = fs.readFileSync(layoutFile, "utf8").split("\n");
      const at = next.findIndex((l) => /^\s*<SmoothScroll\s*\/>\s*$/.test(l));
      const pad = next[at].match(/^\s*/)[0];
      next.splice(at + 1, 0, `${pad}{/* The client's comment widget, on a preview deploy only. See npm run preview. */}`, `${pad}{site.comments ? <PreviewComments site="${name}" /> : null}`);
      const firstImport = next.findIndex((l) => /^import\s/.test(l));
      const configImport = next.findIndex((l) => l.includes("site.config.json"));
      if (!next.includes(WIDGET_IMPORT)) next.splice(configImport !== -1 ? configImport : firstImport + 1, 0, WIDGET_IMPORT);
      fs.writeFileSync(layoutFile, next.join("\n"));
    });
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
// What sync-blocks would do to motion/: the folder is replaced by studio/motion.
const files = (folder, base = folder) =>
  !fs.existsSync(folder) ? [] : fs.readdirSync(folder, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(folder, e.name), base) : [path.relative(base, path.join(folder, e.name)).split(path.sep).join("/")]));
const studioMotion = path.join(root, "studio", "motion");
const siteMotion = path.join(dir, "motion");
const same = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));
const theirs = new Set(files(siteMotion));
const ours = files(studioMotion);
const syncList = [
  ...ours.filter((p) => !theirs.has(p)).map((p) => `add motion/${p}`),
  ...ours.filter((p) => theirs.has(p) && !same(path.join(studioMotion, p), path.join(siteMotion, p))).map((p) => `replace motion/${p}`),
  ...[...theirs].filter((p) => !ours.includes(p)).map((p) => `remove motion/${p} (not in the studio)`),
].sort();
let lacking = [];
const wanted = readJson(path.join(template, "package.json"), {})?.dependencies ?? {};
if (withSync) {
  // A block may import a package the older site does not list. Nothing is installed here.
  const need = Object.keys(readJson(path.join(template, "package.json"), {})?.dependencies ?? {});
  const has = { ...readJson(path.join(dir, "package.json"), {})?.dependencies, ...readJson(path.join(dir, "package.json"), {})?.devDependencies };
  lacking = need.filter((p) => !(p in has));
  if (lacking.length && !addPackages) warnings.push(`The site's package.json does not list ${lacking.join(", ")}, which the template lists for the blocks. Add them with --add-packages. Nothing is installed by this script.`);
} else if (!fs.existsSync(path.join(dir, "motion", "slots.json"))) {
  warnings.push("Its motion/ folder is older than the studio's (no slots.json, no data-block). Block targeting on the review page needs `npm run sync-blocks`, which this script runs only with --sync-blocks.");
}

console.log(`${dry ? "Dry run. " : ""}Migration of sites/${name}:`);
if (!steps.length) console.log("  Nothing to add. The site already has every file.");
for (const step of steps) console.log(`  ${dry ? "would" : "will"} ${step.what}`);
if (withSync) {
  if (!syncList.length) console.log("  sync-blocks: motion/ already matches the studio. Nothing to replace.");
  else console.log(`  sync-blocks ${dry ? "would" : "will"} change ${syncList.length} file${syncList.length === 1 ? "" : "s"} in motion/:`);
  for (const line of syncList) console.log(`    ${dry ? "would" : "will"} ${line}`);
}
const doPackages = withSync && addPackages && lacking.length > 0;
if (withSync && addPackages) {
  if (!lacking.length) console.log("  add-packages: package.json already lists every package the template lists.");
  else console.log(`  add-packages ${dry ? "would" : "will"} add ${lacking.length} entr${lacking.length === 1 ? "y" : "ies"} to package.json, at the template's versions:`);
  for (const p of lacking) console.log(`    ${dry ? "would" : "will"} add "${p}": "${wanted[p]}"`);
  if (lacking.length) console.log(`    No install is run. Afterwards, run it yourself in motion-studio: ${INSTALL}`);
}
for (const warning of warnings) console.log(`  note: ${warning}`);
if (dry) {
  console.log("Nothing was changed.");
  process.exit(0);
}
const doSync = withSync && (syncList.length > 0 || doPackages);
if (!steps.length && !doSync) process.exit(0);

if (steps.length) {
  const pre = snapshot("pre-migrate", name);
  if (pre) fail(`No snapshot could be made, so nothing was changed: ${pre}`);
  const before = head();
  for (const step of steps) step.run();
  const post = snapshot("post-migrate", name);
  if (post) console.log(`  note: no post-migrate snapshot: ${post}`);
  console.log(`Migrated. Snapshots: ${before.slice(0, 7)} (before), ${head().slice(0, 7)} (after).`);
}
if (doSync) {
  const pre = snapshot("pre-sync", name);
  if (pre) fail(`No pre-sync snapshot could be made, so the blocks were not changed: ${pre}`);
  const before = head();
  if (syncList.length) {
    fs.rmSync(siteMotion, { recursive: true, force: true });
    fs.cpSync(studioMotion, siteMotion, { recursive: true });
  }
  if (doPackages) {
    // Only the "dependencies" key changes. Its entries are kept in name order, as npm writes them.
    const packageFile = path.join(dir, "package.json");
    const text = fs.readFileSync(packageFile, "utf8");
    const pkg = JSON.parse(text);
    const merged = { ...pkg.dependencies };
    for (const p of lacking) merged[p] = wanted[p];
    pkg.dependencies = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    fs.writeFileSync(packageFile, (JSON.stringify(pkg, null, 2) + "\n").replace(/\n/g, eol));
  }
  const post = snapshot("post-sync", name);
  if (post) console.log(`  note: no post-sync snapshot: ${post}`);
  console.log(`${syncList.length ? "Blocks synced" : "Packages added"}. Snapshots: ${before.slice(0, 7)} (before), ${head().slice(0, 7)} (after). Undo: npm run rollback -- ${name} --to pre-sync`);
}
if (doPackages) console.log(`Added to package.json: ${lacking.join(", ")}. Nothing was installed. Now run: ${INSTALL}`);
console.log(`${doPackages ? "Then" : "Now"} run: npm run qa -- ${name}`);
