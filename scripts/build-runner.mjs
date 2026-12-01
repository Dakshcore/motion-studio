// Runs one unattended job on a site, start to finish, in its own process.
//   node scripts/build-runner.mjs <name> --detach   check, start in the background, return at once
//   node scripts/build-runner.mjs <name>            run in this process
//   node scripts/build-runner.mjs <name> --fix <jobId> [--detach]
//       a fix pass: patch what sites/<name>/.studio-build/fix-brief.md flags, under the
//       smaller "fix" limits. Started by scripts/review.mjs request-fixes.
//
// One job runs at a time across all sites. --detach adds the job to studio/queue.json and
// returns; the queue's worker (scripts/queue.mjs) starts this file again with --job <id>
// when its turn comes. Run without --detach, it waits for its turn in this process.
//
// Steps: snapshot commit "pre-build", Claude Code in the site folder under
// studio/build-locks.json, placeholder scan, snapshot commit "post-build", QA gate.
// Limits come from studio/build-config.json. Live state is in
// sites/<name>/.studio-build/status.json and the outcome in result.json.
//
// The build is `claude -p`. It never commits: the two snapshot commits are made here.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { alive, buildConfig, buildDir, cleanEnv, dirtyOutside, head, killTree, readJson, root, siteDir, snapshot, validName, writeJson, tokenCounter } from "./lib.mjs";
import { activeJob, enqueue, ensureWorker, markFinished, markRunning, myTurn } from "./queue.mjs";
import { syncPlaceholders } from "./placeholders.mjs";
import { lookConfig, qaSite } from "./qa-check.mjs";
import { visualCheck } from "./visual-diff.mjs";
import { readGuarded, restoreGuarded } from "../studio/hooks/guarded.mjs";
import { appendHistory, readOnly, readReview, scopeReport, setJobState, setStatus } from "./review-lib.mjs";

const args = process.argv.slice(2);
const name = args.find((a, i) => !a.startsWith("--") && !["--stub", "--fix", "--job"].includes(args[i - 1]));
let queueId = args.includes("--job") ? (args[args.indexOf("--job") + 1] ?? "") : "";
const fixJob = args.includes("--fix") ? (args[args.indexOf("--fix") + 1] ?? "") : "";
const kind = fixJob ? "fix" : "build";
// For tests only: a script that stands in for Claude Code and prints the same kind of log.
const stub = args.includes("--stub") ? path.resolve(args[args.indexOf("--stub") + 1] ?? "") : null;
const locks = path.join(root, "studio", "build-locks.json");

const TOOLS = ["Read", "Glob", "Grep", "Bash(npm run build)", "Bash(npm run lint)"];

