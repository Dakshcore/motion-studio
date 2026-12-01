// The list of content a site still needs from the client: sites/<name>/placeholders.json.
//   npm run placeholders -- <name>                 rescan the site's copy and print the list
//   npm run placeholders -- <name> --resolve <id>  mark one entry as supplied
//
// Each entry is { id, block, need, status }. Status is "open" or "resolved".
// - "brief-..." entries come from the intake form: a fact the client has not given yet.
//   Only --resolve closes them.
// - "copy-..." entries come from [CLIENT: ...] markers in the site's source. They close
//   on their own when the marker is gone.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readJson, siteDir, validName, writeJson } from "./lib.mjs";

const MARKER = /\[CLIENT:\s*([^\]\n]+?)\s*\]/g;
const SOURCE = /\.(tsx?|jsx?|mdx?)$/;

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

function sourceFiles(dir) {
  const out = [];
  // Copy can sit in lib/ or content/ as well as in the pages. A marker there must still block a publish.
  for (const sub of ["app", "components", "lib", "content", "data", "src"]) {
    const start = path.join(dir, sub);
    if (!fs.existsSync(start)) continue;
    for (const entry of fs.readdirSync(start, { recursive: true, withFileTypes: true })) {
      if (entry.isFile() && SOURCE.test(entry.name)) out.push(path.join(entry.parentPath, entry.name));
    }
  }
  return out;
}

/** Block names this site has: the keys of motion/slots.json, or the files in motion/. */
function blockNames(dir) {
  const slots = readJson(path.join(dir, "motion", "slots.json"));
  if (slots) return Object.keys(slots).filter((k) => !k.startsWith("_"));
  try {
    return fs.readdirSync(path.join(dir, "motion")).filter((f) => /^[A-Z].*\.tsx$/.test(f)).map((f) => f.replace(/\.tsx$/, ""));
  } catch {
    return [];
  }
}

/** Reads the site's source: which blocks the pages use, and every [CLIENT: ...] marker. */
export function scan(dir) {
  const blocks = blockNames(dir);
  const used = new Set();
  const markers = [];
  for (const file of sourceFiles(dir)) {
    const text = fs.readFileSync(file, "utf8");
    const tags = [];
    for (const block of blocks) {
      for (const m of text.matchAll(new RegExp(`<${block}[\\s/>]`, "g"))) {
        used.add(block);
        tags.push({ at: m.index, block });
      }
    }
    tags.sort((a, b) => a.at - b.at);
    for (const m of text.matchAll(MARKER)) {
      // The marker belongs to the block whose tag opens last before it.
      const owner = tags.filter((t) => t.at < m.index).pop();
      markers.push({ block: owner ? owner.block : "page", need: m[1] });
    }
  }
  return { blocksUsed: [...used].sort(), markers };
}

/** Brings placeholders.json in line with the source. Returns the list and the blocks in use. */
export function syncPlaceholders(dir) {
  const file = path.join(dir, "placeholders.json");
  const current = readJson(file, []);
  const list = Array.isArray(current) ? current.filter((e) => e && typeof e.id === "string") : [];
  const { blocksUsed, markers } = scan(dir);

  const found = new Map();
  for (const marker of markers) found.set(`copy-${slug(`${marker.block} ${marker.need}`)}`, marker);

  for (const entry of list) {
    if (!entry.id.startsWith("copy-")) continue;
    entry.status = found.has(entry.id) ? "open" : "resolved";
    found.delete(entry.id);
  }
  for (const [id, marker] of found) list.push({ id, block: marker.block, need: marker.need, status: "open" });

  writeJson(file, list);
  return { placeholders: list, blocksUsed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const name = args.find((a) => !a.startsWith("--"));
  if (!validName(name) || !fs.existsSync(siteDir(name))) {
    console.error("Give an existing site: npm run placeholders -- <name>");
    process.exit(1);
  }
  const dir = siteDir(name);
  const at = args.indexOf("--resolve");
  if (at !== -1) {
    const id = args[at + 1];
    const list = readJson(path.join(dir, "placeholders.json"), []);
    const entry = Array.isArray(list) ? list.find((e) => e.id === id) : null;
    if (!entry) {
      console.error(`No placeholder with id "${id}" in sites/${name}/placeholders.json.`);
      process.exit(1);
    }
    entry.status = "resolved";
    writeJson(path.join(dir, "placeholders.json"), list);
  }
  const { placeholders } = syncPlaceholders(dir);
  const open = placeholders.filter((e) => e.status !== "resolved");
  for (const e of placeholders) console.log(`${e.status.padEnd(8)}  ${e.id}  [${e.block}]  ${e.need}`);
  console.log(`\n${open.length} open, ${placeholders.length - open.length} resolved.`);
}
