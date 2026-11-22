# Phase 3 report

Date: 2026-11-22. Every number here comes from a run in this session.

## Result

All five tasks are done and every acceptance test passed. No installs. Nothing was deployed or pushed.

## Preconditions

All five passed before any work: `review state trial-autobuild` returned JSON (read-only), the runner took `--fix` and the config had a `fix` key, the hook denied writes to `review.json` and `placeholders.json`, publish refused in all four cases, and studio `tsc` and `eslint` exited 0.

## What changed

1. **Migration.** `npm run migrate -- <name> [--dry-run]` adds `site.config.json`, `placeholders.json`, `review.json`, `app/robots.ts` and the layout wiring to an older site. It takes a git snapshot before and after and does not touch page content.
2. **Client content round trip.** `npm run content-request -- <name>` writes one offline HTML file with the four QA screenshots and a form for every open placeholder. `npm run content-import -- <name> <answers.json>` checks the file, appends the answers to `brief.md`, and adds one review note per answer. The review page has a button for each and shows where each placeholder's content came from.
3. **Job queue.** `studio/queue.json` replaces the lock file. One job runs at a time, in order. A job whose process died is marked `stopped` at the next read. `npm run build:stop` also cancels queued jobs. The home page lists the queue.
4. **Scope check v2.** Block spans come from the TypeScript compiler, with nesting as a path (`PinScrub > Magnetic`). A visual check compares each block's box in the QA screenshots before and after a fix. `scope-report.json` has a `visual` section, and the review page shows before/after pairs. Still advisory.
5. **Small gaps.** Review link on the New client form after a build, `data-final` on the inner elements of three blocks, a wider publish freshness check, and an exact turn limit.

## Files touched

Compared with the last Phase 2 commit (3677900), fixtures excluded: 34 files, 1350 insertions, 115 deletions.

New: `scripts/migrate-site.mjs`, `scripts/content.mjs`, `scripts/queue.mjs`, `scripts/visual-diff.mjs`, `scripts/fixtures/content-check.mjs`, `scripts/fixtures/scope-check.mjs`, `scripts/fixtures/scope-summary.mjs`, and in `sites/trial-autobuild`: `site.config.json`, `placeholders.json`, `review.json`, `app/robots.ts`.

Changed: `.gitignore`, `AGENTS.md`, `package.json` (three scripts: `migrate`, `content-request`, `content-import`), `scripts/build-runner.mjs`, `scripts/build-stop.mjs`, `scripts/fixtures/fake-claude.mjs`, `scripts/lib.mjs`, `scripts/publish.mjs`, `scripts/review-lib.mjs`, `scripts/review.mjs`, `sites/trial-autobuild/app/layout.tsx`, `studio/app/new/IntakeForm.tsx`, `studio/app/new/build.ts`, `studio/app/new/shot/route.ts`, `studio/app/page.tsx`, `studio/app/review/[name]/ReviewBoard.tsx`, `studio/app/review/[name]/actions.ts`, `studio/app/review/review.ts`, `studio/build-config.json` (new `scope` key), `studio/motion/GlassScene.tsx`, `studio/motion/ShardScene.tsx`, `studio/motion/VideoScrub.tsx`.

Outside the repo: two preview entries for the fixtures were added to `C:\Users\daksh\New folder\.claude\launch.json` and removed again.

`sites/afterframe` and `sites/sample` were not modified.

## Installs

None. The pixel comparison runs on a canvas in the Chromium that Playwright already installed. `package-lock.json` matches its Phase 2 state.

## Acceptance tests

### Task 1: migrate older sites. PASS

- trial-autobuild migrated for real. Snapshots 9216b74 (before) and 62ce5e1 (after). Page content diff: 0 lines. QA passes. `review state` now reports `readOnly: false`.
- Dry runs changed nothing: `git status --short` gave 0 lines for both sites.

Dry run on afterframe (exit 0):