// Design defaults and the smallest-build rule. Ideas, in the studio's own words, from three
// open projects (see AGENTS.md, "Design defaults"): scroll-craft by Nate Herk (MIT), unslop
// by Damir Sokolovsky (CC BY 4.0, https://github.com/heydamir/unslop) and ponytail by
// Dietrich Gebert (MIT). Three more since: hallmark by Nutlope (MIT), the copywriting skill
// in marketingskills by Corey Haines (MIT) and Vercel's web-interface-guidelines (MIT).
const designDefaults = `Design defaults. Each of these makes a page look machine-made. Use one only when brief.md asks for it in words:
- A grid of identical cards (icon, heading, one line of text) as the structure of the page, three equal feature columns, or a card inside a card. Vary the sizes, use two columns, or set plain type on space.
- The same layout for two sections running, or more than two picture-one-side, text-other-side sections in a row.
- A small label above every heading (one section in three at most), section counters such as "01 / 06" where the order tells the reader nothing, and "scroll" hints.
- Gradient text, neon or coloured glows, violet-to-blue gradients, blurred colour blobs behind the content, and glass blur as decoration.
- Emoji in place of icons, exclamation marks, em dashes in visible copy, and the words elevate, seamless, unleash, supercharge, revolutionize and next-gen.
- A pill badge above the hero headline, more than two buttons in the hero, more than four pieces of text in the hero, or an h1 over three lines on a desktop.
- A headline that would fit any business. Say what this client does, with the brief's own nouns.
- A screenshot, dashboard or terminal faked from divs. A "trusted by" line, a star row or a row of avatars is a client fact: use a [CLIENT: ...] marker or leave it out.
- Two names for one action. The button in the header and the one in the footer say the same words.
- Pure black (#000), flat grey secondary text (tint it toward the page colour), more than two font families, or more than one accent colour.
- One word of a headline in the accent colour, an email sign-up box closing every page, or a first screen that pushes the h1 below the fold.
- "It is not X, it is Y", and lists of three such as "no X, no Y, no Z". One or two short punchy lines on a page at most; the rest is plain.
Also: leave more space above a heading than below it, keep body text at 4.5:1 contrast or better against its ground, and keep one corner radius scale across the page.

Test every line of copy with three questions, and rewrite or cut a line that fails one: can the reader picture it, does the brief back it, and could a competitor not say the same words?

The QA gate scans every page with axe-core and walks it with the Tab key. A serious accessibility fault fails the build, so:
- Every link, button and field shows a clear ring under :focus-visible. Never "outline: none" without a replacement the eye can find.
- Navigation is an <a> or next/link, an action is a <button>. No click handler on a div or a span.
- Every field has a <label> tied to it, every picture has alt text (alt="" when it is decoration), and a button with only an icon has an aria-label. aria-label goes on links, buttons, fields, landmarks and pictures only, never on a p, a span or a div.
- Fields use text of 16px or more, or an iPhone zooms the page on tap. Never switch off pinch zoom in the viewport setting.
- List the properties in a transition (transform, opacity). Never "transition: all".
- A form says "sent" only after the server answered. The ready-made contact form already does.`;

const smallestBuild = `Write the least code that builds the whole brief:
- Use a block from ./motion as it is before writing a component. Use a browser feature before a package: you cannot install packages.
- No wrapper, option, config file, helper or "for later" code the brief does not need. No section the brief does not support.
- Never cut to save code: accessibility (labels, focus, alt text, one h1), the reduced-motion rule, the data-block and data-final attributes, the contact form's protections, the security headers, or anything the brief asks for.`;

