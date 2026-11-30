// Make a client site, or refresh its motion blocks.
//   npm run new-site -- <name>      copy template + blocks into sites/<name>
//   npm run sync-blocks -- <name>   recopy studio/motion into sites/<name>/motion
//   npm run new-site -- <name> --platform=<wordpress|shopify>   also add a content platform (see platforms/)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validName } from "./lib.mjs";
import { PLATFORMS, applyPlatform, platformNames } from "./platform-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const sync = args.includes("--sync");
const noInstall = args.includes("--no-install");
const name = args.find((a) => !a.startsWith("--"));
const platformArg = args.find((a) => a === "--platform" || a.startsWith("--platform="));
const platform = platformArg ? platformArg.slice("--platform=".length) : "";

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (!name) fail("Give the site a name: npm run new-site -- client-name");
if (!validName(name)) fail("Use lowercase letters and numbers with single hyphens between words, 40 characters at most.");

const sitesDir = path.join(root, "sites");
const site = path.join(sitesDir, name);
const blocks = path.join(root, "studio", "motion");

if (sync) {
  if (!fs.existsSync(site)) fail(`sites/${name} does not exist.`);
  fs.rmSync(path.join(site, "motion"), { recursive: true, force: true });
  fs.cpSync(blocks, path.join(site, "motion"), { recursive: true });
  console.log(`Blocks in sites/${name}/motion now match the studio. Edits made there were replaced.`);
  process.exit(0);
}

if (fs.existsSync(site)) fail(`sites/${name} already exists.`);
if (platformArg && !platformNames().includes(platform)) fail(`Write the platform as --platform=<name>. This studio has: ${platformNames().join(", ") || "none"}.`);

// Next free port from 3400 up, going by the dev scripts of the sites already here.
const used = fs
  .readdirSync(sitesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(sitesDir, d.name, "package.json"), "utf8"));
      return Number(/-p (\d+)/.exec(pkg.scripts?.dev ?? "")?.[1]);
    } catch {
      return NaN;
    }
  })
  .filter(Number.isFinite);
const port = used.length ? Math.max(...used) + 1 : 3400;

fs.cpSync(path.join(root, "template"), site, { recursive: true });
fs.cpSync(blocks, path.join(site, "motion"), { recursive: true });
fs.renameSync(path.join(site, "gitignore"), path.join(site, ".gitignore"));

for (const file of ["package.json", "brief.md", "README.md", "app/layout.tsx"]) {
  const p = path.join(site, file);
  const text = fs.readFileSync(p, "utf8").replaceAll("__NAME__", name).replaceAll("__PORT__", String(port));
  fs.writeFileSync(p, text);
}

if (platform) {
  const added = applyPlatform(site, platform);
  if (added.error) {
    fs.rmSync(site, { recursive: true, force: true });
    fail(`Could not add the platform, so no site was made. ${added.error}`);
  }
  for (const w of added.warnings) console.warn(`Note: ${w}`);
}

// Preview entry for Claude's browser pane, if this folder sits inside a project that has one.
const launch = path.join(root, "..", ".claude", "launch.json");
if (fs.existsSync(launch)) {
  try {
    const json = JSON.parse(fs.readFileSync(launch, "utf8"));
    const entry = `site-${name}`;
    if (!json.configurations.some((c) => c.name === entry)) {
      json.configurations.push({
        name: entry,
        runtimeExecutable: "npm",
        runtimeArgs: ["--prefix", path.basename(root), "run", "dev", "-w", `sites/${name}`],
        port,
      });
      fs.writeFileSync(launch, JSON.stringify(json, null, 2) + "\n");
    }
  } catch {
    console.warn("Could not update .claude/launch.json. Skipped.");
  }
}

if (!noInstall) {
  console.log("Linking the new site into the workspace (npm install)...");
  const r = spawnSync("npm install", { cwd: root, stdio: "inherit", shell: true });
  if (r.status !== 0) fail("npm install failed. Run it by hand in the motion-studio folder.");
}

console.log(`
Made sites/${name} on port ${port}.

  1. Fill in sites/${name}/brief.md
  2. npm run dev -w sites/${name}
  3. Open http://localhost:${port}
${platform ? `\nPlatform: ${platform}. The site shows sample ${PLATFORMS[platform]?.things ?? "content"} until you connect it:\n  npm run platform -- ${name} --url ${PLATFORMS[platform]?.example ?? "<address>"}\n` : ""}`);
