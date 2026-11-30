// The only way a site goes public.
//   npm run publish -- <name> --confirm            check, open the site to search engines, deploy
//   npm run publish -- <name> --confirm --dry-run  check only, change and deploy nothing
//
// It refuses, with a non-zero exit code, unless all of these hold:
//   1. --confirm is given.
//   2. The latest QA report (sites/<name>/.studio-build/qa/report.json) passed, is not
//      marked stale by a rollback, and the site's source has not changed since.
//   3. placeholders.json exists, every entry is "resolved", and no [CLIENT: ...] marker is
//      left in the source.
//   4. review.json says "approved", with the time of the approval.
// Only then does it set "indexable" in site.config.json and run the Vercel deploy from the
// site's folder. If the deploy fails, the site is hidden from search engines again.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildDir, lockPrint, readJson, siteDir, validName, writeJson } from "./lib.mjs";
import { syncPlaceholders } from "./placeholders.mjs";
import { readReview, setStatus } from "./review-lib.mjs";
import { platformProblem } from "./platform-lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");

const refuse = (reasons) => {
  console.error(`Not published: ${name ?? "no site given"}`);
  for (const reason of reasons) console.error(`  - ${reason}`);
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(siteDir(name))) refuse(["Give an existing site: npm run publish -- <name> --confirm"]);
if (!args.includes("--confirm")) refuse(["--confirm is missing. Publishing makes the site public, so it has to be asked for in full."]);

const dir = siteDir(name);
const reasons = [];

// 1. The site must have the switch this script flips.
const configFile = path.join(dir, "site.config.json");
const config = readJson(configFile);
const layout = fs.existsSync(path.join(dir, "app", "layout.tsx")) ? fs.readFileSync(path.join(dir, "app", "layout.tsx"), "utf8") : "";
if (!config || typeof config.indexable !== "boolean") {
  reasons.push("site.config.json is missing. This site was made before the publish gate. Copy site.config.json and app/robots.ts from template/ and add the robots line to app/layout.tsx.");
} else if (!layout.includes("site.indexable") || !fs.existsSync(path.join(dir, "app", "robots.ts"))) {
  reasons.push("app/layout.tsx or app/robots.ts no longer reads site.config.json, so the search engine switch would do nothing.");
}

if (config?.comments === true) reasons.push(`The comment widget is on. Turn it off, then run QA again: npm run preview -- ${name} --off`);

// A site that reads a content platform (WordPress, Shopify) must be connected, and the
// platform must answer now. A site that is not connected shows sample content, and that
// must never go public.
const platformReason = await platformProblem(config, name);
if (platformReason) reasons.push(platformReason);

// 2. QA.
const report = readJson(path.join(buildDir(name), "qa", "report.json"));
if (!report) {
  reasons.push(`There is no QA report. Run: npm run qa -- ${name}`);
} else if (report.stale) {
  reasons.push(`QA is out of date. ${report.stale.reason ?? ""} Run: npm run qa -- ${name}`);
} else if (report.pass !== true) {
  reasons.push(`The latest QA report failed. Fix the site, then run: npm run qa -- ${name}`);
} else {
  const checked = Date.parse(report.checked);
  let newest = 0;
  let newestFile = "";
  // Every file in the site folder that the build can read. Left out: what the build writes,
  // and the records that are not part of the built site.
  const skipDirs = new Set([".next", ".studio-build", "node_modules", ".git", ".vercel", "out"]);
  const skipFiles = new Set(["brief.md", "README.md", "review.json", "placeholders.json", "next-env.d.ts", "tsconfig.tsbuildinfo", ".gitignore"]);
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(file);
      } else if (entry.isFile() && !(folder === dir && skipFiles.has(entry.name))) {
        const time = fs.statSync(file).mtimeMs;
        if (time > newest) [newest, newestFile] = [time, path.relative(dir, file)];
      }
    }
  };
  walk(dir);
  if (!Number.isFinite(checked) || newest > checked) {
    reasons.push(`The site changed after its QA report (${newestFile}). Run: npm run qa -- ${name}`);
  }
  // The root lockfile decides which versions the build installs. The report holds a print
  // of it as this site saw it; other sites' entries are left out of the print.
  if ((report.lock ?? "") !== lockPrint(name)) {
    reasons.push(`package-lock.json changed after the QA report${report.lock ? "" : " (the report is from before this check existed)"}. Run: npm run qa -- ${name}`);
  }
}

// 3. Placeholders.
if (!fs.existsSync(path.join(dir, "placeholders.json"))) {
  reasons.push("placeholders.json is missing, so nothing says the client's content is complete.");
} else {
  const { placeholders } = syncPlaceholders(dir);
  const open = placeholders.filter((e) => e.status !== "resolved");
  if (open.length) {
    reasons.push(`${open.length} placeholder${open.length === 1 ? " is" : "s are"} still open:`);
    for (const e of open.slice(0, 12)) reasons.push(`    ${e.id}: ${e.need}`);
    reasons.push(`  Close a "brief-" entry with: npm run placeholders -- ${name} --resolve <id>`);
  }
}

// 4. Approval in the review dashboard, with the time it was given.
const review = readReview(name);
const approval = [...review.approvals].reverse().find((a) => a.action === "approved");
if (review.status !== "approved" || !approval?.ts) {
  reasons.push(`The site is not approved (status: ${review.status}). Approve it at http://localhost:3300/review/${name}`);
}

if (reasons.length) refuse(reasons);

if (dry) {
  console.log(`Dry run: ${name} passes every check. Nothing was changed or deployed.`);
  process.exit(0);
}

writeJson(configFile, { ...config, indexable: true });
console.log(`${name} is now open to search engines. Deploying with Vercel...`);
const deploy = spawnSync("npx vercel --prod", { cwd: dir, stdio: "inherit", shell: true });
if (deploy.status !== 0) {
  writeJson(configFile, { ...config, indexable: false });
  console.error("The deploy failed. The site is hidden from search engines again.");
  process.exit(deploy.status ?? 1);
}
setStatus(name, "published", "published");
console.log(`Published ${name}.`);
