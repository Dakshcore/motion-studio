"use server";

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { readBuild, startBuild } from "./build";
import { briefSchema, CLIENT_FACTS, validSiteName } from "./brief-schema";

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

/* Starts the build again for a site whose build stopped. Returns an error message, or "". */
export async function retryBuild(name: string): Promise<string> {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return "This only works in the local studio.";
  if (!validSiteName(name) || !fs.existsSync(path.join(process.cwd(), "..", "sites", name, "brief.md"))) return "That site does not exist.";
  if (readBuild(name).state === "running") return "A build is already running.";
  return startBuild(name).error ?? "";
}

/*
  Makes sites/<name> with the template and blocks (scripts/new-site.mjs), then writes the
  client's answers into its brief.md. It writes to this computer's disk, so it only runs in
  the local studio and refuses anywhere else.
*/
export async function createSite(_prev: IntakeState, formData: FormData): Promise<IntakeState> {
  const values: Record<string, string> = {};
  // The Sections checkboxes share one name. Join them into one answer.
  const sections = formData.getAll("sections").filter((v): v is string => typeof v === "string");
  for (const [key, value] of formData.entries()) {
    // One line per answer keeps brief.md readable and its "Sentence:" line intact.
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value.replace(/\s+/g, " ").trim();
  }
  values.sections = sections.join(", ");
  const get = (key: string) => values[key] ?? "";
  const fail = (message: string): IntakeState => ({ ok: false, message, values });

  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    return fail("This form only works in the local studio (npm run studio).");
  }

  const parsed = briefSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "One of the answers is not valid.");
  const name = parsed.data.name;

  const root = path.join(process.cwd(), "..");
  const site = path.join(root, "sites", name);
  if (fs.existsSync(site)) return fail(`sites/${name} already exists. Pick another folder name.`);

  // No shell, fixed script, and a name that passed the pattern above.
  const platform = parsed.data.platform;
  const run = spawnSync(process.execPath, [path.join(root, "scripts", "new-site.mjs"), name, "--no-install", ...(platform ? [`--platform=${platform}`] : [])], {
    cwd: root,
    encoding: "utf8",
  });
  if (run.status !== 0) return fail(`Could not make the site: ${(run.stderr || run.stdout || "unknown error").trim()}`);

  const or = (key: string, fallback = "not set") => get(key) || fallback;
  // A fact only the client can give is never guessed. An empty one becomes a marker in the
  // brief and an entry in placeholders.json.
  const missing = CLIENT_FACTS.filter((fact) => !get(fact.key));
  const fact = (key: string) => get(key) || `[CLIENT: ${CLIENT_FACTS.find((f) => f.key === key)?.need ?? key}]`;
  const brief = `# Brief: ${name}

Made from the studio intake form on ${new Date().toISOString().slice(0, 10)}. Edit freely.

Sentence: ${get("sentence")}

## Client
- Client name: ${fact("client")}
- Who they are: ${fact("who")}
- What they sell or do: ${fact("sells")}
- Who visits the site, and what should that visitor do next: ${fact("visitor")}
- Contact address for the site: ${fact("contact")}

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
- Sections: ${or("sections", "not set, pick to fit")}
- Section notes: ${or("sectionNotes", "none")}
- Copy: ${or("copy", "first draft written with the site, client to edit")}
- Photos and video: ${or("media", "none supplied")}
${
  platform === "wordpress"
    ? `
## Platform
- Platform: WordPress (headless). The client writes posts and pages in their WordPress admin. This site reads them.
- The blog routes, lib/wordpress.ts and components/WpContent.tsx are already in the folder. Restyle them, keep their data calls.
- The WordPress address is set by the owner with "npm run platform". Until then the site shows sample posts.
`
    : platform === "shopify"
      ? `
## Platform
- Platform: Shopify (headless). The client manages products, prices and stock in their Shopify admin. This site reads them.
- The shop routes, lib/shopify.ts and components/SafeHtml.tsx are already in the folder. Restyle them, keep their data calls.
- Buying happens on Shopify: a buy link opens Shopify's own checkout. The site has no cart and takes no payment.
- The store's address is set by the owner with "npm run platform". Until then the site shows sample products.
`
      : ""
}
## Handoff
- Domain: ${or("domain")}
- Who owns the Vercel project after launch: ${or("owner")}
- Launch date: ${or("launch")}

## Open items
- A line that reads [CLIENT: ...] is a fact the client has not given yet. It is listed in placeholders.json. Do not fill it with a guess.
- Nothing is built yet. Build from this brief, then list what is still a placeholder here.
`;
  fs.writeFileSync(path.join(site, "brief.md"), brief);
  const fromBrief = missing.map((f) => ({ id: `brief-${f.key}`, block: "brief", need: f.need, status: "open" }));
  // new-site.mjs may have listed the platform's own entry already. Keep it.
  let kept: unknown[] = [];
  try {
    const current: unknown = JSON.parse(fs.readFileSync(path.join(site, "placeholders.json"), "utf8"));
    if (Array.isArray(current)) kept = current;
  } catch {}
  const placeholders = [...fromBrief, ...kept];
  fs.writeFileSync(path.join(site, "placeholders.json"), JSON.stringify(placeholders, null, 2) + "\n");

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