const prompt = (site) => `Build this client site from brief.md. You are in the site's folder, sites/${site}, inside the motion-studio workspace.

Read ../../AGENTS.md first and follow it from step 2 to step 4.
- Where the brief says "not set", that is a design choice: choose something that fits the rest of the brief.
- Where the brief says [CLIENT: ...], that is a fact only the client can give. Never make it up. Wherever the page needs that fact, write the same [CLIENT: ...] marker in the copy.
- Set colours and type in app/globals.css and app/layout.tsx, then build app/page.tsx from the blocks in ./motion. Use the signature moment from the brief once.
- Before any code, add a "Design direction" section to brief.md, eight lines at most: each colour as a hex value with its one job (ground, text, soft text, accent), the two fonts and what each is for, the spacing steps, the corner radius, and one sentence on the mood. Take it from the brief; where the brief is "not set", decide here, once. Then build every page from that section and do not drift from it. Do not copy a real company's look, name one as the model, or use its colours and fonts as a set.
- Text over a video or a picture gets a dark-to-clear layer between it and the picture, strong enough that the text reads on the brightest frame.
- Type: ../../studio/fonts.json lists the free fonts you may load with next/font/google, with exact import names and pairings. If the brief names fonts, use those. If it says "not set", pick the pairing that fits the brief instead of keeping the default. Load only the fonts the site uses, and keep the CSS variable names app/globals.css already reads.
- Icons: lucide-react is installed. Import each icon by name (import { ArrowRight } from "lucide-react"). An icon with no text beside it needs an aria-label on its button or link; a decorative one gets aria-hidden. Never use an icon as a client's logo.
- Contact form: only if the brief asks for one. Render the ready-made form (import { ContactForm } from "./contact/ContactForm") and restyle it to the site. Do not write another form, do not post to another website, and never write a key, an address or any secret into a file: the form reads its settings from the environment. The security headers are in next.config.ts, which you cannot change. If the brief needs something loaded from another address (a video player, a map), leave it out, put a [CLIENT: allow <address> in next.config.ts] marker where it would go, and say so in your summary.
- If the "Pages" line of the brief names more than one page, build each as its own route: app/<slug>/page.tsx, lowercase slug, no [dynamic] folders. Put the header and footer links in one shared component (components/SiteNav.tsx) that every page uses, with next/link. Every page has exactly one h1 and its own metadata title. Use the signature moment on the home page only. If the brief names one page or none, build one page.
- ./motion/slots.json lists the content each block needs. If the brief does not supply a slot, either pick another block or write [CLIENT: what is needed] in that slot.
- Write first-draft copy from what the brief says. No lorem ipsum. No invented names, numbers, prices, dates, addresses, client logos, awards or testimonials: use a [CLIENT: ...] marker for each of those.
- If a block needs a video or image the client has not supplied, do not use that block. Pick another.
- Do not change site.config.json, app/robots.ts or the robots line in app/layout.tsx. The site stays hidden from search engines until the owner publishes it.
- This is Next.js 16. Read ../../node_modules/next/dist/docs before using an API you are unsure of.
- Only change files inside this folder. Do not touch .studio-build. Do not deploy, commit, or install packages.
- The only commands you may run are exactly "npm run build" and "npm run lint", in this folder, with no cd. Every other command is blocked.
- Run "npm run build" and "npm run lint" and fix problems until both pass. You cannot open a browser, so say that the motion was not checked by eye.
- Last, replace the "Open items" list in brief.md with what is still a placeholder or a guess.

${designDefaults}

${smallestBuild}

End with a short plain summary: what you built, which choices you made for "not set" answers, and what the owner should check.`;

// Added to every prompt of a site that reads a content platform (site.config.json "platform").
const platformRules = (site) => {
  const platform = readJson(path.join(siteDir(site), "site.config.json"))?.platform;
  if (platform === "shopify") {
    return `

This site reads its products from the client's Shopify store (headless). Rules for that:
- app/shop and app/shop/[handle] are ready-made, with lib/shopify.ts, lib/safe-html.ts, components/SafeHtml.tsx and components/ShopProductList.tsx. Restyle them to the site and link the shop from the navigation. Keep their data calls, their revalidate lines and their file paths. app/shop/[handle] is the only [dynamic] folder allowed.
- To show products anywhere else (a few products on the home page), call getProducts from "@/lib/shopify" in a server component. Show a price with formatPrice.
- A buy link is a plain <a href={variant.buyUrl}>. It opens Shopify's own checkout. Never build a cart, a checkout, a payment form or a customer login, and never change how buyUrl is made.
- A product description is rendered only through <SafeHtml html={...} />. Never use dangerouslySetInnerHTML or innerHTML, and do not widen the allowed tags in lib/safe-html.ts.
- Never write product names, descriptions, prices or stock into the source: they come from Shopify. Do not edit lib/shopify-sample.json. The sample products shown before the site is connected are stand-ins, not client content.
- Never write the store's address, a key or a token anywhere. The owner sets the address in site.config.json with "npm run platform", and no key is used. Do not add picture hosts to next.config.ts: that is read from site.config.json too.
- No fetch to Shopify from the browser.`;
  }
  if (platform !== "wordpress") return "";
  return `

This site reads its posts and pages from the client's WordPress (headless). Rules for that:
- app/blog, app/blog/page/[n] and app/blog/[slug] are ready-made, with lib/wordpress.ts, lib/safe-html.ts, components/WpContent.tsx and components/WpPostList.tsx. Restyle them to the site and link the blog from the navigation. Keep their data calls, their revalidate lines and their file paths. These two are the only [dynamic] folders allowed.
- To show posts anywhere else (newest posts on the home page), call getPosts from "@/lib/wordpress" in a server component. To show a WordPress page, call getPage(slug).
- HTML from WordPress is rendered only through <WpContent html={...} />. Never use dangerouslySetInnerHTML or innerHTML, and do not widen the allowed tags in lib/safe-html.ts.
- Never write post titles, post text, authors or dates into the source: they come from WordPress. Do not edit lib/wordpress-sample.json. The sample posts shown before the site is connected are stand-ins, not client content.
- Never write the WordPress address anywhere. The owner sets it in site.config.json with "npm run platform". Do not add picture hosts to next.config.ts: that is read from site.config.json too.
- No logins, no comments form, no search box that posts to WordPress, and no fetch to WordPress from the browser.`;
};

