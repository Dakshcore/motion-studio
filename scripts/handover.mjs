// The handover package: one folder (and one zip) the owner can give a client, so the
// client owns and runs the site without the studio.
//   node scripts/handover.mjs <name> [--draft] [--no-zip] [--verify] [--json]
//
//   --draft     go ahead even when a check fails. The README then starts with a "DRAFT: not
//               ready" section that lists what is open.
//   --no-zip    make the folder only.
//   --verify    copy the package to a temporary folder, run npm install and npm run build
//               there, and delete the folder. It proves the package builds with no studio
//               around it. It downloads packages (into the temporary folder only).
//   --json      print one JSON object instead of the short summary.
//
// --verify works in os.tmpdir(), or in the folder named by the environment variable
// HANDOVER_VERIFY_DIR. Next.js looks upward for lockfiles and proxy.ts, so a stray one in a
// parent of that folder can break the build. The output says so when it finds one.
//
// It refuses, with a non-zero exit code, unless all of these hold:
//   1. The site exists and is not read-only (it has a site.config.json).
//   2. The latest QA report passed, is not marked stale, and the site's source has not
//      changed since.
//   3. No placeholder is open.
//   4. review.json says "approved" or "published".
//
// Output: handover/<name>/ (made again each run) and handover/<name>.zip. Both are ignored
// by git. The site's own source is copied, never changed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { buildDir, cleanEnv, head, lockPrint, readJson, root, siteDir, validName, writeJson } from "./lib.mjs";
import { scan } from "./placeholders.mjs";
import { PASSES, placeholders, qaReport, readOnly, readReview } from "./review-lib.mjs";
import { platformProblem } from "./platform-lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const draft = args.includes("--draft");
const noZip = args.includes("--no-zip");
const verify = args.includes("--verify");
const asJson = args.includes("--json");

const say = (text = "") => {
  if (!asJson) console.log(text);
};

const refuse = (reasons, extra = [], hint = true) => {
  if (asJson) console.log(JSON.stringify({ ok: false, site: name ?? null, reasons, open: extra }));
  else {
    console.error(`Not packaged: ${name ?? "no site given"}`);
    for (const reason of reasons) {
      console.error(`  - ${reason}`);
      if (reason.endsWith(":")) for (const line of extra) console.error(`      ${line}`);
    }
    if (hint) console.error("  To make a draft package anyway: add --draft");
  }
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) refuse(["Give an existing site: node scripts/handover.mjs <name> [--draft] [--no-zip] [--verify]"], [], false);

const dir = siteDir(name);
const reasons = [];
const openList = [];
const readText = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
};

// 1. The site must be one the review system knows.
if (readOnly(name)) reasons.push("This site was made before the review system (no site.config.json). It is read-only here. Run: npm run migrate -- " + name);

// 2. QA.
const report = qaReport(name);
if (!report) {
  reasons.push(`There is no QA report. Run: npm run qa -- ${name}`);
} else if (report.stale) {
  reasons.push(`QA is out of date. ${report.stale.reason ?? ""} Run: npm run qa -- ${name}`.replace("  ", " "));
} else if (report.pass !== true) {
  reasons.push(`The latest QA report failed. Fix the site, then run: npm run qa -- ${name}`);
} else {
  // The source must not be newer than the report. Same files and rule as publish.mjs.
  const checked = Date.parse(report.checked);
  let newest = 0;
  let newestFile = "";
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
  if (!Number.isFinite(checked) || newest > checked) reasons.push(`The site changed after its QA report (${newestFile}). Run: npm run qa -- ${name}`);
  if ((report.lock ?? "") !== lockPrint(name)) reasons.push(`package-lock.json changed after the QA report. Run: npm run qa -- ${name}`);
}

