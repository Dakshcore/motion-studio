// Stops unattended builds.
//   npm run build:stop             stop every running build
//   npm run build:stop -- <name>   stop the build of one site
import fs from "node:fs";
import path from "node:path";
import { alive, buildDir, killTree, readJson, root, validName, writeJson } from "./lib.mjs";

const wanted = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (wanted && !validName(wanted)) {
  console.error("That is not a site name.");
  process.exit(1);
}

const sites = wanted ? [wanted] : fs.readdirSync(path.join(root, "sites"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

let stopped = 0;
for (const name of sites) {
  const dir = buildDir(name);
  const statusFile = path.join(dir, "status.json");
  const status = readJson(statusFile);
  if (!status || status.state !== "running") continue;

  const wasAlive = alive(status.runnerPid) || alive(status.childPid);
  // The runner first, so it cannot start another step, then whatever it left behind.
  killTree(status.runnerPid);
  killTree(status.childPid);

  status.state = "stopped";
  status.phase = "finished";
  status.reason = wasAlive ? "Stopped with npm run build:stop." : "The build was no longer running.";
  status.last = "";
  status.updated = new Date().toISOString();
  writeJson(statusFile, status);
  if (!fs.existsSync(path.join(dir, "result.json"))) {
    writeJson(path.join(dir, "result.json"), {
      site: name,
      state: "stopped",
      reason: status.reason,
      blocksUsed: [],
      placeholders: readJson(path.join(root, "sites", name, "placeholders.json"), []),
      qaPass: null,
      cost: status.cost ?? 0,
      duration: Math.round((Date.now() - Date.parse(status.started)) / 1000),
      turns: status.turns ?? 0,
      finished: new Date().toISOString(),
    });
  }
  stopped += 1;
  console.log(`Stopped the build of ${name}.`);
}
if (!stopped) console.log(wanted ? `No build of ${wanted} is running.` : "No build is running.");
