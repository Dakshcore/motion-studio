# Phase 4 report

Date: 2026-11-22. Every number below comes from a run made in this phase.

## Preconditions

All six passed before work began: review state of trial-autobuild (readOnly false), migrate dry run on sample (exit 0, nothing changed), queue list (worker null), scope-check (PASS), `scope` key in `studio/build-config.json`, studio tsc and eslint (both exit 0).

## Changes

1. **Site-only snapshots.** The runner's pre and post snapshots commit only `sites/<name>`. Uncommitted files outside the site are left alone and listed in the result as `outsideUncommitted`. New `npm run rollback -- <name> --to pre-build|pre-fix|pre-sync` restores only that site's folder.
2. **Stable QA screenshots.** The gate runs each pass on a paused page clock that it steps by hand. It waits for fonts, images and DOM changes to stop, returns to the top until the page stays there, then freezes motion (`data-motion-freeze` on `<html>`, `motion:freeze` event, `useStill()` in `motion/core.ts`). The picture is one capture of the whole page. While it is taken the gate sets `window.__qaHold`, and the page's `resize`, `scroll`, media-query `change` and font-load listeners and its `ResizeObserver` and `IntersectionObserver` callbacks are not called.
3. **Visual check.** A block that only moved or changed size now gets a before/after pair cut from the same strip of the page, with the block outlined. Each pair has a kind, `pixels` or `moved`, and the review page labels it.
4. **Queue.** `npm run queue -- prune` (and `--dry-run`) removes finished jobs older than `queue.pruneDays` (14) and jobs whose site is gone. Queued and running jobs are never removed. The home page has a "Prune finished jobs" button.
5. **Publish freshness** covers the root lockfile. The QA report stores a print of the lockfile entries this site can see. Publish refuses if the print differs.
6. **Migration.** `npm run migrate -- <name> --sync-blocks` runs sync-blocks after the migration with its own pre-sync and post-sync snapshots. The dry run lists the files sync-blocks would add or replace.
7. `scripts/fixtures/noise.mjs` measures screenshot noise over N runs.

## Files touched

Outside `sites/`, compared with the end of Phase 3 (22 files, 661 insertions, 67 deletions):

AGENTS.md, package.json, scripts/build-runner.mjs, scripts/fixtures/noise.mjs (new), scripts/fixtures/scope-summary.mjs, scripts/lib.mjs, scripts/migrate-site.mjs, scripts/publish.mjs, scripts/qa-check.mjs, scripts/queue.mjs, scripts/rollback.mjs (new), scripts/visual-diff.mjs, studio/app/page.tsx, studio/app/queue-actions.ts, studio/app/review/[name]/ReviewBoard.tsx, studio/app/review/review.ts, studio/build-config.json, studio/motion/BlobHero.tsx, studio/motion/GlassScene.tsx, studio/motion/ShaderHero.tsx, studio/motion/ShardScene.tsx, studio/motion/core.ts.

In `sites/`: only `sites/trial-autobuild/motion/` (Task 5). `sites/afterframe` and `sites/sample` were not changed. Outside the repo: the two fixture entries were removed from `.claude/launch.json` in the parent folder.

## Installs

None. `package-lock.json` is identical to the committed one after the fixtures were removed.

## Acceptance tests

| Task | Test | Result |
| --- | --- | --- |
| 1 | Snapshot commits list only the site's files; outside edit stays uncommitted; rollback leaves it in place | PASS |
| 2 | Two QA runs on an unchanged fixture: no block above the threshold | PASS |
| 2 | Before and after noise tables in this report | PASS |
| 2 | CSS-move case still caught; fix inside a flagged block gives no warning | PASS |
| 3 | `animatedBlocks` shorter, remaining entry has a measured reason | PASS |
| 3 | CSS-move case shows a pair for every warned block | PASS |
| 4 | Prune keeps running and queued jobs, removes the rest | PASS |
| 4 | Real job stopped mid-run is marked stopped; next job runs | PASS |
| 4 | Measured overshoot in the report | PASS (turns measured; dollar cost of a killed run is not available, see below) |
| 4 | Lockfile change after QA makes publish refuse | PASS |
| 5 | trial-autobuild: block targeting, QA passes, content diff empty outside `motion/` | PASS |
| 5 | Dry runs change nothing | PASS |
| Verify | Full loop on phase4-check with the real agent | PASS |

### Task 1

Checked at the start of the phase with an uncommitted studio edit and a stub build. It was also true in every later run: the last three fix passes each recorded 4 uncommitted files outside the site (`AGENTS.md`, `package-lock.json`, `scripts/qa-check.mjs`, `sites/phase4-check/review.json`), and all were still uncommitted after each fix and each rollback.

### Task 2: noise tables

Largest changed-pixel share per block, per pass.

Before (Phase 3 gate, stub-built page, 3 runs):