// 3. Placeholders.
if (!fs.existsSync(path.join(dir, "placeholders.json"))) reasons.push("placeholders.json is missing, so nothing says the client's content is complete.");
const open = readOnly(name) ? [] : placeholders(name).filter((e) => e.status !== "resolved");
for (const e of open) openList.push(`${e.id}: ${e.need}`);
if (open.length) reasons.push(`${open.length} placeholder${open.length === 1 ? " is" : "s are"} still open:`);

// A site that reads a content platform and is not connected shows sample content.
const siteConfig = readJson(path.join(dir, "site.config.json"));
const wpAddress = siteConfig?.platform === "wordpress" && typeof siteConfig.wordpress?.url === "string" ? siteConfig.wordpress.url : "";
const shopAddress = siteConfig?.platform === "shopify" && typeof siteConfig.shopify?.url === "string" ? siteConfig.shopify.url : "";
const platformReason = await platformProblem(siteConfig, name, { ask: false });
if (platformReason) reasons.push(platformReason);

// 4. Approval.
const review = readReview(name);
if (review.status !== "approved" && review.status !== "published") reasons.push(`The site is not approved (status: ${review.status}). Approve it at http://localhost:3300/review/${name}`);

if (reasons.length && !draft) refuse(reasons, openList);

// ---------------------------------------------------------------- copy

const out = path.join(root, "handover");
const target = path.join(out, name);
const zipFile = path.join(out, `${name}.zip`);
fs.mkdirSync(out, { recursive: true });
fs.rmSync(target, { recursive: true, force: true });

const TOP_EXCLUDED = new Set([".next", ".studio-build", ".vercel", "out", "review.json", "placeholders.json", "brief.md", "README.md"]);
const ANY_EXCLUDED = new Set(["node_modules", ".git", "tsconfig.tsbuildinfo", "next-env.d.ts"]);
fs.cpSync(dir, target, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(dir, src);
    if (!rel) return true;
    if (ANY_EXCLUDED.has(path.basename(src))) return false;
    if (!rel.includes(path.sep) && TOP_EXCLUDED.has(rel)) return false;
    return true;
  },
});

// The copy must not turn the visitor comments on.
const warnings = [];
const copiedConfigFile = path.join(target, "site.config.json");
const copiedConfig = readJson(copiedConfigFile);
if (copiedConfig && Object.hasOwn(copiedConfig, "comments")) writeJson(copiedConfigFile, { ...copiedConfig, comments: false });

const listFiles = (base) => {
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) files.push(path.relative(base, file).split(path.sep).join("/"));
    }
  };
  walk(base);
  return files.sort();
};

// ---------------------------------------------------------------- does the copy stand alone?