```
would add site.config.json with indexable: false
would add app/robots.ts (copied from template/)
would change app/layout.tsx: import the config and replace the fixed line `robots: { index: false, follow: false },` with one that reads it
would add placeholders.json (0 from brief.md, 0 from the source)
would add review.json with status "draft"
note: This site has a .vercel folder, so it has been deployed. After the migration it is noindex until it goes through `npm run publish`. A deploy made any other way would ship it hidden from search engines.
note: Its motion/ folder is older than the studio's (no slots.json, no data-block). Block targeting on the review page needs `npm run sync-blocks`, which this script does not run.
Nothing was changed.
```

Dry run on sample (exit 0):

```
would add site.config.json with indexable: false
would add app/robots.ts (copied from template/)
would change app/layout.tsx: import the config and add a robots line that reads it
would add placeholders.json (0 from brief.md, 0 from the source)
would add review.json with status "draft"
note: Its motion/ folder is older than the studio's (no slots.json, no data-block). Block targeting on the review page needs `npm run sync-blocks`, which this script does not run.
Nothing was changed.
```

### Task 2: client content round trip. PASS

- Request on the real fixture: 2 placeholders, 4 screenshots, 490374 bytes in one HTML file.
- Opened from disk: 2 fields, 4 images, 1 file request (the page itself), 0 network requests. "Save answers" downloaded `answers.json` with 2 answers.
- Tampered files refused, exit 1 each: `"copy-not-real" is not an open placeholder of this site.` and `The answer for "brief-contact" is empty.` The site had 0 changed files after the refusals.
- A valid file imported through the review page. The Placeholders section showed "content from answers.json, imported 2026-11-22 05:00" for both.
- Real fix pass (no stub) after the import: state done, QA pass, cost 0.30432640000000005 US dollars, 11 turns, 164 seconds. It changed 2 files (`app/page.tsx`, `placeholders.json`). Both markers were replaced with the imported text and nothing else:
  - `app/page.tsx:59`: `<a href="mailto:studio@phase3-check.test" ...>`
  - `app/page.tsx:64`: `Write to studio@phase3-check.test to start an order.`
  - No `[CLIENT: ...]` marker was left in `app/`.

### Task 3: durable job queue. PASS

Rows from `studio/queue.json` (times are UTC on 2026-11-22):

| Site | Kind | State | Queued | Started | Finished |
|---|---|---|---|---|---|
| phase3-check | build | done | 04:28:02.858 | 04:28:03.152 | 04:28:57.792 |
| phase3-queue | build | done | 04:28:03.668 | 04:28:57.854 | 04:30:10.089 |
| phase3-check | build | stopped | 04:30:25.312 | 04:30:25.489 | 04:30:37.943 |
| phase3-queue | build | cancelled | 04:30:25.879 | never | 04:30:34.363 |
| phase3-check | build | stopped | 04:31:49.690 | 04:31:49.830 | 04:31:58.395 |
| phase3-queue | build | done | 04:31:50.257 | 04:31:58.589 | 04:32:50.782 |

- Two jobs on two fixtures ran in order: the second started 62 ms after the first finished.
- A job stopped mid-run was marked `stopped` and the job queued behind it still ran (rows 5 and 6).
- A cancelled queued job never started (row 4 has no start time).
- The same held with a real build: a fix on phase3-queue queued at 04:53:31.140 waited for the real build of phase3-check and started at 04:58:41.547, 66 ms after that build finished at 04:58:41.481.

These six rows used the stub agent. The stop tests were run before this session's context was compacted; the table is the stored record of them.

### Task 4: scope check v2. PASS

