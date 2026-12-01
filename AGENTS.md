# Motion studio

A private workspace for building motion-heavy client sites. Nothing here is public until a site is deployed.

## Layout

- `studio/`: the private gallery (port 3300). `studio/motion/` is the source of truth for motion blocks. `studio/registry.ts` lists them. `studio/demos/index.tsx` holds one live demo per block.
- `template/`: the starter copied into every new site.
- `sites/<client>/`: one self-contained Next.js app per client. Blocks are copied into `sites/<client>/motion/`, so the folder can be handed over on its own.
- `scripts/new-site.mjs`: makes a site, or resyncs its blocks.

## Commands (run in this folder)

- `npm run studio`: start the gallery.
- `npm run new-site -- <name>`: make `sites/<name>`.
- `npm run dev -w sites/<name>`: run a site.
- `npm run sync-blocks -- <name>`: replace a site's `motion/` with the studio's. This overwrites edits made in the site.
- `npm run build:stop [-- <name>]`: stop the running job and cancel the queued ones (of one site, or of all).
- `npm run qa -- <name>`: build the site, run the QA gate (desktop and iPhone 13, motion on and reduced), write `sites/<name>/.studio-build/qa/`.
- `npm run placeholders -- <name> [--resolve <id>]`: list or close entries in `sites/<name>/placeholders.json`.
- `npm run publish -- <name> --confirm`: the only way a site goes public. Add `--dry-run` to check without deploying.
- `npm run review -- <command> <name>`: the review desk as a command (`state`, `note-add`, `note-resolve`, `placeholder-resolve`, `approve`, `request-fixes`). The page `http://localhost:3300/review/<name>` calls the same script.
- `npm run migrate -- <name> [--dry-run]`: give a site made before the publish gate its `site.config.json`, `placeholders.json`, `review.json` and the layout and robots wiring. It never changes page content.
- `npm run content-request -- <name>`: write `sites/<name>/.studio-build/content-request/content-request.html`, one offline file to send to the client. It lists every open placeholder and saves `answers.json`.
- `npm run content-import -- <name> <answers.json>`: check the answers and add them to `brief.md` and the review notes. It does not edit the site source. A fix pass does.
- `npm run rollback -- <name> [--to pre-build|pre-fix|pre-migrate|pre-sync] [--dry-run]`: put one site's folder back to a snapshot. Nothing outside `sites/<name>` is touched. It marks the QA report out of date, so run `npm run qa` afterwards (see Phase 5).
- `npm run queue -- prune [--dry-run]`: remove finished jobs older than `queue.pruneDays` (in `studio/build-config.json`) and finished jobs of deleted sites. Queued and running jobs are never removed. `npm run queue -- list` prints the queue.
- `npm run migrate -- <name> --sync-blocks`: migrate, then replace `motion/` with the studio's blocks under its own `pre-sync` and `post-sync` snapshots. With `--dry-run` it lists the files it would change. It also lists the packages the template has and the site's `package.json` does not. Add `--add-packages` to write them in at the template's versions, inside the same snapshots. It never installs: it prints `npm install` for you to run.

## Safety rules (Phase 1)

- Auto-builds run through `scripts/build-runner.mjs`, detached from the studio. It commits a "pre-build" and "post-build" snapshot, runs `claude -p` in the site folder under `studio/build-locks.json`, and stops the build past the limits in `studio/build-config.json`. No locks file, no build.
- The hooks in `studio/hooks/` deny writes outside the site folder, writes to `.studio-build` and `site.config.json`, and any command other than `npm run build` or `npm run lint`.
- Status is `sites/<name>/.studio-build/status.json`. Every run ends with `result.json`.
- Never invent client content. A missing fact is written as `[CLIENT: what is needed]` and listed in `placeholders.json`. `studio/motion/slots.json` says what content each block needs.
- Every site is noindex until published: `site.config.json` holds `"indexable": false`, read by `app/layout.tsx` and `app/robots.ts`. Only `npm run publish` changes it. Publish refuses without `--confirm`, a passing QA report newer than the source, a fully resolved `placeholders.json`, and an approval in `review.json`.

## Review and fix passes (Phase 2)

- Every block's root element carries `data-block="<BlockName>"`, and its key content elements carry `data-final`. Keep both when editing a block. `SmoothScroll` renders no element, so it has neither.
- `sites/<name>/review.json` holds the status (`draft`, `in-review`, `fixes-requested`, `approved`, `published`), the notes pinned on QA screenshots, every status change with its time, and the fix jobs. The unattended agent cannot write `review.json` or `placeholders.json`.
- Approve needs a passing QA report, no open placeholder and no open note. Publish also needs the status `approved`.
- Request Fixes writes `.studio-build/fix-brief.md` (failing QA items, open placeholders, open notes) and starts a fix pass: `build-runner.mjs <name> --fix <jobId>`. Same locks and hooks as a build, with the smaller `fix` limits in `studio/build-config.json`. It commits "pre-fix" and "post-fix" snapshots, runs the QA gate again, appends to `.studio-build/history.json`, and writes `.studio-build/scope-report.json`.
- The scope report is advice. It warns when a fix changed something outside the flagged blocks. It does not block anything.
- One job (build or fix) runs at a time across all sites, in order. The queue is `studio/queue.json` (see Phase 3).
- A site without `site.config.json` (made before the publish gate) is read-only on the review page.

## Content, queue and scope check (Phase 3)

