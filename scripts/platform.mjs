// The content platform of a site (WordPress or Shopify).
//   npm run platform -- <name>                        show the platform and whether it is connected
//   npm run platform -- <name> --add=<platform>       add a platform's files to a site that has none
//   npm run platform -- <name> --url <address>        check the address answers, then save it
//   npm run platform -- <name> --check                ask the saved address again
//   npm run platform -- <name> --image-host <host>    also allow pictures from this host (a CDN)
//   npm run platform -- <name> --clear                forget the address; the site shows sample content again
//
// For Shopify the address is the store: client.myshopify.com. No key or token is asked for.
// The address lives in site.config.json, which the unattended build cannot write. Saving or
// clearing it changes the site, so QA has to run again. Nothing here deploys.
import fs from "node:fs";
import path from "node:path";
import { readJson, siteDir, validName, writeJson } from "./lib.mjs";
import { PLATFORMS, applyPlatform, cleanHost, platformInfo, platformNames, setPlaceholder } from "./platform-lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const value = (flag) => {
  const eq = args.find((a) => a.startsWith(flag + "="));
  if (eq) return eq.slice(flag.length + 1);
  const at = args.indexOf(flag);
  return at !== -1 && args[at + 1] && !args[at + 1].startsWith("--") ? args[at + 1] : undefined;
};
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(siteDir(name))) fail("Give an existing site: npm run platform -- <name>");
const dir = siteDir(name);
const configFile = path.join(dir, "site.config.json");

const add = value("--add");
if (args.some((a) => a === "--add" || a.startsWith("--add="))) {
  if (!add) fail(`Name the platform: npm run platform -- ${name} --add=<${platformNames().join("|")}>`);
  const done = applyPlatform(dir, add);
  if (done.error) fail(done.error);
  console.log(`Added ${platformInfo(add).label} to sites/${name}:`);
  for (const f of done.files) console.log(`  ${f}`);
  for (const w of done.warnings) console.log(`Note: ${w}`);
  console.log(`\nNext: npm run platform -- ${name} --url ${PLATFORMS[add]?.example ?? "<address>"}`);
  process.exit(0);
}

const config = readJson(configFile);
if (!config?.platform) fail(`sites/${name} has no platform. Add one with: npm run platform -- ${name} --add=<${platformNames().join("|")}>`);
const p = PLATFORMS[config.platform];
if (!p) fail(`This command does not know the platform "${config.platform}".`);
const info = platformInfo(config.platform);
const settings = config[p.key] ?? {};
const saved = typeof settings.url === "string" ? settings.url : "";
const hosts = Array.isArray(settings.imageHosts) ? settings.imageHosts.filter((h) => typeof h === "string") : [];
const save = (changes) => writeJson(configFile, { ...config, [p.key]: { ...settings, ...changes } });
const stale = `site.config.json changed, so run QA again: npm run qa -- ${name}`;

function report(result, url) {
  if (config.platform === "shopify") {
    console.log(`Shopify store "${result.title}" at ${url} answered: ${result.more ? "more than " : ""}${result.total} product${result.total === 1 && !result.more ? "" : "s"}.`);
    if (result.total === 0) console.log("Note: the store has no published products, so the shop page will be empty.");
  } else {
    console.log(`WordPress at ${url} answered: ${result.total} published post${result.total === 1 ? "" : "s"}${result.title ? `, newest "${result.title}"` : ""}.`);
  }
  if (result.movedTo) console.log(`Note: the address sends visitors on to ${result.movedTo}. Save that one instead, or pictures may not load.`);
  const missing = result.otherHosts.filter((h) => !hosts.includes(h));
  if (missing.length) {
    console.log(`Note: the newest ${p.things} hold pictures from other hosts. The site blocks them until each is allowed:`);
    for (const h of missing) console.log(`  npm run platform -- ${name} --image-host ${h}`);
  }
}

if (args.includes("--clear")) {
  save({ url: "" });
  if (info?.placeholder?.id) setPlaceholder(dir, info.placeholder.id, "open");
  console.log(`sites/${name} is no longer connected to ${p.name}. It shows the sample ${p.things}.\n${stale}`);
  process.exit(0);
}

const host = value("--image-host");
if (args.includes("--image-host") || args.some((a) => a.startsWith("--image-host="))) {
  const clean = cleanHost(host);
  if (!clean) fail("Give a host name only, like i0.wp.com (no https://, no path).");
  if (hosts.includes(clean)) console.log(`${clean} is already allowed.`);
  else {
    save({ imageHosts: [...hosts, clean].sort() });
    console.log(`Pictures from ${clean} are now allowed on sites/${name}.\n${stale}`);
  }
  process.exit(0);
}

const given = value("--url");
if (args.includes("--url") || args.some((a) => a.startsWith("--url="))) {
  const { url, error } = p.clean(given);
  if (error) fail(error);
  const result = await p.check(url);
  if (!result.ok) fail(`Not saved. ${result.error}`);
  report(result, url);
  if (url === saved) console.log("That address was saved already.");
  else {
    save({ url });
    console.log(`Saved. sites/${name} now reads its ${p.things} from ${url}.\n${stale}`);
  }
  if (info?.placeholder?.id) setPlaceholder(dir, info.placeholder.id, "resolved");
  process.exit(0);
}

console.log(`sites/${name}: ${info?.label ?? config.platform}`);
if (!saved) {
  console.log(`Not connected. The site shows sample ${p.things} and cannot be published.\nConnect it with: npm run platform -- ${name} --url ${p.example}`);
  process.exit(args.includes("--check") ? 1 : 0);
}
console.log(`Address: ${saved}`);
if (hosts.length) console.log(`Pictures also allowed from: ${hosts.join(", ")}`);
if (args.includes("--check")) {
  const result = await p.check(saved);
  if (!result.ok) fail(result.error);
  report(result, saved);
}