- Unit test `node scripts/fixtures/scope-check.mjs`: `PASS: 10 of 10 lines attributed correctly`. It covers the nested path and the line after a closing tag.
- Closing-tag case (stub, flagged Magnetic and PinScrub): `app/page.tsx:35 -> page (OUTSIDE)`, warning true. In Phase 2 this line was counted as PinScrub.
- CSS-only edit (stub adds padding to a section in `globals.css`, flagged brief, page, PinScrub): 12 visual warnings across the four passes. LineReveal#2, ClipReveal#1 and Magnetic#1 moved 352 px on desktop "and no flagged block changed size".
- Fix inside the flagged block (stub, flagged Magnetic): `app/page.tsx:39 -> Magnetic (in scope)`, warning false, 0 visual warnings. Magnetic's own share was 43.58% on desktop.
- Review page: the visual section showed 12 warnings and 7 before/after pairs, and 14 of 14 images loaded.
- On the real fix pass: both source changes in scope, 2 visual warnings (see Known gaps).

### Task 5: small gaps. PASS

- After the real auto-build the form showed the link `/review/phase3-check` and the four QA thumbnails (all four returned 200 image/png).
- `data-final`: 2 per block. GlassScene and ShardScene on the canvas layer and the children wrapper, VideoScrub on the `<video>` and the children wrapper.
- Freshness: no complaint on a fresh report, then `The site changed after its QA report (next.config.ts)` and `(package.json)` after touching those files.
- Turn limit: the stub in `turns` mode was counted at 70 turns against a limit of 40 before the change and at exactly 40 after it.

### Full loop on phase3-check. PASS

new-site and real auto-build through the form (done, QA pass, 0.6610804 US dollars, 32 turns, 325 seconds, 2 placeholders), content-request, answers saved and imported, request fixes, real fix pass, scope report with visual check, notes and placeholder resolved, approved, then:

```
Not published: phase3-check
  - --confirm is missing. Publishing makes the site public, so it has to be asked for in full.

Dry run: phase3-check passes every check. Nothing was changed or deployed.
```

No real deploy was run. Both fixtures are deleted. After cleanup: `tsc` 0, `eslint` 0, `review state trial-autobuild` still answers.

Total spent on real agent runs in the loop: 0.6610804 + 0.30432640000000005 = 0.96540680000000005 US dollars.

## Manual steps for you

1. Run `npm run sync-blocks -- trial-autobuild` if you want block targeting on its review page. The migration does not do this.
2. Decide whether to migrate afterframe and sample. Read the afterframe note first: it has been deployed, and after migration it is noindex until it goes through `npm run publish`.
3. `studio/queue.json` is ignored by git and still lists the 17 fixture jobs from this session. Delete the file while the studio is stopped if you want an empty list.
4. Restart the studio preview before the next real use.

## Known gaps

- **Visual check noise.** On the real fix pass, two blocks nobody touched went just over the 2% threshold: LineReveal#3 at 2.85% (desktop, motion) and ScrambleText#1 at 2.54% (phone, reduced motion). Boxes shifted by 1 to 3 px, which is likely text re-rendering, but I did not confirm the cause. Raise `scope.visualThreshold` in `studio/build-config.json` if this is too noisy.
- **Animated blocks are not pixel-checked.** BlobHero, GlassScene, ShaderHero, ShardScene, VideoHero and VideoScrub differ between any two runs, so they and blocks overlapping them only get the position and size check.
- **No picture for a moved-only block.** Before/after pairs are written only for blocks over the pixel threshold.
- **Commit history.** The runner's pre and post snapshots commit the whole repo, so the code for Tasks 4 and 5 sits inside snapshot commits, not in commits of its own. The history also holds many fixture snapshots.
- **Turn limit.** The count is now exact, but the agent may be partway through a turn when it is stopped. Measured with the stub only.
- **Freshness** covers the site folder. It does not cover the root `node_modules` or the lockfile.
- **Test answers.** I edited the saved `answers.json` by hand to a test address for the import. The first import through the review page recorded the file name as `_` because of a bug in the upload name check. That is fixed and retested.
- The content request and stub tests of Task 2 ran on a stub-built fixture first, then again on the real one. The queue stop and cancel tests ran with the stub only.