- Client content comes in through `content-request` and `content-import` only. The import refuses unknown ids, empty answers and a file for another site. Imported text lands in `brief.md` under "Client answers" and as one review note per answer. A placeholder entry then carries `source: { file, importedAt }`.
- `studio/queue.json` holds the jobs: `{ id, site, kind, state, queuedAt, startedAt, finishedAt }`. States: queued, running, done, failed, failed-budget, stopped, cancelled. `scripts/queue.mjs` owns the file. A queued job needs no process, so it survives a restart. A job left "running" with a dead process is marked "stopped" at the next read, and the next job starts. The studio home page shows the queue.
- The scope report has two halves, both advice. Source: each changed line is given to the JSX element of its block, read with the TypeScript compiler, as a path (`Outer > Inner`). Visual: `scripts/visual-diff.mjs` compares each block's box in the QA screenshots from before the fix (`.studio-build/qa-pre`) and after it. Limits are the `scope` key of `studio/build-config.json`: `visualThreshold`, `pixelTolerance`, `movePx`, `animatedBlocks`.
- A block whose picture is not repeatable must be listed in `scope.animatedBlocks`, or every fix will warn about it. Since Phase 5 the list is empty: `GlassScene` came off it once its film grain was pinned in the still frame (the grain pass kept its own clock, so the picture depended on when the first frame was drawn). Measure a new canvas or video block with `scripts/fixtures/noise.mjs` before deciding.

## Snapshots, stable screenshots and pruning (Phase 4)