const TEXT = /\.(tsx?|jsx?|mjs|cjs|mts|cts|css|json|mdx?)$/;
const REF = /["'`(]((?:\.{1,2}\/)+[^"'`)\s]*|\.\.(?:\/\.\.)*)["'`)]/g;
for (const rel of listFiles(target)) {
  if (!TEXT.test(rel) || rel === "package-lock.json") continue;
  const file = path.join(target, rel);
  if (fs.statSync(file).size > 1024 * 1024) continue;
  const text = readText(file);
  for (const m of text.matchAll(REF)) {
    const where = path.relative(target, path.resolve(path.dirname(file), m[1]));
    if (where === ".." || where.startsWith(".." + path.sep)) {
      const line = text.slice(0, m.index).split("\n").length;
      warnings.push(`${rel}:${line} reaches outside the folder: "${m[1]}"`);
    }
  }
}
const copiedPkg = readJson(path.join(target, "package.json"), {}) ?? {};
if (copiedPkg.workspaces) warnings.push('package.json has a "workspaces" setting. It only makes sense inside the studio.');
for (const group of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
  for (const [pkg, version] of Object.entries(copiedPkg[group] ?? {})) {
    if (/^(workspace:|file:|link:|\.\.?\/)/.test(String(version))) warnings.push(`package.json ${group}: "${pkg}" is "${version}", which points at a local folder.`);
  }
}
for (const rel of listFiles(target).filter((f) => /^next\.config\.[cm]?[jt]s$/.test(f))) {
  if (/outputFileTracingRoot|\broot\s*:/.test(readText(path.join(target, rel)))) warnings.push(`${rel} sets a root folder (outputFileTracingRoot or root). Check that it still points inside this folder.`);
}
if (!fs.existsSync(path.join(target, "package-lock.json"))) warnings.push("There is no package-lock.json in the package (the studio's lockfile covers every site). npm install picks the newest versions the ranges in package.json allow.");

// ---------------------------------------------------------------- screenshots

const shots = [];
for (const id of ["desktop-motion", "iphone13-motion"]) {
  const from = path.join(buildDir(name), "qa", `${id}.png`);
  if (!fs.existsSync(from)) continue;
  fs.mkdirSync(path.join(target, "screenshots"), { recursive: true });
  fs.copyFileSync(from, path.join(target, "screenshots", `${id}.png`));
  shots.push(`screenshots/${id}.png`);
}

// ---------------------------------------------------------------- README

// The route of each page.tsx under app: app/page.tsx is "/", app/about/page.tsx is "/about".
function routes() {
  const list = [];
  const appDir = path.join(target, "app");
  if (!fs.existsSync(appDir)) return list;
  for (const f of listFiles(appDir).filter((x) => /(^|\/)page\.tsx$/.test(x))) {
    const parts = f.split("/").slice(0, -1).filter((p) => !/^\(.*\)$/.test(p) && !p.startsWith("@"));
    list.push({ route: "/" + parts.join("/"), file: `app/${f}` });
  }
  return list.sort((a, b) => a.route.localeCompare(b.route));
}

/** The video notes, copied from AGENTS.md "Video from the generator". "" when they cannot be read. */
function videoNotes() {
  const text = readText(path.join(root, "AGENTS.md"));
  const at = text.indexOf("## Video from the generator");
  if (at === -1) return "";
  const rest = text.slice(at).split("\n").slice(1);
  const end = rest.findIndex((l) => l.startsWith("## "));
  const lines = (end === -1 ? rest : rest.slice(0, end)).filter((l) => !/^The user is building/.test(l) && !/^The clips in `studio/.test(l) && !/^Put the files in the site/.test(l));
  return lines.join("\n").trim();
}

const blocks = scan(dir).blocksUsed;
const slots = readJson(path.join(target, "motion", "slots.json"), {}) ?? {};
const pageRoutes = routes();
const devPort = /-p\s*(\d+)/.exec(copiedPkg.scripts?.dev ?? "")?.[1];
const created = new Date().toISOString();
const passNames = (report?.passes ?? []).map((p) => p.id);
const dependencyRows = (group) => Object.entries(copiedPkg[group] ?? {}).map(([pkg, version]) => `| ${pkg} | ${version} |`);
const has = (f) => fs.existsSync(path.join(target, f));