const fixPrompt = (site, brief) => `This is a fix pass on a client site that is already built. You are in the site's folder, sites/${site}, inside the motion-studio workspace. Read ../../AGENTS.md ("Rules for blocks") and brief.md first.

Rules for this pass:
- Patch only the items flagged in the fix brief below. Leave every other part of the site exactly as it is.
- Do not rebuild the page from scratch. Make the smallest change that fixes each item.
- Do not add a block the page does not already use, unless a review note asks for one.
- Keep the block rules: the final state is server-rendered, nothing animates under reduced motion, and only transform, opacity and clip-path are animated.
- A placeholder may be filled only with real content that is written in brief.md or in a review note below. If the content is still missing, leave its [CLIENT: ...] marker exactly as it is and say so in your summary. Never make client facts up.
- Do not change site.config.json, placeholders.json, review.json, package.json, next.config.ts, eslint.config.mjs, app/robots.ts or the robots line in app/layout.tsx. Do not add an .npmrc or a postcss config. Do not touch .studio-build. Do not deploy, commit, or install packages.
- The only commands you may run are exactly "npm run build" and "npm run lint", in this folder, with no cd. Run both and fix problems until both pass.

End with a short plain summary: for each flagged item, what you changed or why you left it.

${brief}`;

const lookPrompt = (site, brief) => `This is a look pass on a client site that is already built. You are in the site's folder, sites/${site}, inside the motion-studio workspace. Read ../../AGENTS.md ("Rules for blocks") and brief.md first.

The site was built without anyone seeing it. The fix brief below lists pictures of the finished page. This pass is the first look.

Rules for this pass:
- Open every picture listed under "Look at the page" with the Read tool before changing anything. Compare what you see with brief.md.
- Fix what plainly looks wrong: text that is cut off, overlapping or unreadable over what is behind it, a card or section that is mostly empty, weak or confusing order of importance, type too small on the phone, uneven spacing, a section that looks unfinished.
- Fix every item under "Failing QA items" too.
- Keep the design the brief asked for: same colours, same type, same signature moment. Improve the page, do not redesign it. If something looks fine, leave it.
- You may add one of the section blocks from ./motion (see ./motion/slots.json) when the page is thin and brief.md supports the content. Never invent client facts: a missing fact stays a [CLIENT: ...] marker.
- Keep the block rules: the final state is server-rendered, nothing animates under reduced motion, and only transform, opacity and clip-path are animated.
- A placeholder may be filled only with real content that is written in brief.md or in a review note below.
- Do not change site.config.json, placeholders.json, review.json, package.json, next.config.ts, eslint.config.mjs, app/robots.ts or the robots line in app/layout.tsx. Do not add an .npmrc or a postcss config. Do not touch .studio-build. Do not deploy, commit, or install packages.
- The only commands you may run are exactly "npm run build" and "npm run lint", in this folder, with no cd. Run both and fix problems until both pass.
- You will not see the result of your changes. Say so, and keep each change small enough to be safe unseen.

Where the pictures or the design notes show one of these, fix it, but only where the fix is small and safe unseen:

${designDefaults}

End with a short plain summary: what you saw in the pictures, what you changed and why, and what you left for the owner to judge.

${brief}`;

