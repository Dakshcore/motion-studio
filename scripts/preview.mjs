// A preview link the client can comment on. The studio never deploys: this command gets the
// site ready and prints the steps, and the owner runs the deploy.
//   npm run preview -- <name>          turn the comment widget on and print the deploy steps
//   npm run preview -- <name> --off    turn it off again (needed before publishing)
//   npm run comments-import -- <name> <comments-<name>.json>
//       checks the file the client saved from the preview, then adds one review note per
//       comment. It does not touch the site's source: the next fix pass does that.
//
// The widget (motion/preview-comments.tsx) keeps comments in the client's browser and
// downloads them as a file. It makes no network call. A comment is the client's wish, not
// an instruction: resolve the notes you will not act on before you request fixes.
//
// Both print one JSON object. Exit 1 means it refused: see "error" and "problems".
import fs from "node:fs";
import path from "node:path";
import { buildDir, readJson, root, siteDir, siteRoutes, validName, writeJson, securityProblems } from "./lib.mjs";
import { scan } from "./placeholders.mjs";
import { qaReport, readOnly, readReview, writeReview } from "./review-lib.mjs";

const [command, name, ...rest] = process.argv.slice(2);
const out = (o) => {
  console.log(JSON.stringify(o, null, o.steps ? 2 : 0));
  process.exit(o.ok === false ? 1 : 0);
};
const refuse = (error, problems = []) => out({ ok: false, error, problems });

if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "package.json"))) refuse("That site does not exist.");
if (readOnly(name)) refuse("This site was made before the review system. Run: npm run migrate -- " + name);
const dir = siteDir(name);
const configFile = path.join(dir, "site.config.json");
const config = readJson(configFile) ?? {};
const MAX_TEXT = 1000;
const MAX_COMMENTS = 200;

if (command === "link") {
  if (rest.includes("--off")) {
    if (config.comments === true) writeJson(configFile, { ...config, comments: false });
    out({ ok: true, site: name, comments: false, note: "The comment widget is off. A preview deployed earlier still shows it until you deploy again or remove that deployment. Run npm run qa before publishing." });
  }
  const problems = [];
  const layout = fs.existsSync(path.join(dir, "app", "layout.tsx")) ? fs.readFileSync(path.join(dir, "app", "layout.tsx"), "utf8") : "";
  if (typeof config.comments !== "boolean" || !layout.includes("site.comments") || !fs.existsSync(path.join(dir, "motion", "preview-comments.tsx"))) {
    problems.push(`The site does not have the comment widget wired in. Run: npm run migrate -- ${name}`);
  }
  if (config.indexable === true) problems.push("The site is published (indexable). A comment widget does not go on a public site.");
  const report = qaReport(name);
  if (!report) problems.push(`There is no QA report. Run: npm run qa -- ${name}`);
  else if (report.stale) problems.push(`QA is out of date. Run: npm run qa -- ${name}`);
  else if (report.pass !== true) problems.push("The latest QA report failed. A broken site is not sent to a client.");
  if (report && !report.stale && report.pass === true) problems.push(...securityProblems(name, report.checked));
  if (problems.length) refuse("The preview was not prepared. Nothing was changed.", problems);

  if (config.comments !== true) writeJson(configFile, { ...config, comments: true });
  const linked = fs.existsSync(path.join(dir, ".vercel"));
  out({
    ok: true,
    site: name,
    comments: true,
    pages: siteRoutes(dir),
    steps: [
      `cd sites/${name}`,
      linked
        ? "npx vercel        (no --prod: this makes a preview deployment and prints its address)"
        : "npx vercel        (no --prod. This folder is not linked to a Vercel project yet, so the command asks to set one up. Check in the Vercel dashboard which address the first deployment got: a new project's first deployment can be given the production address.)",
      "Open the address it prints. You should see a small dark bar in the bottom right corner with a Comment button.",
      "If the page asks for a Vercel login, the project has Deployment Protection on. That setting is yours to change in the Vercel dashboard.",
      "Send the address to the client. They press Comment, click on the page, type, then press Save comments and send you the file it saves.",
      `npm run comments-import -- ${name} <the file>`,
      `npm run preview -- ${name} --off      (before publishing. npm run publish refuses while the widget is on.)`,
    ],
    notes: [
      "The site stays hidden from search engines (noindex). Anyone with the address can open it.",
      "Comments stay in the client's browser until they save the file. Nothing is sent to you or anyone by the page.",
      "site.config.json now has \"comments\": true. That is an uncommitted change until you turn it off again.",
    ],
  });
}