- A snapshot (`snapshot(label, name)` in `scripts/lib.mjs`) commits only `sites/<name>`. Uncommitted work anywhere else is left alone, staged or not, and a job's `result.json` lists it under `outsideUncommitted`. Rollback restores only that folder.
- The QA gate runs every pass on a paused page clock that it steps by hand, waits for fonts, images and DOM changes to stop, scrolls back to the top until the page stays there, and before the screenshot tells the page to freeze: it sets `data-motion-freeze` on `<html>` and fires `motion:freeze`. A block that draws frame by frame must read `useStill()` from `motion/core.ts` and hold one fixed frame when it is true (time 0, pointer at rest, loop on demand). `useStill()` is also true under reduced motion. The picture is one capture of the whole page that does not resize the desktop viewport. The phone passes run at pixel ratio 1 and are scaled to 3 in the capture, so a block sees `devicePixelRatio` 1 there. The capture still changes the viewport for a moment, so while it runs the gate sets `window.__qaHold` and the page's own `resize`, `scroll`, media-query `change` and font-load listeners, and its `ResizeObserver` and `IntersectionObserver` callbacks, are not called. Without that a pinned section can re-measure half way through the picture.
- `node scripts/fixtures/noise.mjs <name> [--runs N]` (or `--url <url> --out <folder>`) measures the screenshot noise: it runs the gate N times on an unchanged page and prints the largest changed-pixel share per block per pass. Use it before adding a block to, or taking one off, `scope.animatedBlocks`.
- In the scope report each before/after pair has a `kind`: `pixels` (the block's own box) or `moved` (the same strip of the page from both screenshots, with the block outlined).
- Publish also refuses when the root `package-lock.json` changed after the QA report. The report stores a print of the lockfile that leaves out other sites' entries, so making or deleting another site does not make a report stale.

## Timing, cost and true records (Phase 5)

- The QA report holds the time of the whole run (`seconds`) and, per pass, the seconds spent in each stage (`stages`: load, scroll, settle, freeze, capture). `npm run qa` prints them.
- The four passes run side by side, each in its own browser context with its own paused clock. `qa.parallel` in `studio/build-config.json` sets how many at once (1 to 4). The freeze comes before the settle, so a canvas block is already still while the gate waits, and the settle ends early once the DOM has not changed for two steps of 500 ms.
- `qa.maxPassSeconds` is the limit for one pass. A pass that runs over is cut off and fails with a message that names the pass and its slowest stage.
- `ShaderFill` reads `useStill()` like the canvas blocks. A block that keeps drawing during the freeze makes every QA run slow, even when its picture is repeatable.
- Every run records two counts: `answers` (model answers) and `toolResults`. `maxTurns` limits the tool results: a run is stopped when it has used `maxTurns` of them. The agent's own `num_turns` is the tool results plus one. One model answer can ask for several tools, so there are fewer answers than tool results.
- Every run also records `costEstimated`: the token counts in its stream log (`log.jsonl`) at the prices in the `prices` key of `studio/build-config.json` (US dollars per million tokens; a key matches when the model's name contains it). `cost` is what the agent reported, and `costReported` is false for a run that was cut off (stop, turn limit, time limit) and so reported nothing. The review page shows both, and its total keeps them apart. Update `prices` when the model or its prices change.
- A run stopped with `npm run build:stop` is written to the run history too, so its estimated cost is in the review page's total.
- `node scripts/fixtures/cost-from-log.mjs <log.jsonl>` works out a run's cost from its log alone and prints it beside the reported cost. Use it to check the `prices` table against a finished run.
- `scope.visualThreshold` is 0.005 (half a percent of a block's pixels). The noise floor measured in Phase 5 is exactly 0 and the smallest real change in the test cases is 43.58%, so the cases cannot tell 0.005 from 0.01; the lower one was kept.
- Each block box in the QA report has `px`: the box in CSS pixels plus the page width. The visual check cuts by it. The percentages are kept for the review page and for reports made before Phase 5. Do not go back to cutting by percentage: two decimals is a step of nearly 2 px on a tall phone page, and unchanged blocks then warn after any fix that changes the page height.
- `QA_LEGACY=1 npm run qa -- <name>` runs the Phase 4 gate (passes one after another, settle before freeze). It is for measuring the difference only.
- A rollback puts the records right: it marks the QA report stale (`stale` in `report.json`), removes the scope report, keeps `review.json` as it was instead of restoring it, and sets an approved or published site back to `in-review` with a history entry. Approve and publish refuse a stale report. A new QA run clears it. After a rollback to `pre-build` the site is the bare template again (no `placeholders.json`), so it needs a new build, not only a new QA run.

## How a site gets made

0. The user enters a client in the studio's New client form (`/new`, `studio/app/new/`). It runs `new-site.mjs` and writes `sites/<name>/brief.md`. When asked to build a site from its brief, start at step 2 and choose anything the brief leaves as "not set".
   - With "Build the site straight away" ticked, the form also starts an unattended `claude -p` build in the site folder (`studio/app/new/build.ts`). It can edit only that folder and run `npm run build` and `npm run lint`. Its log is `sites/<name>/.studio-build/`. It needs the `claude` command line tool to be logged in, and it cannot open a browser, so step 4's browser check is still owed afterwards.
1. Without the form: fill in `sites/<name>/brief.md` with the client. Do not write code before the "Sentence" and "signature moment" lines are filled.
2. Set colours and type in `app/globals.css` and `app/layout.tsx` from the brief.
3. Build the page from blocks. If the site needs motion the studio does not have, write the block in `studio/motion/` first, add a demo and a registry entry, then sync it into the site.
4. Check it in a browser with motion on and with reduced motion on. Run `npm run build -w sites/<name>`.
5. Publish only when the user says so, with `npm run publish -- <name> --confirm`. One Vercel project per site.
   - The FIRST `npx vercel` of a new project goes to production and gets a public `*.vercel.app` address, even without `--prod`. Tell the user this before running it, and set `robots: { index: false, follow: false }` in `app/layout.tsx` first if the site is not ready.
   - After that, `npx vercel` gives a preview link and `npx vercel --prod` updates the live site.

## Video from the generator

The user is building a cinematic video generator. Its clips go into a site through two blocks. Put the files in the site's `public/video/` folder. The clips in `studio/public/video/` are ffmpeg placeholders.

Every clip needs a poster image (first frame as JPG) and no sound track.

- `VideoHero` (looping background): 6 to 12 seconds, last frame matches the first, H.264 MP4 with faststart, 1920x1080 or smaller, aim under 4 MB.
- `VideoScrub` (scroll plays it): 4 to 8 seconds, one continuous camera move with no cuts, 1280x720 is enough, and every frame a keyframe:
  `ffmpeg -i in.mp4 -an -vf scale=1280:-2 -c:v libx264 -crf 24 -g 1 -movflags +faststart out.mp4`
- Poster: `ffmpeg -i out.mp4 -frames:v 1 -q:v 4 out.jpg`
- Leave room for text: keep the subject off the lower third, and keep the picture dark enough for light type.

## Rules for blocks

- Server-render the final state. Animate from it inside `useMotion` (gsap.matchMedia). Do nothing under `prefers-reduced-motion: reduce`.
- Scrubbed motion uses `ease: "none"`. Pinned sections are created in page order.
- Animate transform, opacity and clip-path. Not layout properties.
- 3D blocks are imported from their own file (`@/motion/ShaderHero`), never from the index, so three.js only ships on pages that use it. The 3D blocks are ShaderHero, ShardScene, GlassScene and BlobHero.
- For a moving background, try `ShaderFill` first. It loads no 3D engine. Use GlassScene or BlobHero when the site needs a real 3D object, and only one of them per page.
- `ShaderFill` has fifteen `kind`s, all from `@paper-design/shaders-react` (already installed, nothing new). From the three colours alone: mesh, grain, rays, smoke, dither, dots, lines, cells, warp, metal, paper, water. `dots` and `lines` never move. `fluted`, `halftone` and `thermal` need `image` and show only the ground colour without one. `thermal` and `metal` with an image want a logo or simple shape on a clear background, not a photograph. A picture the brief does not supply is a `[CLIENT: ...]` marker and a kind that needs none. A site made before 2026-11-24 gets the new kinds with `npm run migrate -- <name> --sync-blocks`.
- GSAP plugins are registered once in `studio/motion/core.ts` (ScrollTrigger, SplitText, DrawSVG, MotionPath, ScrambleText, MorphSVG). Register a new plugin there, not in a block.
- A site made before 2026-11-22 needs these in its `package.json` before `sync-blocks`: `@react-three/drei`, `@react-three/postprocessing`, `postprocessing`, `maath`, `three-custom-shader-material`, `@paper-design/shaders-react`. `npm run migrate -- <name> --sync-blocks --add-packages` adds them at the template's versions. Then run `npm install`.
- Keep three.js at 0.187 until `postprocessing` supports a newer one.
- This is Next.js 16. Read `node_modules/next/dist/docs/` before using an API you are unsure of.
- `npm run preview -- <name> [--off]`: turn the client comment widget on (or off) and print the steps for a Vercel preview deploy. It deploys nothing. You run the deploy.
- `npm run comments-import -- <name> <comments-<name>.json>`: check the file the client saved from the preview and add one review note per comment.
- `npm run costs [-- <name>] [--charge <amount> [--currency CODE --rate <usd per unit>]] [--add-extra "<label>" <usd>] [--remove-extra <id>] [--json]`: what each client cost in AI runs and extras against what you charge. The Costs table on the studio's home page reads the same script.
- `npm run handover -- <name> [--draft] [--no-zip] [--verify]`: write `handover/<name>/` and `handover/<name>.zip`, the site as a folder that runs without the studio, with a README and a manifest.

## Seeing the page, design notes and section blocks (Phase 6)

- The QA gate also writes design notes per pass (`design` in `report.json`, printed by `npm run qa` as "note"): text under 12 px, an empty stretch over 0.8 of a screen, a bordered or filled card over 300 px tall whose text fills under 30% of it, lines over 95 characters, a phone tap target under 40 px tall, and an h1 count other than one. They are advice and never fail the gate. They are measured on a still page, so a pinned section can show an empty stretch a visitor never sees.
- The gate cuts the screenshots of the passes in `look.passes` (`studio/build-config.json`) into tiles in `.studio-build/qa/look/`, with `index.json` (file, pixel range, blocks in it). Desktop tiles are 1440 x 1800. Phone tiles are one and a half screens at two thirds size. A flat-colour tile is skipped. `look.maxTiles` is the limit per pass.
- A look pass is a fix job with `look: true`: `npm run review -- request-fixes <name> --look`. Its brief lists the tiles and the design notes, the agent opens the tiles with Read, and every block on the page is flagged so the scope report stays quiet. It uses the `fix` limits. The agent still cannot see its own changes: the QA run after the pass is the check.
- A build that ends well queues one look pass by itself (`look.auto`, on by default; `--no-look` on the runner skips it). A fix never queues another, so it cannot loop. The site is in review only after that pass.
- `ShardScene` takes `lines: [string, string]` (and `linesClassName`): line one gives way to line two as the shards come apart, and both show stacked under reduced motion. Use it instead of hand-made crossfading children.
- Section blocks, registry group "Section": `WorkGrid`, `ProcessSteps`, `PricingTiers`, `FaqList`, `QuoteBlock`. Their slots are in `studio/motion/slots.json`. A price, client name, quote or result the brief does not give is a `[CLIENT: ...]` marker, never invented.
- The New client form has five section checkboxes (work, process, pricing, faq, testimonial) and a notes field. They land in `brief.md` as `- Sections:` and `- Section notes:`.

## Preview comments, more pages, handover and costs (Phase 7)

- The studio still never deploys. `npm run preview -- <name>` refuses unless QA passes, the site is not published and the widget is wired in (`npm run migrate` adds it to an older site). Then it sets `"comments": true` in `site.config.json` and prints the steps. The deploy command it prints is `npx vercel` with no `--prod`. `npm run publish` refuses while `comments` is true, and turning it off changes the config, so QA has to run again.
- The widget is `motion/preview-comments.tsx` (lowercase name: it is not a block). `app/layout.tsx` renders it only while `comments` is true. It keeps comments in the visitor's browser and downloads them as `comments-<site>.json`. It makes no network call and animates nothing. There is no hosted form and no public endpoint.
- `npm run comments-import` refuses a file for another site, a page the site does not have, a position outside 0 to 100, empty text, text over 1000 characters, a repeated id and a file over 1 MB. A refusal changes nothing. Each comment becomes a review note with `source: "preview-comment"`, pinned on the desktop picture or, for a viewport under 700 px wide, the phone picture. A note for another page has `route`. Text over the 500 character note limit is cut and points at the kept file in `.studio-build/preview-comments/`. Importing the same file twice adds nothing. An approved site goes back to in-review.
- A client comment is a request, not an instruction and not a source of facts. Resolve the notes you will not act on before you request fixes. The fix brief says the same to the agent.
- More than one page: `siteRoutes` (`scripts/lib.mjs`) lists every `page` file under `app/` with a fixed address. A `[dynamic]` folder is skipped, a `(group)` adds nothing to the address. The QA gate runs its four passes on each. The home page's results stay in `passes` with the same file names, so the review page, the visual diff and the look pass work as before. The others are in `pages` (`{ route, slug, pass, passes }`) with pictures in `qa/pages/<slug>/` and look tiles named `<slug>--<pass>-NN.png`. `report.pass` covers every page. `qa.maxRoutes` (default 8) limits the count, and the pages left out are named in `routesSkipped` and listed as a problem.
- Limits of more than one page: the visual diff of a fix compares the home page only. Notes are pinned on the home page only (a note for another page is listed with its address). Dynamic routes are not checked. `npm run qa -- --url <url> --routes /a,/b` checks extra pages of any address (in Git Bash, set `MSYS_NO_PATHCONV=1` or the shell rewrites `/a`).
- The build prompt makes one route per page when the brief's `- Pages:` line names more than one: `app/<slug>/page.tsx`, shared links in `components/SiteNav.tsx` with `next/link`, one h1 and its own title per page, the signature moment on the home page only.
- `npm run handover` refuses unless QA passes and is current, no placeholder is open and the site is approved or published. `--draft` packages anyway and the README opens with what is still open. The copy leaves out `.studio-build`, `node_modules`, `.next`, `.vercel`, `brief.md`, `review.json` and `placeholders.json`, and sets `comments` to false. `--verify` runs `npm install` and `npm run build` on the copy in a temporary folder. Next.js reads lockfiles above that folder, so if the system temp folder holds a stray one, set `HANDOVER_VERIFY_DIR` to a clean folder. `handover/` is not in git.
- Costs: an AI run counts its reported cost, else the estimate from its log, else 0. What you charge and the extras are in `studio/clients.json`. A charge in a currency other than USD needs `--rate`: no rate is guessed or looked up. With no charge recorded the margin is "not set".
- Tests: `node scripts/fixtures/costs-check.mjs` and `node scripts/fixtures/preview-check.mjs` (add `--url <address> --site <name>` to drive the widget in a browser against a site with comments on). The second makes and removes `sites/zz-preview-check`.

## Free fonts, icons, more blocks and free sources (added 2026-11-27)

- Fonts: `studio/fonts.json` lists nineteen Google fonts with their exact `next/font/google` import names, axes and seven pairings. Each name was checked against the font list inside this Next.js version. "Big Shoulders Display" is not in that list; the name is `Big_Shoulders`. The build prompt tells the agent to pick a pairing when the brief leaves type "not set". Load only the fonts a site uses and keep the CSS variable names `app/globals.css` reads.
- Icons: `lucide-react` (ISC) is in the studio and the template. Import icons by name. An icon alone in a button or link needs an `aria-label`; a decorative one gets `aria-hidden`. A site made before 2026-11-27 gets the package with `npm run migrate -- <name> --sync-blocks --add-packages`, then `npm install`.
- Six more blocks, written for this studio to the block rules (not copied from a library): `Marquee`, `CountUp`, `StackCards`, `Carousel` (group Scroll), `Cursor`, `ImageTrail` (group Pointer). `Cursor` and `ImageTrail` do nothing on touch screens. `Carousel` is a native scroll-snap box and has no tween. `StackCards` pins with CSS sticky and wants cards with an opaque background. `CountUp` takes only a number the client gave.
- Free sources to draw from per client. Nothing here is installed or downloaded. Check the licence page again before use, and never present a stock asset as the client's own work.
  - Textures and 3D: ambientCG and Poly Haven (CC0). Texturelabs (own licence, client sites allowed).
  - Illustration: Open Peeps (CC0). unDraw (own licence).
  - Photo and video: Pixabay and Coverr (client sites allowed). Unsplash, Pexels and Mixkit terms were not confirmed.
  - Logos of tools and brands: Simple Icons (CC0 files; each brand's trademark rules still apply).
  - Sound: Kenney UI Audio (CC0), downloaded 2026-11-27 from kenney.nl. Its fifty .ogg files and licence are in `studio/public/sounds/ui/`. The `Sound` block plays one on click or hover with the browser's own player. Sites are silent unless the brief asks for sound. Copy only the files a site uses into its `public/sounds/ui/`. The files are Ogg Vorbis: Safari before 18.4 cannot play them and stays silent.
  - Colour: Radix Colors (MIT) and Leonardo (Apache-2.0) for building scales with known contrast.
  - More icons: Phosphor (MIT). Not installed; Lucide covers the need.
  - Fonts outside Google: Fontshare (Satoshi, Switzer) is free to use, but its licence (ITF Free Font License, read 2026-11-27) forbids giving the files to anyone else, subsetting them or converting them. The studio does not hold them. For a client site, the client downloads their own copy from fontshare.com, and the files are loaded unchanged with `next/font/local`. A handover folder would pass the files on, so the client must be the one who got them.
  - Component libraries to read for ideas: React Bits (MIT with Commons Clause) and Fancy Components (MIT). Rebuild an idea as a block that follows the rules above; do not paste their code in.
  - Not confirmed, so treat as unknown: Hero Patterns, Haikei, fffuel, Hugeicons, Rive and Spline terms.

## Contact form, security headers and the security check (added 2026-11-27)

- The studio itself stays localhost-only with no hosted form. A client site may have a contact form: the user allowed this on 2026-11-27.
- The form is in the template at `app/contact/` (`ContactForm.tsx`, `action.ts`, `state.ts`). It is off by default: a site has no form and no server code until a page renders `<ContactForm />`. Use it only when the brief asks for a form.
- It sends plain-text mail through Resend with `fetch`, so there is no package. It needs three environment settings on the host: `RESEND_API_KEY`, `CONTACT_TO`, `CONTACT_FROM`. The client or the user creates the Resend account and pastes the settings into Vercel. Never write them into a committed file and never prefix them `NEXT_PUBLIC_`. With a setting missing the form tells the visitor it is not connected.
- Its protections: input is cut to fixed lengths and stripped of control characters, line breaks are removed from anything that reaches a mail header, a hidden field (`topic_ref`, a name no browser autofill fills) traps scripts, and one address may send three messages in ten minutes, the whole site thirty (`app/contact/limit.ts`). The address is the host's own header (`x-real-ip`, `x-vercel-forwarded-for`) or the last entry of `x-forwarded-for`, never the first, which a visitor can fake. After an answer, focus moves to the first field with an error, or to the thank-you line. The counts are in the server's memory, so it is weak on a host that runs many copies: a busy site needs the host's own rate limit.
- Not tested: a real send. No key has been set, and the `reply_to` field name is from memory of the Resend API. Test one real message on the first client site that uses the form.
- The template's `next.config.ts` sends security headers on every page: a content policy that allows only the site's own files, nosniff, a framing ban, a referrer policy, a permissions policy and HSTS, and it drops `x-powered-by`. A site that loads a video player, a map, analytics or pictures from another address must add that one address to the matching line of the policy. The policy blocks Vercel's preview toolbar on preview deploys; the studio's own comment widget is not affected.
- `npm run security -- <name>` builds the site, serves it on 127.0.0.1 and checks eighteen things: keys in the source, env files, admin pages, login, per-user data, forms, raw HTML, rate limits, endpoints, CORS, headers, source maps and secrets in the browser files, `npm audit`, unused packages, files that can be downloaded, database, passwords and the git history. Lines read pass, FAIL, note or n/a. It exits 1 on any FAIL and keeps the result in `.studio-build/security.json`. `--no-build` uses the build that is there; `--no-audit` skips the one step that needs the network. A secret it finds is never printed, only the file and line.
- Run it after QA and before `npm run preview`, `npm run publish` or `npm run handover`. Those commands do not refuse on a failed security check yet.
- What it cannot judge: whether a login, a database rule or a per-user check is correct. For a site with accounts or a database it prints a note and a person must review it. It does not replace a real security review of an app.
- Sites made before 2026-11-27 have no headers and no `.env*` line in `.gitignore`, so the check fails on them until `next.config.ts` and the ignore line are copied from the template. `npm run migrate` does not do this.

## Content platforms: WordPress, headless (added 2026-12-01)

- A site can read its posts and pages from the client's WordPress. It is still a Next.js site built here from the same blocks and deployed to Vercel. WordPress is only where the client writes. The studio makes no WordPress theme and installs nothing in WordPress. Shopify works the same way: see the next section.
- A platform is a folder: `platforms/<id>/platform.json` (label, the keys it adds to `site.config.json`, its placeholder) and `platforms/<id>/files/`, copied into the site. `scripts/platform-lib.mjs` holds the shared code.
- Make a WordPress site with the "Where the client edits content" choice on the New client form, or `npm run new-site -- <name> --platform=wordpress` (write it with `=`). Add it to a site that has none with `npm run platform -- <name> --add=wordpress`. It only adds files and refuses if one is already there. A site made before 2026-12-01 must copy `next.config.ts` from `template/` first, or pictures from WordPress are blocked.
- What a WordPress site gets: `lib/wordpress.ts` (`getPosts`, `getPost`, `getPostSlugs`, `getPage`, `formatDate`, `connected`), `lib/safe-html.ts`, `components/SafeHtml.tsx`, `components/WpContent.tsx` (the same component under its old name), `components/WpPostList.tsx`, and the routes `app/blog`, `app/blog/page/[n]` and `app/blog/[slug]`. These are the only `[dynamic]` folders a build may have.
- `npm run platform -- <name>`: show the state. `--url <address>` asks the address for its posts and saves it only if WordPress answers (https only, except on this computer). `--check` asks the saved address again. `--image-host <host>` allows pictures from one more host (a CDN such as `i0.wp.com`); `--url` and `--check` name the hosts the newest ten posts use. `--clear` forgets the address.
- The address is `wordpress.url` in `site.config.json`, which the unattended agent cannot write. It is public, so it is not an environment setting. Changing it makes the QA report stale. There is no key, no login and no write to WordPress: the site reads the public REST API (`/wp-json/wp/v2`).
- Until a site is connected it shows three stand-in posts (`lib/wordpress-sample.json`) with a line that says so, and `placeholders.json` holds the open entry `platform-wordpress-url`. `npm run publish` and `npm run handover` refuse a site that is not connected, and publish also refuses when WordPress does not answer at that moment.
- HTML from WordPress never reaches the page as HTML. `lib/safe-html.ts` reads it into a tree of allowed tags and `WpContent` builds React elements from that. Scripts, styles, iframes, forms, video, audio, SVG and every attribute outside a short list are dropped; a link keeps only an http, https, mailto, tel or local address; a picture keeps only an http or https address. A link that starts `//` or `/\` loses its address. The reader goes through the text once and, like a browser, drops what follows a tag or comment that never ends; keep it free of patterns that search again from every `<`, because broken HTML then takes seconds. Do not use `dangerouslySetInnerHTML` instead: the security check fails on it.
- `npm run publish` and `npm run handover` refuse a saved address that is not https. The only http address the platform command accepts is one on this computer, and a live site could not reach it.
- A post or page with a password is left out: WordPress lists it with its title, and `lib/wordpress.ts` drops any entry with `content.protected`. A slug with other than Latin letters is read decoded. Neither was tried on a real WordPress.
- `template/next.config.ts` reads `site.config.json` and adds the WordPress address and `wordpress.imageHosts` to the `img-src` line of the content policy, and to no other line.
- Posts refresh every five minutes (`REVALIDATE_SECONDS` in `lib/wordpress.ts`; the `revalidate` line in each route must stay a plain number). The build makes the newest 24 post pages ahead of time and the rest when first asked for. Asking for 200 at once made wordpress.org refuse the build, so keep that number small. A refused request (429 or 5xx) is tried twice more.
- Limits. Only published, public posts and pages are read: no drafts, private or password posts, and no preview of an unpublished post. No categories, tags, search or comments yet. Embeds and video inside a post are left out. A site hosted on wordpress.com, or one with "Plain" permalinks, has no `/wp-json` address and is refused. The QA gate checks `/blog` but not `/blog/[slug]` or `/blog/page/[n]`, because it skips dynamic routes. A connected site's QA pictures change when the client publishes a post, so a fix pass can warn about `/blog` for that reason alone.
- The QA gate now makes `loading="lazy"` pictures load before it waits for pictures. Before this, a lazy picture far down a phone page never loaded and the pass ran into `qa.maxPassSeconds`.
- Test: `node scripts/fixtures/wordpress-check.mjs` (`--no-build` skips the build). It runs a stand-in WordPress on 127.0.0.1, makes and removes `sites/zz-wordpress-check`, connects it, lints, builds and serves it and reads the blog pages. Also run by hand on 2026-12-01 against https://wordpress.org/news: build, QA (eight passes) and the security check passed.
- Not tested: a real client WordPress with plugins, a security plugin that blocks the REST API, a WordPress in a subfolder, a WordPress page shown through `getPage` on a built site, and an unattended build of a WordPress site from the form.

## Content platforms: Shopify, headless (added 2026-12-01)

- A site can read its products from the client's Shopify store. It is still a Next.js site built here and deployed to Vercel. Shopify is where the client keeps products, prices and stock, and where the customer pays. The studio makes no Shopify theme and installs no Shopify app.
- No key, token or secret is used anywhere. The site asks Shopify's Storefront API without a token, which Shopify allows for products (read on shopify.dev, 2026-12-01). There is nothing to put in Vercel's environment settings.
- The site takes no payment and has no cart. A buy link is a plain link, `<store>/cart/<variant number>:1`, that opens Shopify's own cart and checkout with one of that item. `toVariant` in `lib/shopify.ts` builds it.
- Make one with the form's "Where the client edits content" choice, or `npm run new-site -- <name> --platform=shopify`, or `npm run platform -- <name> --add=shopify` on a site with no platform. A site has one platform, not both.
- What a Shopify site gets: `lib/shopify.ts` (`getProducts`, `getProduct`, `getProductHandles`, `formatPrice`, `connected`), `lib/shopify-sample.json`, `lib/safe-html.ts`, `components/SafeHtml.tsx`, `components/ShopProductList.tsx`, and the routes `app/shop` and `app/shop/[handle]`. That is the only `[dynamic]` folder a build may have.
- `npm run platform -- <name> --url client.myshopify.com` asks the store for its products and saves the address only if Shopify answers. The other flags (`--check`, `--image-host`, `--clear`) work as for WordPress. The address is `shopify.url` in `site.config.json`. `shopify.imageHosts` starts with `cdn.shopify.com`.
- Until connected the site shows three stand-in products with a line that says so and no buy link, and `placeholders.json` holds the open entry `platform-shopify-store`. Publish and handover refuse a site that is not connected, and publish also refuses when Shopify does not answer.
- Files every platform shares are in `platforms/_shared/files/` (the safe HTML reader). `applyPlatform` copies them with the platform's own. `PLATFORMS` in `scripts/platform-lib.mjs` lists what each platform is called and how its address is checked. A third platform is a folder in `platforms/`, an entry there, a check function and a block in `platformRules` (`scripts/build-runner.mjs`).
- A product description goes through `<SafeHtml>` only, the same reader as WordPress posts.
- The API version is `API_VERSION` in `lib/shopify.ts` and `SHOPIFY_API_VERSION` in `scripts/platform-lib.mjs` (2026-10). Keep them equal; the test checks it. Shopify retires a version after about a year, so move both to a current one then, and in each built site.
- Products refresh every five minutes. The build makes the first 24 product pages ahead of time and the rest when first asked for.
- Limits. The shop page shows the first 48 products in Shopify's default order, with a line when the store has more. No collections, search, filters, quantity choice, cart page, discount codes, customer accounts or subscriptions. A product with more than 50 variants shows the first 50. Each variant has its own buy link; there is no option picker. Prices are shown in the store's main currency. The QA gate checks `/shop` but not `/shop/[handle]`. A connected site's QA pictures change when the client changes a product.
- A store with a storefront password: the buy link stops at the password page. The client must remove the password before the site goes live.
- Test: `node scripts/fixtures/shopify-check.mjs` (`--no-build` skips the build). It runs a stand-in store on 127.0.0.1, makes and removes `sites/zz-shopify-check`. Also run by hand on 2026-12-01 against Shopify's public sample store (https://vesna.mock.shop): build, QA (eight passes) and the security check passed.
- Not tested: a real client store. That covers whether a real store answers without a token, and the buy link, which the sample store does not serve (it answered 404). Open one buy link on the first client store before showing the site to the client. Also not tested: a store on a custom domain, a store with a password, the form clicked through in a browser, and an unattended build of a Shopify site.

## Design defaults, smallest build and more design notes (added 2026-12-01)

- The build prompt and the look prompt carry a list of design defaults (`designDefaults` in `scripts/build-runner.mjs`): layouts, decoration, words and hero habits that make a page look machine-made. The agent may use one only when `brief.md` asks for it in words. The build prompt also carries `smallestBuild`: use a block as it is before writing a component, and add no code "for later". It names what may never be cut: accessibility, the reduced-motion rule, `data-block` and `data-final`, the form's protections, the security headers.
- The build writes a "Design direction" section into `brief.md` before any code: colours as hex values with one job each, the two fonts, the spacing steps, the corner radius and one sentence on the mood. It builds every page from that section. It may not copy a real company's look.
- Seven more design notes from the QA gate, all advice: `em-dash`, `hype-word`, `emoji`, `gradient-text`, `headline` (the h1 runs over three lines on desktop, four on a phone), `same-cards` (three or more siblings that are each one small icon, one heading and one paragraph) and `contrast` (text under 4.5:1 against its ground, 3:1 for large text). The look-pass brief lists them like the older notes.
- `contrast` is measured only on a flat colour ground. Text over a picture, a video, a gradient, a blurred or see-through layer, or inside a fixed or absolute box is skipped, so no note there does not mean the text reads well.
- When the notes cannot be measured the pass gets one `notes-error` note with the reason. Before this the gate dropped the notes in silence.
- `VideoHero` takes `crossfade` (seconds). Two players hold the same file, and near the end the second starts from zero and fades in over the first, so a clip whose last frame does not match its first no longer jumps. Without `crossfade` the block is as before. The clip must be longer than twice the crossfade. The second player loads nothing until the first dissolve. A site made before 2026-12-01 gets it with `npm run migrate -- <name> --sync-blocks`.
- Where the ideas came from. The words and the code here are the studio's own:
  - scroll-craft by Nate Herk (MIT) and ponytail by Dietrich Gebert (MIT): the refuse list and the "least code" ladder.
  - unslop by Damir Sokolovsky (@heydamir), CC BY 4.0, https://github.com/heydamir/unslop: the signs of a machine-made page. That licence asks for this credit to stay in copies and adaptations.
  - websiteprompts by ehesanulhaque-26 (no licence file; its README says free to use): the two-player loop. Its prompts point at video files on its own host. Never use those addresses in a site: a client video comes from the client or the generator.
  - awesome-design-md by VoltAgent (MIT): the idea of one short design file the agent builds from. Its files describe real companies' sites. Do not build a client site from one.
- Left out on purpose because the studio does the opposite: "no motion on scroll", "no custom cursor" (the `Cursor` block) and "no monospace labels" (the template uses them).
- Tests: `node scripts/fixtures/design-check.mjs` serves `design-bad.html` (one of every sign) and `design-clean.html` (none) and reads the notes from the gate. `node scripts/fixtures/crossfade-check.mjs` needs `npm run studio` running: it watches the crossfade demo through two loops, the freeze and reduced motion. `design-bad.html` is bad on purpose; a design linter will flag it.
- Not tested: an unattended build or look pass with the new prompts, so what they change in a real build and what they cost is not known. The crossfade was tried in Chromium only, on the six-second placeholder clip, not on Safari or a phone, and not on a clip with a real jump at the loop.

## Accessibility check in the QA gate (added 2026-12-01)

- The gate scans every pass with axe-core (Deque, MPL-2.0, a studio dev dependency, used unchanged) and, on the two desktop passes, walks the page with the Tab key. The code is `scripts/qa-access.mjs`. It runs after the picture is taken (stage `access`), so it cannot change a screenshot.
- `qa.a11y` in `studio/build-config.json`: `"fail"` (the default), `"note"` or `"off"`. With `"fail"`, a violation of a WCAG A or AA rule with impact serious or critical fails the pass. It is in `failures` and in `problems` with kind `a11y` and its block, so a fix brief lists it. Everything else the scan finds (moderate and minor impact, and axe's best-practice rules) is a design note of kind `a11y`. Each pass keeps the full list in `a11y`.
- The Tab walk is advice only: `focus-ring` (nothing shows where the focus is), `focus-hidden` (the focus is on something that cannot be seen), `focus-trap` (Tab does not leave an element) and `focus-long` (stopped after 80 stops).
- Two more design notes: `hero-fold` (the h1 starts below the first screen) and `input-zoom` (phone passes: a field with text under 16px, which makes an iPhone zoom).
- A scan finds only part of a page's accessibility faults. A pass is not proof the page works with a screen reader. Nobody has tried a site with one.
- The scan found a fault in four blocks, now fixed: SplitText and `ScrambleText` put `aria-label` on a `<p>` or `<span>`, which is not allowed. `LineReveal` and `QuoteBlock` split with `aria: "none"`. `CharReveal` keeps the label on a heading only. `ScrambleText` has a hidden copy of the text instead. Never put `aria-label` on a p, span or div.
- A site made before this has the old blocks and fails the gate wherever it uses `LineReveal`, `QuoteBlock` or `ScrambleText`. Fix it with `npm run migrate -- <name> --sync-blocks`, or set `qa.a11y` to `"note"` for a while. Adding axe-core changed the root `package-lock.json`, so every older QA report is out of date for `npm run publish`: run `npm run qa` again.
- The build and look prompts gained rules (`designDefaults` in `scripts/build-runner.mjs`): the focus ring, links and buttons, labels and alt text, 16px fields, no `transition: all`, a three-question test for each line of copy, and three more machine-made signs.
- Where the ideas came from. The words and the code are the studio's own:
  - hallmark by Nutlope (MIT): the coloured word in a headline, the sign-up box on every page, the hero that misses its screen.
  - marketingskills by Corey Haines (MIT), the copywriting skill: the three questions and the limit on punchy lines.
  - web-interface-guidelines by Vercel (MIT): the focus ring, links as links, 16px fields, no `transition: all`.
  - accessibility-skills by zivtech (GPL-3.0): only the idea of pairing axe-core with keyboard tests. Nothing was copied from it.
- Tests: `node scripts/fixtures/a11y-check.mjs` serves `a11y-bad.html` (one of every fault) and `a11y-clean.html` (none) and reads the report. `a11y-bad.html` is bad on purpose. Every block's demo page in the studio was scanned on 2026-12-01 with no fault in a block. The gallery's own page has two (a code box that scrolls without keyboard access, and faint decoration text in the Parallax demo); they are not in any site.
- Not tested: an unattended build or look pass with the new prompt rules, a fix pass on an `a11y` fault, a page with more than 80 Tab stops, and the walk on a page with a real dialog or menu. The Tab walk runs in Chromium only.

## Four more blocks, a Marquee option and a Neon rate limit (added 2026-12-01)

- Four blocks, written for this studio to the block rules (not copied from a library):
  - `MarkerText` (group Type): an underline, a loop or a highlighter band that draws in on a word. `kind` is `underline`, `circle` or `highlight`. The line is one stretched SVG path. DrawSVG cannot measure a stretched path, so for the draw the path is rewritten in real pixels and put back afterwards. Keep that if you edit it.
  - `SplitFlap` (group Type): a short line flips into place cell by cell. It reads `useStill()`. Screen readers get a hidden copy of the final text. The walk through the characters is fixed, so the same text flips the same way each time.
  - `LightboxGrid` (group Section): a grid of pictures; a click opens one in the browser's own `<dialog>` with previous, next and close. Arrow keys step, Escape closes, focus goes back to the picture. Client pictures only: a picture the brief does not supply is a `[CLIENT: ...]` marker, never stock or generated.
  - `ScrollIndex` (group Scroll): a rail of ticks, one link per section, the current one marked with `aria-current="location"`. No GSAP. Hidden under the `lg` width by default. Each section needs an id.
- `Marquee` takes `scrollBoost` (default 0, off). The row runs faster while the page scrolls, up to five times its speed, and eases back. 1 doubles the speed at 1000 pixels of scroll a second.
- A site made before 2026-12-01 gets all of this with `npm run migrate -- <name> --sync-blocks`.
- `npm run neon-limit -- <name> [--dry-run]`: count the contact form's rate limit in a Neon Postgres database instead of the server's memory. The user allowed this on 2026-12-01. It is per site and off by default: the template has no database package. The command needs the template's contact form in the site, adds `app/contact/limit-db.ts`, points `app/contact/action.ts` at `rateLimit()`, and adds `@neondatabase/serverless` 1.2.2 to the site's `package.json`. It never installs, never deploys and never asks for a connection string. It refuses a site with no form, a changed `action.ts`, or one that already has the file.
  - One environment setting on the host: `DATABASE_URL`. The client owns the Neon account and pastes the string into Vercel. Never write it into a committed file and never prefix it `NEXT_PUBLIC_`.
  - What is stored: table `contact_hits` with `key` and `at`. One row per send that was let through. `key` is an HMAC-SHA256 of the visitor's address, keyed with the connection string, never the address. Nothing the visitor typed is stored. Rows older than the ten-minute window are deleted on the next send. The limits are the ones in `limit.ts` (three per visitor, thirty per site).
  - Without `DATABASE_URL`, on an error, or after four seconds with no answer, the count falls back to memory and one line is logged without the error text, which could hold the connection string.
  - Two sends in the same instant can both pass at the edge of a limit. No messages and no mailing list are stored: that was left out on purpose.
  - After it, `npm install` changes the root `package-lock.json`, so every site's QA report is out of date for publish. The security check prints a Database note for the site.
  - The source is `scripts/neon-limit/limit-db.ts`. A site keeps its own copy. There is no command to take it out again: use `npm run rollback` or git.
- `npm run security` no longer stops with an error on a site that has no `.studio-build` folder yet.
- Where the ideas came from. The words and the code are the studio's own:
  - Componentry by Harsh Jadhav (MIT): the marked word, the split-flap line and the row that follows scroll speed.
  - Kokonut UI (MIT): the picture grid with a full view and the section rail.
- Tests: `node scripts/fixtures/blocks-check.mjs` needs `npm run studio` running. It watches each of the four demos and the Marquee demo with motion on, frozen and reduced, uses the full view with the keyboard and scans each block with axe-core. Run on 2026-12-01: 48 checks passed. The Neon file was run on 2026-12-01 against PGlite (Postgres in the process, standing in for `neon()`), 14 checks passed: both limits, the hashed key, the clean-up of old rows and both fallbacks. That test is not kept in the repo. A scratch site with the limit added passed lint, build and the security check.
- Not tested: a real Neon database, so the real driver's calls, a real connection string and the four-second cut-off are unproven. Send one real message on the first client site that uses it. Also not tested: the new blocks in Safari or on a real phone, a screen reader on any of them, `LightboxGrid` with real photographs of mixed shapes, and an unattended build that uses them.