const fail = (message) => {
  console.log(JSON.stringify({ started: false, error: message }));
  process.exit(1);
};

if (!validName(name) || !fs.existsSync(path.join(siteDir(name), "brief.md"))) fail("That site does not exist.");
if (!stub && !fs.existsSync(locks)) fail("studio/build-locks.json is missing. The build will not run without its locks.");
if (!stub && !readJson(locks)) fail("studio/build-locks.json is not valid JSON. The build will not run without its locks.");

const dir = buildDir(name);
const statusFile = path.join(dir, "status.json");
const before = readJson(statusFile);
if (!queueId && before?.state === "running" && alive(before.runnerPid)) fail("A build of this site is already running.");
if (!queueId && activeJob(name)) fail("A job for this site is already queued or running.");

const fixBriefFile = path.join(dir, "fix-brief.md");
const isLook = Boolean(fixJob) && readReview(name).fixJobs?.find((j) => j.id === fixJob)?.look === true;
if (fixJob) {
  if (readOnly(name)) fail("This site was made before the review system. It cannot take a fix pass.");
  if (!readReview(name).fixJobs.some((j) => j.id === fixJob)) fail("There is no fix job with that id.");
  if (!fs.existsSync(fixBriefFile)) fail("fix-brief.md is missing. Request fixes from the review page.");
}

if (args.includes("--detach")) {
  // The job goes into the queue file and this process ends. The queue's worker is cut
  // loose from the studio, so nothing that stops the studio can reach the build.
  fs.mkdirSync(dir, { recursive: true });
  const limits = buildConfig(kind);
  const job = enqueue(name, kind, { ...(fixJob ? { fixJob } : {}), ...(stub ? { stub, stubMode: process.env.FAKE_MODE || "" } : {}) });
  fs.rmSync(path.join(dir, "result.json"), { force: true });
  writeJson(statusFile, {
    site: name,
    kind,
    job: fixJob,
    queueId: job.id,
    state: "running",
    phase: "queued",
    runnerPid: null,
    childPid: null,
    started: job.queuedAt,
    updated: job.queuedAt,
    limits: { maxTurns: limits.maxTurns, maxCostUsd: limits.maxCostUsd, maxMinutes: limits.maxMinutes },
    turns: 0,
    answers: 0,
    toolResults: 0,
    steps: 0,
    cost: 0,
    costReported: false,
    costEstimated: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 },
    last: "Waiting for its turn",
    summary: "",
    reason: "",
    qaPass: null,
    notes: [],
  });
  ensureWorker();
  console.log(JSON.stringify({ started: true, queued: true, job: job.id }));
  process.exit(0);
}

// ---------------------------------------------------------------- the run itself

// Run by hand, without the queue's worker: take a place in the queue and wait in this process.
const byWorker = Boolean(queueId);
if (!byWorker) queueId = enqueue(name, kind, { ...(fixJob ? { fixJob } : {}), foreground: process.pid }).id;
else if (!markRunning(queueId, process.pid)) process.exit(0); // cancelled before it started

const config = buildConfig(kind);
const started = new Date();
fs.mkdirSync(dir, { recursive: true });
// A fix keeps the last QA report on show until its own QA run replaces it, and a copy of it
// (qa-pre) for the visual half of the scope check.
if (fixJob) {
  for (const old of ["qa-pre", "scope-visual"]) fs.rmSync(path.join(dir, old), { recursive: true, force: true });
  if (fs.existsSync(path.join(dir, "qa", "report.json"))) fs.cpSync(path.join(dir, "qa"), path.join(dir, "qa-pre"), { recursive: true });
}
for (const old of fixJob ? ["result.json", "pid", "started"] : ["result.json", "qa", "pid", "started"]) fs.rmSync(path.join(dir, old), { recursive: true, force: true });