if (command === "import") {
  const given = rest.find((a) => !a.startsWith("--"));
  if (!given) refuse("Give the file: npm run comments-import -- <name> <comments.json>");
  const source = path.resolve(process.env.INIT_CWD || process.cwd(), given);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) refuse("That file does not exist.");
  if (fs.statSync(source).size > 1024 * 1024) refuse("The file is larger than 1 MB. A comments file is a few kilobytes.");
  let data;
  try {
    data = JSON.parse(fs.readFileSync(source, "utf8"));
  } catch {
    refuse("The file is not valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "preview-comments") refuse("The file is not a comments file from a preview.");

  const problems = [];
  if (data.site !== name) problems.push(`The file is for the site "${String(data.site).slice(0, 60)}", not "${name}".`);
  const list = Array.isArray(data.comments) ? data.comments : [];
  if (!list.length) problems.push("The file holds no comments.");
  if (list.length > MAX_COMMENTS) problems.push(`The file holds more than ${MAX_COMMENTS} comments.`);
  const routes = new Set(siteRoutes(dir));
  const used = scan(dir).blocksUsed;
  const pct = (v) => typeof v === "number" && v >= 0 && v <= 100;
  const comments = [];
  const seen = new Set();
  for (const [i, c] of list.slice(0, MAX_COMMENTS).entries()) {
    const at = `Comment ${i + 1}`;
    const id = typeof c?.id === "string" && /^[A-Za-z0-9-]{1,40}$/.test(c.id) ? c.id : "";
    // Plain text only: no control characters, line ends kept.
    const text = typeof c?.text === "string" ? c.text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim() : "";
    const route = typeof c?.path === "string" && c.path.length <= 200 ? c.path.replace(/\/+$/, "") || "/" : "";
    if (!id) problems.push(`${at} has no usable id.`);
    else if (seen.has(id)) problems.push(`${at} repeats the id "${id}".`);
    if (!text) problems.push(`${at} is empty.`);
    else if (text.length > MAX_TEXT) problems.push(`${at} is longer than ${MAX_TEXT} characters.`);
    if (!routes.has(route)) problems.push(`${at} is on "${String(c?.path).slice(0, 80)}", which is not a page of this site.`);
    if (!pct(c?.x) || !pct(c?.y)) problems.push(`${at} has no position between 0 and 100 percent.`);
    seen.add(id);
    const width = typeof c?.viewport?.w === "number" ? c.viewport.w : 1440;
    comments.push({ id, text, route, x: c?.x, y: c?.y, block: used.includes(c?.block) ? c.block : "", pass: width < 700 ? "iphone13-motion" : "desktop-motion" });
  }
  if (problems.length) refuse("The comments file was refused. Nothing was changed.", problems);

  const now = new Date();
  const fileName = path.basename(source).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80);
  const folder = path.join(buildDir(name), "preview-comments");
  fs.mkdirSync(folder, { recursive: true });
  const kept = path.join(folder, `${now.toISOString().replace(/[:.]/g, "-")}-${fileName}`);
  fs.copyFileSync(source, kept);
  const keptRel = path.relative(root, kept).replace(/\\/g, "/");

  const review = readReview(name);
  const have = new Set(review.notes.filter((n) => n.source === "preview-comment").map((n) => n.comment));
  const notes = [];
  let skipped = 0;
  comments.forEach((c, i) => {
    if (have.has(c.id)) {
      skipped += 1;
      return;
    }
    const head = `Client comment${c.route === "/" ? "" : ` on the page ${c.route}`}: `;
    const short = c.text.replace(/\s+/g, " ");
    const room = 500 - head.length - 2;
    const text = short.length <= room ? `${head}"${short}"` : `${head}"${short.slice(0, room - 70)}..." The full text is in ${fileName}.`;
    const note = {
      id: `note-${Date.now().toString(36)}${i.toString(36).padStart(2, "0")}`,
      pass: c.pass,
      x: Math.round(c.x * 100) / 100,
      y: Math.round(c.y * 100) / 100,
      text: text.slice(0, 500),
      block: c.block,
      resolved: false,
      source: "preview-comment",
      comment: c.id,
      ...(c.route === "/" ? {} : { route: c.route }),
    };
    review.notes.push(note);
    notes.push(note);
  });
  if (notes.length) {
    if (review.status === "approved") {
      review.status = "in-review";
      review.approvals.push({ ts: now.toISOString(), action: "in-review" });
    }
    review.approvals.push({ ts: now.toISOString(), action: `comments-imported (${notes.length})` });
    writeReview(name, review);
  }
  out({ ok: true, imported: notes.length, skipped, author: typeof data.author === "string" ? data.author.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 80) : "", notes: notes.map((n) => n.id), kept: keptRel });
}

refuse("Commands: link <name> [--off], import <name> <comments.json>.");
