"use server";

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { readBuild, startBuild } from "./build";

export type IntakeState = {
  ok: boolean;
  message: string;
  /** Folder name of the site that was made. */
  name?: string;
  port?: string;
  /** True when an unattended build was started. */
  building?: boolean;
  buildError?: string;
  /** Field values to put back in the form after an error. */
  values?: Record<string, string>;
};

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/* Starts the build again for a site whose build stopped. Returns an error message, or "". */
export async function retryBuild(name: string): Promise<string> {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return "This only works in the local studio.";
  if (!NAME.test(name) || !fs.existsSync(path.join(process.cwd(), "..", "sites", name, "brief.md"))) return "That site does not exist.";
  if (readBuild(name).state === "running") return "A build is already running.";
  return startBuild(name).error ?? "";
}
const HEX = /^#[0-9a-f]{6}$/i;

/*
  Makes sites/<name> with the template and blocks (scripts/new-site.mjs), then writes the
  client's answers into its brief.md. It writes to this computer's disk, so it only runs in
  the local studio and refuses anywhere else.
*/
export async function createSite(_prev: IntakeState, formData: FormData): Promise<IntakeState> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    // One line per answer keeps brief.md readable and its "Sentence:" line intact.
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value.replace(/\s+/g, " ").trim();
  }
  const get = (key: string) => values[key] ?? "";
  const fail = (message: string): IntakeState => ({ ok: false, message, values });

  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    return fail("This form only works in the local studio (npm run studio).");
  }

  const name = get("name");
  if (!NAME.test(name)) return fail("Folder name: lowercase letters, numbers and hyphens, 40 at most.");
  if (!get("sentence")) return fail("Write the one sentence that says what the site is.");
  if (!get("signature")) return fail("Describe the one signature moment.");
  for (const key of ["ground", "ink", "accent"]) {
    if (!HEX.test(get(key))) return fail(`The ${key} colour is not a hex colour.`);
  }

  const root = path.join(process.cwd(), "..");
  const site = path.join(root, "sites", name);
  if (fs.existsSync(site)) return fail(`sites/${name} already exists. Pick another folder name.`);

  // No shell, fixed script, and a name that passed the pattern above.
  const run = spawnSync(process.execPath, [path.join(root, "scripts", "new-site.mjs"), name, "--no-install"], {
    cwd: root,
    encoding: "utf8",
  });
  if (run.status !== 0) return fail(`Could not make the site: ${(run.stderr || run.stdout || "unknown error").trim()}`);

  const or = (key: string, fallback = "not set") => get(key) || fallback;
  const brief = `# Brief: ${name}

Made from the studio intake form on ${new Date().toISOString().slice(0, 10)}. Edit freely.

Sentence: ${get("sentence")}

## Client
- Client name: ${or("client")}
- Who they are: ${or("who")}
- What they sell or do: ${or("sells")}
- Who visits the site, and what should that visitor do next: ${or("visitor")}
- Contact address for the site: ${or("contact")}

## Look
- Three words for the feeling: ${or("feeling")}
- Colours (ground, ink, accent): ${get("ground")}, ${get("ink")}, ${get("accent")}
- Typeface (display, body): ${or("type", "not set, pick to fit the feeling")}
- Sites they like, and what exactly they like about each: ${or("likes")}
- What they do not want: ${or("avoid")}

## Motion
- The one signature moment (the thing people will remember): ${get("signature")}
- Supporting motion (reveals, parallax, pointer): ${or("supporting", "not set, pick to fit")}
- Blocks to use from the studio: ${or("blocks", "not set, pick to fit")}
- New blocks this site needs: none yet.

## Content
- Pages: ${or("pages", "one page")}
- Copy: ${or("copy", "first draft written with the site, client to edit")}
- Photos and video: ${or("media", "none supplied")}

## Handoff
- Domain: ${or("domain")}
- Who owns the Vercel project after launch: ${or("owner")}
- Launch date: ${or("launch")}

## Open items
- Nothing is built yet. Build from this brief, then list what is still a placeholder here.
`;
  fs.writeFileSync(path.join(site, "brief.md"), brief);

  let port: string | undefined;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(site, "package.json"), "utf8"));
    port = /-p (\d+)/.exec(pkg.scripts?.dev ?? "")?.[1];
  } catch {}

  if (get("autobuild") === "on") {
    const build = startBuild(name);
    return { ok: true, message: `Made sites/${name}.`, name, port, building: build.started, buildError: build.error };
  }
  return { ok: true, message: `Made sites/${name}.`, name, port, building: false };
}