const status = {
  site: name,
  kind,
  job: fixJob,
  queueId,
  state: "running",
  phase: "queued",
  runnerPid: process.pid,
  childPid: null,
  started: started.toISOString(),
  updated: started.toISOString(),
  limits: { maxTurns: config.maxTurns, maxCostUsd: config.maxCostUsd, maxMinutes: config.maxMinutes },
  turns: 0,
  answers: 0,
  toolResults: 0,
  steps: 0,
  cost: 0,
  costReported: false,
  costEstimated: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 },
  last: "Waiting for its turn",
  summary: "",
  reason: "",
  qaPass: null,
  notes: [],
};
let lastWrite = 0;
const save = (force = true) => {
  if (!force && Date.now() - lastWrite < 1000) return;
  lastWrite = Date.now();
  status.updated = new Date().toISOString();
  writeJson(statusFile, status);
};
save();

const describe = (tool, input) => {
  const file = typeof input.file_path === "string" ? input.file_path.replace(/\\/g, "/").split("/sites/").pop() : "";
  if (tool === "Bash") return `Running: ${String(input.command ?? "").slice(0, 80)}`;
  if (tool === "Read") return `Reading ${file || "a file"}`;
  if (tool === "Edit" || tool === "Write") return `Writing ${file || "a file"}`;
  return tool === "Glob" || tool === "Grep" ? "Searching the project" : tool;
};

/* Runs Claude Code and follows its log. Resolves with how it ended. */
function runClaude() {
  return new Promise((resolve) => {
    const log = fs.createWriteStream(path.join(dir, "log.jsonl"));
    const err = fs.openSync(path.join(dir, "error.txt"), "w");
    const env = { ...cleanEnv(), STUDIO_BUILD_SCOPE: siteDir(name) };

    let child;
    if (stub) {
      child = spawn(process.execPath, [stub], { cwd: siteDir(name), env, windowsHide: true, stdio: ["pipe", "pipe", err] });
    } else {
      // The command line holds only fixed text and checked numbers. The prompt goes in through stdin.
      const command = [
        `claude -p --model ${config.model} --permission-mode acceptEdits`,
        `--settings "${locks}"`,
        `--max-budget-usd ${config.maxCostUsd}`,
        // Partial messages carry the token count of each answer as it ends (message_delta).
        "--output-format stream-json --verbose --include-partial-messages",
        "--allowedTools",
        ...TOOLS.map((t) => `"${t}"`),
      ].join(" ");
      child = spawn(command, { cwd: siteDir(name), env, shell: true, windowsHide: true, stdio: ["pipe", "pipe", err] });
    }
    status.childPid = child.pid ?? null;
    status.phase = "build";
    status.last = "Starting Claude Code";
    save();

    const end = { over: "", result: null };
    const stop = (why) => {
      if (end.over) return;
      end.over = why;
      killTree(child.pid);
    };
    const timer = setTimeout(() => stop(`It ran longer than ${config.maxMinutes} minutes.`), config.maxMinutes * 60000);

    child.on("error", () => {});
    child.stdin.on("error", () => {});
    child.stdin.end((fixJob ? (isLook ? lookPrompt : fixPrompt)(name, fs.readFileSync(fixBriefFile, "utf8")) : prompt(name)) + platformRules(name));

    // Tokens, model answers and the cost estimate, from the events of the log.
    const counter = tokenCounter(config.model);

    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        log.write(line + "\n");
        return;
      }
      // The text of an answer arrives a second time in small pieces. Those are left out
      // of the log: the whole message follows, and the pieces carry no token counts.
      const piece = event.type === "stream_event" ? String(event.event?.type ?? "") : "";
      if (!piece.startsWith("content_block") && piece !== "ping") log.write(line + "\n");
      // Lines still in the pipe after the stop are logged but not counted, so the turn
      // count never passes the limit.
      if (end.over) return;
      counter.feed(event);
      const counted = counter.totals();
      status.tokens = counted.tokens;
      status.answers = counted.answers;
      status.costEstimated = counted.costEstimated;
      if (event.type === "assistant" && Array.isArray(event.message?.content)) {
        for (const part of event.message.content) {
          if (part.type === "tool_use" && part.name) {
            status.steps += 1;
            status.last = describe(part.name, part.input ?? {});
          }
        }
      }
      // maxTurns limits tool results, plus one for the opening answer. That is also what
      // the agent reports as num_turns. One model answer can ask for several tools, so
      // the answers are counted on their own (status.answers).
      if (event.type === "user") {
        status.toolResults += 1;
        status.turns += 1;
      }
      if (event.type === "result") {
        end.result = event;
        if (typeof event.total_cost_usd === "number") {
          status.cost = event.total_cost_usd;
          status.costReported = true;
        }
        if (typeof event.num_turns === "number") status.turns = event.num_turns;
      }
      if (status.turns + 1 > config.maxTurns && !end.result) stop(`It reached the limit of ${config.maxTurns} tool results (maxTurns).`);
      save(false);
    });

    child.on("close", () => {
      clearTimeout(timer);
      log.end();
      fs.closeSync(err);
      resolve(end);
    });
  });
}