| Pass | ShaderHero#1 | LineReveal#1 | Other blocks |
| --- | --- | --- | --- |
| desktop-motion | 67.71% | 43.32% | 0.00% |
| desktop-reduce | 1.94% | 1.29% | 0.00% |
| iphone13-motion | 81.55% | 61.33% | 0.00% |
| iphone13-reduce | 0.36% | 0.00% | 0.00% |

After (new gate, stub-built page, 4 runs): every block in every pass 0.00%, moved 0 px.

A second problem showed up on the page the real agent built (9 block types, a pinned section). With the gate as it stood then, 3 runs gave, in desktop-motion: ClipReveal#2 0.16%, Tilt#1 0.16%, ClipReveal#3 0.17%, Tilt#2 0.17%, PinScrub#1 2.42%, ScrambleText#1 12.61%, LineReveal#4 14.99%, Magnetic#1 32.37%, LineReveal#5 13.24%. Other passes 0.00%. Cause: the capture changes the viewport for a moment, the page reacted to it (831 DOM changes during the capture), and in some runs the pinned section was drawn collapsed. The hold described under Changes fixed it: DOM changes during capture went to 0 in all four passes.

After the hold (real-built page, 3 runs): all 60 block rows 0.00%, moved 0 px.

Threshold: `scope.visualThreshold` stays 0.02 (2%). The measured floor is 0.00%, so the whole 2% is margin. A tighter value of 0.005 was tried before the hold and made the inside-block case warn (PinScrub#1 0.81%). With the hold that block reads 0.00%, so a lower threshold may now work. It was not re-tested, so 0.02 stays.

### Scope cases (final gate, stub page, Magnetic flagged, threshold 0.02)

- **CSS move:** source `app/globals.css -> page (OUTSIDE)`, warning true, 13 visual warnings. LineReveal#2, ClipReveal#1 and PinScrub#1 warned as moved in all four passes (352 px on desktop, 1055 to 1057 px on the phone). LineReveal#1 warned on pixels in desktop-reduce (3.55%). The review page showed 17 pairs: 16 `moved`, 1 `pixels`. Every warned block had a pair.
- **Inside the flagged block:** source `app/page.tsx:39 -> Magnetic (in scope)`, warning false, 0 visual warnings. Magnetic changed 43.58% (desktop) and 54.87% / 54.25% (phone). Every other block 0.00%.
- **After the closing tag:** source `app/page.tsx:35 -> page (OUTSIDE)`, warning true, 0 visual warnings.

Rollback and QA passed after each case.

### Task 3

`scope.animatedBlocks` went from six entries to one. Demo pages, 3 runs each: shader-hero, blob-hero, shard-scene, video-hero, video-scrub and shader-fill were 0.00% in all passes. GlassScene stays on the list: 0.68% in desktop-motion, 2.05% in desktop-reduce, 0.00% on the phone passes. 2.05% is above the threshold. The cause was not isolated.

### Task 4

- **Prune:** with one job running and one queued, the dry run said "Would remove 17 jobs. 8 kept, 2 of them queued or running." The button on the home page took the queue from 25 jobs to 8 and kept both active jobs.
- **Real stop test:** a real build was stopped with `npm run build:stop` after 50 seconds, at 10 turns. Result: state `stopped`, 10 turns, 56 seconds. The stub job queued behind it then ran.
- **Real turn-limit test:** `maxTurns` was set to 8 for the test and restored to 90. The real build ended `failed-budget` ("It used more than 8 turns."), 8 turns, 44 seconds. Overshoot: 0 tool results after the limit. One more model answer had started when the run was killed; the log shows 8,328 cache-write and 63,523 cache-read input tokens for it.
- **Cost of the overshoot:** not available. A killed run never sends its final result event, so its cost is recorded as 0. This applies to both killed runs.
- **Lockfile:** after approval the publish dry run passed. With the `gsap` entry of `package-lock.json` changed, it refused: "package-lock.json changed after the QA report. Run: npm run qa -- phase4-check" (exit 1). With the file restored it passed again. A whitespace-only change to the lockfile does not cause a refusal; the check compares entries, not bytes.

### Task 5

`npm run migrate -- trial-autobuild --sync-blocks`: nothing to migrate, sync-blocks changed 21 files in `motion/` (7 added, 14 replaced). Snapshots 3a229e3 (before) and 6c4c1e2 (after). The site's diff outside `motion/` is empty. QA passes on the final gate (86.6 s, 8.5 s, 27.5 s, 8.7 s) and the report lists 19 blocks per pass, which is what the review page uses for block targeting. The script noted six packages the template lists that the site's `package.json` does not.

Dry run on afterframe (exit 0, git status clean):

```
Dry run. Migration of sites/afterframe:
  would add site.config.json with indexable: false
  would add app/robots.ts (copied from template/)
  would change app/layout.tsx: import the config and replace the fixed line `robots: { index: false, follow: false },` with one that reads it
  would add placeholders.json (0 from brief.md, 0 from the source)
  would add review.json with status "draft"
  sync-blocks would change 20 files in motion/:
    would add motion/slots.json
    would replace motion/BlobHero.tsx, CharReveal.tsx, ClipReveal.tsx, DrawPath.tsx, GlassScene.tsx,
      HorizontalTrack.tsx, LineReveal.tsx, Magnetic.tsx, MorphShape.tsx, Parallax.tsx, PinScrub.tsx,
      ScrambleText.tsx, ShaderFill.tsx, ShaderHero.tsx, ShardScene.tsx, Tilt.tsx, VideoHero.tsx,
      VideoScrub.tsx, core.ts
  note: This site has a .vercel folder, so it has been deployed. After the migration it is noindex until it goes through `npm run publish`. A deploy made any other way would ship it hidden from search engines.
Nothing was changed.
```

Dry run on sample (exit 0, git status clean):

```
Dry run. Migration of sites/sample:
  would add site.config.json with indexable: false
  would add app/robots.ts (copied from template/)
  would change app/layout.tsx: import the config and add a robots line that reads it
  would add placeholders.json (0 from brief.md, 0 from the source)
  would add review.json with status "draft"
  sync-blocks would change 21 files in motion/:
    would add motion/BlobHero.tsx, CharReveal.tsx, GlassScene.tsx, MorphShape.tsx, ScrambleText.tsx,
      ShaderFill.tsx, VideoHero.tsx, VideoScrub.tsx, slots.json
    would replace motion/ClipReveal.tsx, DrawPath.tsx, HorizontalTrack.tsx, LineReveal.tsx, Magnetic.tsx,
      Parallax.tsx, PinScrub.tsx, ShaderHero.tsx, ShardScene.tsx, Tilt.tsx, core.ts, index.ts
  note: The site's package.json does not list @paper-design/shaders-react, @react-three/drei, @react-three/postprocessing, maath, postprocessing, three-custom-shader-material, which the template lists for the blocks. Nothing is installed by this script.
Nothing was changed.
```

(The file lists are joined onto fewer lines here; the script prints one file per line.)

### Verify loop on phase4-check (real agent)

1. `new-site`: created.
2. Auto-build: done, QA passed, 38 turns, 796 seconds, 0.7095732 US dollars. Two `[CLIENT: ...]` placeholders left open, as the brief had them.
3. Content request: 2 placeholders, 4 screenshots.
4. Import of a hand-written test answers file: both imported as notes.
5. Request fixes, real fix pass: done, 8 turns, 0.2642182 US dollars. Changed `app/page.tsx` (6 lines) and `placeholders.json` (4 lines). Both placeholders resolved.
6. Scope report: both changes in scope (`Magnetic`, `LineReveal`). It also showed 2 visual warnings (PinScrub 2.42%, ScrambleText 12.61%). These were the screenshot problem described under Task 2, found here and fixed afterwards.
7. Notes resolved, QA passed, approved.
8. Publish dry run: "Dry run: phase4-check passes every check. Nothing was changed or deployed."

No real deploy was run. The queue test with phase4-queue: the stop test, the turn-limit test, the prune test and the three scope-case fix jobs all ran through the queue on that fixture.

Both fixtures are deleted, the queue is pruned (0 jobs), studio tsc and eslint exit 0, scope-check prints PASS.

## Total agent cost

0.9737914 US dollars reported (build 0.7095732 + fix 0.2642182). Two more real runs were killed on purpose (10 turns and 8 turns) and reported no cost, so the true total is higher by an unknown amount.

## Manual steps for you

- Before running `--sync-blocks` for real on afterframe or sample, decide whether to add the six listed packages to that site's `package.json`. The script does not install anything.
- afterframe has been deployed. After a real migration it is noindex until it goes through `npm run publish`.
- Nothing was pushed or deployed.

## Known gaps

- **QA run time.** The new gate is slower than the Phase 3 one (whole run 32 seconds then). A typical page now takes about 130 seconds. The real-built fixture page took 310 to 425 seconds for desktop-motion and 159 to 219 seconds for iphone13-motion. That is the page being slow to draw in the headless browser, not the hold: the same page took 414.6 s without the hold and 424.3 s with it.
- Phone passes run at pixel ratio 1 and are scaled to 3 in the capture, so a block sees `devicePixelRatio` 1 there.
- GlassScene noise (up to 2.05%) is not explained, so it stays on `animatedBlocks`.
- The real-page screenshot problem appeared in 1 of 3 runs before the fix. After the fix, 3 noise runs and the later QA runs were clean. That is a small sample for an intermittent fault.
- A killed run (stop, turn limit, time limit) reports no cost.
- "Turns" counts tool results, so one model answer with several tool calls counts as several turns.
- Rollback restores the site's tracked files only. It does not restore `.studio-build`.
- The lockfile check ignores other sites' entries and whitespace. It compares the entries this site can see.
- A lower `visualThreshold` than 0.02 was not re-tested after the hold.