const md = [];
if (reasons.length) {
  md.push("# DRAFT: not ready", "");
  md.push("This package was made with `--draft`. It is not ready to hand over. These checks are open:", "");
  for (const r of reasons) md.push(`- ${r.replace(/:$/, ".")}`);
  if (open.length) {
    md.push("", "Open placeholders (text the client still has to supply):", "");
    for (const e of open) md.push(`- \`${e.id}\` (${e.block}): ${e.need}`);
  }
  md.push("", "---", "");
}
md.push(`# ${name}`, "");
md.push(`This folder is a complete Next.js website (Next.js ${copiedPkg.dependencies?.next ?? "?"}, React ${copiedPkg.dependencies?.react ?? "?"}). It does not need the studio that made it. Everything needed to run, change and deploy it is in here.`, "");
md.push("## Run it", "");
md.push(`This package was made with Node ${process.version}. Use that version or a close one. ${copiedPkg.engines?.node ? `The site's package.json asks for Node ${copiedPkg.engines.node}.` : "The site's package.json does not set an engines range."}`, "");
md.push("```", "npm install", `npm run dev      # development server${devPort ? `, http://localhost:${devPort}` : ""}`, "npm run build    # production build", "npm run start    # serve the production build (run build first)", "```", "");
if (copiedPkg.scripts?.lint) md.push("`npm run lint` checks the code.", "");
md.push("## Put it online (Vercel)", "");
md.push("1. Put this folder in its own Git repository and push it to GitHub, GitLab or Bitbucket.");
md.push("2. In Vercel, choose Add New Project and import that repository. Vercel detects Next.js. Leave the build settings as they are.");
md.push("3. Deploy. Vercel gives the site a `*.vercel.app` address. Add your own domain under the project's Domains settings.");
md.push("", "You can also deploy from this folder with the Vercel command line (`npx vercel`, then `npx vercel --prod`). Any host that can run `npm run build` and then `npm run start` on Node also works.", "");
md.push("## Change the text", "");
md.push("Each page is one file. The text is in these files:", "");
if (pageRoutes.length) for (const r of pageRoutes) md.push(`- \`${r.route}\`: \`${r.file}\``);
else md.push("- No `app/**/page.tsx` file was found.");
if (siteConfig?.platform === "wordpress") {
  md.push("", "## WordPress", "");
  md.push(`The blog (\`/blog\`) is not in these files. The site reads posts from WordPress${wpAddress ? ` at ${wpAddress}` : " (no address is set yet, so it shows sample posts)"}. Write and edit posts in the WordPress admin. A change shows on the site within about five minutes.`, "");
  md.push("- The address is `wordpress.url` in `site.config.json`. It must be the public address of a self-hosted WordPress whose Permalinks setting is not \"Plain\". Rebuild and deploy after changing it.");
  md.push("- Pictures load only from that address and from the hosts in `wordpress.imageHosts` (same file). Add a host there if posts use pictures from a CDN.");
  md.push("- Only published posts and pages are read. Drafts, private posts and password-protected posts are not shown.");
  md.push("- Embeds, video, forms and scripts inside a post are left out. Text, headings, lists, links, quotes, tables and pictures are shown.");
  md.push("- `lib/wordpress.ts` reads WordPress. `components/WpContent.tsx` and `lib/safe-html.ts` turn a post into safe page elements. Do not replace them with raw HTML.");
}
if (siteConfig?.platform === "shopify") {
  md.push("", "## Shopify", "");
  md.push(`The shop (\`/shop\`) is not in these files. The site reads products from the Shopify store${shopAddress ? ` at ${shopAddress}` : " (no address is set yet, so it shows sample products)"}. Add and edit products, prices and pictures in the Shopify admin. A change shows on the site within about five minutes.`, "");
  md.push("- The address is `shopify.url` in `site.config.json`. Rebuild and deploy after changing it.");
  md.push("- No key or token is used. The site asks Shopify's public Storefront API, which answers questions about products without one.");
  md.push("- The site takes no payment. A buy link opens Shopify's own cart and checkout with the item in it. If the store has a storefront password, the link stops at the password page, so remove the password before going live.");
  md.push("- Pictures load only from the store's address and the hosts in `shopify.imageHosts` (same file).");
  md.push("- The shop page shows the first 48 products in Shopify's order. There are no collection pages, search or customer accounts.");
  md.push("- `API_VERSION` in `lib/shopify.ts` names the Shopify API version. Shopify keeps a version for about a year. Change it to a current one when Shopify retires it.");
  md.push("- `lib/shopify.ts` reads Shopify. `components/SafeHtml.tsx` and `lib/safe-html.ts` turn a product description into safe page elements. Do not replace them with raw HTML.");
}
md.push("", "## Change colours and fonts", "");
md.push(`- \`app/globals.css\`${has("app/globals.css") ? "" : " (not found)"}: the colour and type settings. Change the values at the top.`);
md.push(`- \`app/layout.tsx\`${has("app/layout.tsx") ? "" : " (not found)"}: the fonts that are loaded, and the page title and description.`, "");
md.push("## Motion", "");
if (blocks.length) {
  md.push("The motion lives in the `motion/` folder as React components called blocks. This site uses:", "");
  for (const b of blocks) {
    const need = Array.isArray(slots[b]) ? slots[b] : [];
    md.push(`- \`${b}\`${need.length ? `. Content it takes: ${need.join("; ")}.` : ""}`);
  }
} else md.push("No motion block was found in the pages.");
md.push("", "All motion is switched off for visitors whose device is set to reduce motion. They see the final state of each page, without animation.", "");
md.push("## Search engines", "");
const wired = has("app/robots.ts") && /site\.indexable/.test(readText(path.join(target, "app", "layout.tsx"))) && /site\.indexable/.test(readText(path.join(target, "app", "robots.ts")));
md.push(`\`site.config.json\` has an \`indexable\` setting. When it is \`false\`, the site asks search engines to stay away. When it is \`true\`, it allows them. \`app/layout.tsx\` and \`app/robots.ts\` read it${wired ? "." : " (that could not be confirmed when this package was made, so check both files)."}`);
const indexable = copiedConfig && typeof copiedConfig.indexable === "boolean" ? copiedConfig.indexable : null;
md.push(indexable === null ? "In this package the setting could not be read." : `In this package it is \`${indexable}\`.`, "");
if (blocks.includes("VideoHero") || blocks.includes("VideoScrub")) {
  md.push("## Video", "", "Put clip files in the site's `public/video/` folder.", "");
  md.push(videoNotes() || "The video specs could not be read when this package was made.", "");
}
md.push("## Dependencies", "", "These are the ranges in `package.json`. `npm install` picks the newest version each range allows.", "");
md.push("| Package | Version |", "| --- | --- |", ...dependencyRows("dependencies"));
if (Object.keys(copiedPkg.devDependencies ?? {}).length) md.push("", "Development only:", "", "| Package | Version |", "| --- | --- |", ...dependencyRows("devDependencies"));
md.push("", "## Checks run before handover", "");
if (report) {
  md.push(`- Automated page check (QA): ${report.pass ? "passed" : "failed"}, run on ${report.checked}.`);
  md.push(`- The passes: ${passNames.length ? passNames.join(", ") : PASSES.join(", ")}.`);
  md.push("- Each pass loads the built page in a browser (desktop and iPhone 13 sizes, motion on and reduced motion).");
} else md.push("- There is no QA report for this site.");
if (shots.length) md.push("", `Screenshots from that run are in \`screenshots/\`: ${shots.map((s) => `\`${s}\``).join(", ")}.`);
md.push("", "`manifest.json` lists every file in this package with its size and SHA-256 hash.", "");
fs.writeFileSync(path.join(target, "README.md"), md.join("\n"));

// ---------------------------------------------------------------- manifest

const entries = (list) =>
  list.map((rel) => {
    const data = fs.readFileSync(path.join(target, rel));
    return { path: rel, bytes: data.length, sha256: crypto.createHash("sha256").update(data).digest("hex") };
  });
const manifest = { site: name, created, draft: reasons.length > 0, node: process.version, commit: head(), note: "manifest.json is not listed in files.", files: entries(listFiles(target).filter((f) => f !== "manifest.json")) };
writeJson(path.join(target, "manifest.json"), manifest);
const allFiles = listFiles(target);
const totalBytes = allFiles.reduce((sum, f) => sum + fs.statSync(path.join(target, f)).size, 0);

// ---------------------------------------------------------------- zip

let zip = "";
let zipNote = "";
if (noZip) {
  zipNote = fs.existsSync(zipFile) ? `Skipped (--no-zip). An older ${path.relative(root, zipFile)} is still there and does not match this folder.` : "Skipped (--no-zip).";
} else {
  fs.rmSync(zipFile, { force: true });
  const r =
    process.platform === "win32"
      ? spawnSync("C:\\Windows\\System32\\tar.exe", ["-a", "-c", "-f", zipFile, "-C", out, name], { encoding: "utf8", windowsHide: true })
      : spawnSync("zip", ["-r", "-q", zipFile, name], { cwd: out, encoding: "utf8" });
  if (r.status === 0 && fs.existsSync(zipFile)) zip = zipFile;
  else {
    fs.rmSync(zipFile, { force: true });
    zipNote = `The zip could not be made (${String(r.error?.message || r.stderr || `exit ${r.status}`).trim().slice(0, 200)}). The folder is kept.`;
  }
}

// ---------------------------------------------------------------- verify

let verifyResult = { checked: false, note: "The standalone build was not checked. Add --verify to install and build the package in a temporary folder." };
if (verify) {
  const base = process.env.HANDOVER_VERIFY_DIR || os.tmpdir();
  fs.mkdirSync(base, { recursive: true });
  const temp = fs.mkdtempSync(path.join(base, `handover-${name}-`));
  const stray = [];
  for (let up = path.dirname(temp), prev = ""; up !== prev; prev = up, up = path.dirname(up)) {
    for (const f of ["package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "proxy.ts", "middleware.ts"]) if (fs.existsSync(path.join(up, f))) stray.push(path.join(up, f));
  }
  const copy = path.join(temp, name);
  say(`Verifying in ${copy} (npm install, then npm run build)...`);
  const tail = (r) => `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-15).join("\n");
  try {
    fs.cpSync(target, copy, { recursive: true });
    const run = (...a) => spawnSync("npm", a, { cwd: copy, encoding: "utf8", shell: true, windowsHide: true, env: cleanEnv(), maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
    const install = run("install", "--no-audit", "--no-fund");
    if (install.status !== 0) verifyResult = { checked: true, pass: false, step: "npm install", tail: tail(install) };
    else {
      const build = run("run", "build");
      verifyResult = { checked: true, pass: build.status === 0, step: "npm run build", tail: tail(build) };
    }
  } catch (e) {
    verifyResult = { checked: true, pass: false, step: "setup", tail: String(e.message ?? e) };
  } finally {
    if (stray.length) verifyResult.strayFiles = stray;
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

// ---------------------------------------------------------------- summary

const summary = { ok: true, site: name, draft: reasons.length > 0, reasons, folder: target, zip: zip || null, zipNote, files: allFiles.length, bytes: totalBytes, warnings, verify: verifyResult };
if (asJson) console.log(JSON.stringify(summary));
else {
  console.log(`${reasons.length ? "Draft package" : "Package"} for ${name}`);
  console.log(`  folder:   ${target}`);
  console.log(`  zip:      ${zip ? `${zip} (${fs.statSync(zip).size} bytes)` : zipNote}`);
  console.log(`  files:    ${allFiles.length}, ${totalBytes} bytes`);
  if (reasons.length) {
    console.log("  not ready:");
    for (const r of reasons) console.log(`    - ${r.replace(/:$/, ".")}`);
  }
  console.log(warnings.length ? `  warnings (${warnings.length}):` : "  warnings: none");
  for (const w of warnings) console.log(`    - ${w}`);
  if (!verifyResult.checked) console.log(`  standalone build: ${verifyResult.note}`);
  else {
    console.log(`  standalone build: ${verifyResult.pass ? "PASS" : "FAIL"} (${verifyResult.step})`);
    console.log(verifyResult.tail.split("\n").map((l) => `    ${l}`).join("\n"));
    if (verifyResult.strayFiles) {
      console.log("  note: these files sit above the temporary folder and Next.js may read them (set HANDOVER_VERIFY_DIR to a clean folder):");
      for (const s of verifyResult.strayFiles) console.log(`    - ${s}`);
    }
  }
}