let blocksUsed = [];
let placeholders = [];
let preCommit = "";
let outside = [];
let guardedChanged = [];
let visual = null;
let postCommit = "";
let hasTiles = false;
try {
  // One job at a time, across every site. The worker starts this file only on its turn.
  if (!byWorker) {
    while (!myTurn(queueId)) {
      if (activeJob(name)?.id !== queueId) throw new Error("the job was cancelled before it started");
      save(false);
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (!markRunning(queueId, process.pid)) throw new Error("the job was cancelled before it started");
  }
  status.phase = "snapshot";
  status.last = "Saving a snapshot";
  save();
  if (fixJob) setJobState(name, fixJob, "running");

  // Work in progress elsewhere in the repository is not part of this job. It is left alone
  // and listed in the result.
  outside = dirtyOutside(name);
  if (outside.length) status.notes.push(`${outside.length} uncommitted file${outside.length === 1 ? "" : "s"} outside the site: left alone, not in the snapshots.`);
  const pre = snapshot(`pre-${kind}`, name);
  if (pre) status.notes.push(`No pre-${kind} snapshot: ${pre}`);
  preCommit = head();

  // The files that decide what the build commands run. The hooks stop the agent's edit
  // tools from changing them. Code the agent wrote also runs during "npm run build", so
  // whatever changed anyway is put back before QA builds the site again.
  const guardedBefore = readGuarded(siteDir(name));
  const end = await runClaude();
  guardedChanged = restoreGuarded(siteDir(name), guardedBefore);
  if (guardedChanged.length) status.notes.push(`Put back after the run, because the build may not change them: ${guardedChanged.join(", ")}. Read the log before you trust this run.`);
  const result = end.result;
  const text = typeof result?.result === "string" ? result.result : "";
  const overBudget = /budget/i.test(String(result?.subtype ?? "")) || status.cost > config.maxCostUsd;

  if (end.over) {
    status.state = "failed-budget";
    status.reason = end.over;
  } else if (overBudget) {
    status.state = "failed-budget";
    status.reason = `It cost more than $${config.maxCostUsd}.`;
  } else if (result && !result.is_error) {
    status.state = "done";
    status.summary = text;
  } else {
    status.state = "failed";
    let errText = "";
    try {
      errText = fs.readFileSync(path.join(dir, "error.txt"), "utf8").trim().slice(0, 600);
    } catch {}
    status.reason = /not logged in/i.test(text)
      ? "Claude Code is not logged in on this computer. Open a terminal, run `claude`, type /login, then try again."
      : text || errText || "The build stopped without finishing.";
  }
  save();

  try {
    ({ blocksUsed, placeholders } = syncPlaceholders(siteDir(name)));
  } catch (e) {
    status.notes.push(`Placeholder scan failed: ${e.message}`);
  }

  const post = snapshot(`post-${kind}`, name);
  if (post) status.notes.push(`No post-${kind} snapshot: ${post}`);
  postCommit = head();

  // A build is checked when it ends well. A fix is always checked: the site changed.
  if (status.state === "done" || fixJob) {
    status.phase = "qa";
    status.last = "Checking the built site in a browser";
    const done = status.state;
    status.state = "running";
    save();
    const report = await qaSite(name, { build: true });
    status.qaPass = report.pass;
    hasTiles = (report.look?.passes ?? []).some((p) => p.tiles.length > 0);
    if (report.error) status.notes.push(`QA: ${report.error}`);
    if (fixJob) {
      status.last = "Comparing the screenshots from before and after the fix";
      save();
      const flagged = readReview(name).fixJobs.find((j) => j.id === fixJob)?.flagged ?? [];
      visual = await visualCheck(path.join(dir, "qa-pre"), path.join(dir, "qa"), flagged, path.join(dir, "scope-visual"));
      if (!visual.ok) status.notes.push(`Visual check: ${visual.error}`);
    }
    status.state = done;
  }
} catch (e) {
  status.state = "failed";
  status.reason = `The build runner stopped: ${e.message}`;
} finally {
  markFinished(queueId, status.state === "running" ? "failed" : status.state, status.reason);
  status.phase = "finished";
  status.last = "";
  save();
  const result = {
    site: name,
    kind,
    job: fixJob,
    pre: preCommit,
    post: postCommit,
    outsideUncommitted: outside,
    guardedChanged,
    state: status.state,
    reason: status.reason,
    blocksUsed,
    placeholders,
    qaPass: status.qaPass,
    cost: status.cost,
    costReported: status.costReported,
    costEstimated: status.costEstimated,
    tokens: status.tokens,
    answers: status.answers,
    toolResults: status.toolResults,
    duration: Math.round((Date.now() - started.getTime()) / 1000),
    turns: status.turns,
    finished: new Date().toISOString(),
    ...(isLook ? { look: true } : {}),
  };
  writeJson(path.join(dir, "result.json"), result);
  try {
    appendHistory(name, result);
    if (fixJob) {
      if (preCommit && postCommit) scopeReport(name, preCommit, postCommit, readReview(name).fixJobs.find((j) => j.id === fixJob)?.flagged ?? [], fixJob, visual);
      setJobState(name, fixJob, status.state);
      setStatus(name, "in-review", "in-review");
    } else if (status.state === "done" && !readOnly(name)) {
      setStatus(name, "in-review", "in-review");
    }
  } catch (e) {
    status.notes.push(`Review record: ${e.message}`);
    save();
  }
  // The first look: a build that ended well gets one look pass, queued as a fix job. A fix
  // never queues another, so this cannot loop. Turn it off with "look": { "auto": false }.
  if (kind === "build" && status.state === "done" && hasTiles && lookConfig().auto && !readOnly(name) && !args.includes("--no-look")) {
    const asked = spawnSync(process.execPath, [path.join(root, "scripts", "review.mjs"), "request-fixes", name, "--look", ...(stub ? ["--stub", stub] : [])], { cwd: root, encoding: "utf8", windowsHide: true });
    let answer = null;
    try {
      answer = JSON.parse(asked.stdout.trim().split("\n").pop());
    } catch {}
    status.notes.push(answer?.ok ? `Look pass queued: ${answer.job.id}` : `Look pass not queued: ${answer?.error ?? "no answer"}`);
    save();
  }
}
process.exit(0);
