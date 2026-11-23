# Phase 5 report

Date: 2026-11-23. Every number below comes from a run made in this phase, except the Phase 4 figures, which are quoted from PHASE4-REPORT.md and marked.

## Preconditions

All eight passed before work began: review state of trial-autobuild (readOnly false), migrate dry run on sample (exit 0, nothing changed), queue list (worker null), queue prune dry run (exit 0), scope-check (PASS), `scope.visualThreshold` and `queue.pruneDays` in `studio/build-config.json`, `scripts/rollback.mjs` and `scripts/fixtures/noise.mjs` present, studio tsc and eslint (both exit 0).

## Changes

1. **QA timing and speed.** The QA report holds the whole-run time and, per pass, the seconds spent in load, scroll, settle, freeze and capture. The four passes run side by side (`qa.parallel`, 4). The freeze now comes before the settle, and the settle ends once the DOM has been quiet for two steps of 500 ms. `qa.maxPassSeconds` (300) cuts off a slow pass and fails it with a message naming the pass and its slowest stage. `QA_LEGACY=1` runs the Phase 4 gate, for measuring only.
2. **ShaderFill stops in the still frame.** It kept drawing under the freeze, which made every QA run on a page that uses it slow. It now reads `useStill()`.
3. **GlassScene grain pinned.** The film-grain pass kept its own clock, so the picture depended on when the first frame was drawn. In the still frame its time is held at 0. GlassScene is off `scope.animatedBlocks`; the list is empty.
4. **Exact block boxes.** Each block box in the QA report now also has `px` (CSS pixels and page width), and the visual check cuts by it. Found during the verify loop: boxes stored as percentages with two decimals are a step of 1.85 px on an 18534 px tall phone picture, so unchanged blocks were cut 1 to 2 px apart after a fix that changed the page height, and warned.
5. **Cost and counts.** Every run records `answers` (model answers), `toolResults`, token counts, and `costEstimated` from the stream log at the prices in the new `prices` key of `build-config.json`. `costReported` is false for a run that was cut off. A run stopped with `build:stop` is now in the run history. The review page and the build form show both counts and both costs; the total keeps reported and estimated apart. `scripts/fixtures/cost-from-log.mjs` replays a log.
6. **Rollback leaves a true state.** It marks the QA report stale, removes the scope report and its pictures, keeps `review.json` instead of restoring an old one, and sets an approved or published site back to in-review with a history entry. Approve and publish refuse a stale QA report. The review page says "QA is out of date".
7. **Missing packages.** `migrate --sync-blocks --add-packages` adds the template's missing package entries at the template's versions, inside the pre-sync and post-sync snapshots, and prints `npm install` for me to run. Without the flag it only lists them.
8. `scope.visualThreshold` is 0.005 (was 0.02).

## Files touched

Outside `sites/`, compared with the end of Phase 4 (20 files, 432 insertions, 70 deletions, not counting this report):

AGENTS.md, scripts/build-runner.mjs, scripts/build-stop.mjs, scripts/fixtures/cost-from-log.mjs (new), scripts/fixtures/fake-claude.mjs, scripts/lib.mjs, scripts/migrate-site.mjs, scripts/publish.mjs, scripts/qa-check.mjs, scripts/review-lib.mjs, scripts/review.mjs, scripts/rollback.mjs, scripts/visual-diff.mjs, studio/app/new/IntakeForm.tsx, studio/app/new/build.ts, studio/app/review/[name]/ReviewBoard.tsx, studio/app/review/review.ts, studio/build-config.json, studio/motion/GlassScene.tsx, studio/motion/ShaderFill.tsx.

In `sites/`: nothing. `sites/afterframe`, `sites/sample` and `sites/trial-autobuild` were not changed. The two fixtures were created and deleted; the runner's 60 snapshot commits for them stay in the local history. Outside the repo: the two fixture entries were added to and removed from `.claude/launch.json` in the parent folder.

## Installs

None. `package-lock.json` is identical to the committed one after the fixtures were removed (`npm install` was run only to drop the fixture workspaces; the diff is 0 lines).

## Acceptance tests

| Task | Test | Result |
| --- | --- | --- |
| 1 | Before and after timing tables, stub page and real-built page | PASS |
| 1 | Stub page whole run at most half the Phase 4 figure | PASS (18.7 s against 129.5 s) |
| 1 | Noise over 3 runs still 0.00% on both pages | PASS (real page: 10 runs) |
| 1 | A pass forced over the limit fails with the message | PASS |
| 2 | 10 clean runs in a row on a real-built page with a pinned section | PASS |
| 2 | Threshold tested at 0.01 and 0.005 with the three scope cases | PASS, set to 0.005 (see note on the margin) |
| 3 | GlassScene 0.00% over 3 runs and off `animatedBlocks` | PASS |
| 4 | Real run killed by a low turn limit shows a non-zero estimate and both counts | PASS |
| 4 | Estimate within 15% of the reported cost for a real finished run | PASS (0% apart) |
| 5 | Build, QA, approve, roll back to pre-build: in-review, "QA is out of date", dry run refuses | PASS |
| 5 | After new QA and approval the dry run passes | PASS (needs a rebuild first, see Task 5) |
| 6 | Dry run lists both packages, real run adds both at template versions, no install ran | PASS |
| 6 | Dry runs on afterframe and sample change nothing | PASS |
| Verify | Full loop on phase5-check with the real agent | PASS |
| Verify | Three scope cases with the stub | PASS |
| Verify | Queue: stop and turn limit with the stub, one real turn-limit run | PASS |

### Task 1: timings

Whole run, seconds.

| Page | Phase 4 gate | Phase 5 gate |
| --- | --- | --- |
| Stub page (phase5-queue) | 129.5 (Phase 4 report, sum of its four passes: 87.8, 7.4, 27.4, 6.9); 50.8 measured this phase with `QA_LEGACY=1` | 18.7 |
| Real-built page (phase5-check) | 245.7 with `QA_LEGACY=1` | 72.8 |

The stub page was faster under the legacy toggle than in Phase 4 because the toggle keeps this phase's other changes. Against either figure the new run is under half.

Real-built page, per pass, seconds (load / scroll / settle / freeze / capture):

| Pass | Phase 4 gate (total) | Phase 5 gate (total) |
| --- | --- | --- |
| desktop-motion | 12.9 / 23.2 / 41.1 / 74.9 / 6.7 (159) | 33.8 / 31.1 / 1.5 / 2.2 / 0.9 (69.6) |
| desktop-reduce | 1.5 / 1 / 0.5 / 1.2 / 0.4 (4.7) | 14 / 28 / 1.6 / 3.2 / 9.9 (56.6) |
| iphone13-motion | 6.5 / 11.4 / 3.8 / 50.1 / 4.7 (76.6) | 19.8 / 49.1 / 1.7 / 0.5 / 1.3 (72.4) |
| iphone13-reduce | 1.5 / 0.7 / 0.5 / 1.2 / 0.9 (4.8) | 19.8 / 25.8 / 2.1 / 10 / 9.6 (67.3) |

Each pass is slower on its own because four browsers share the machine; the whole run is the longest pass, not the sum. Load and scroll are now where the time goes. Before the ShaderFill change the new gate took 168.1 s on this page (settle 100.1 s and 90.3 s in the two motion passes). Later runs of the same page in the verify loop took 68.3 s and 69.5 s.

Stub page, per pass totals: legacy 30.6, 4.8, 10.1, 4.8; new 17.3, 15.1, 18.3, 15.1.

Noise: stub page 3 runs, every block 0.00%. Real page 10 runs, every block 0.00% (Task 2).

Over the limit: with `qa.maxPassSeconds` set to 5 on the stub page all four passes failed, for example "desktop-reduce ran past the limit of 5 seconds (qa.maxPassSeconds). Slowest stage: load, 5 seconds." Whole run 5.4 s, exit 1. Back at 300 the same page passed in 19.6 s.

### Task 2: soak and threshold

10 noise runs on phase5-check (real-built, has PinScrub): every block in every pass 0.00%, moved 0 px. Largest share over the 10 runs: 0.00%. No fix was needed for this.

The three scope cases on phase5-queue (flagged block Magnetic), run at 0.005 and at 0.01 with the same results:

| Case | Expected | Result |
| --- | --- | --- |
| css-move | warns | warning true, every unflagged block below the move warned as moved (dy 352 desktop, 1056 phone) |
| inside | no warning | warning false, 0 visual warnings, Magnetic 43.58% / 43.58% / 54.87% / 54.25%, other blocks 0.00% |
| after-tag | source warning only | warning true from source (app/page.tsx:35 -> page, OUTSIDE), 0 visual warnings |

Set to 0.005. After the exact-box change (Change 4) the cases were run again at 0.005: css-move 12 moved warnings and no pixel warnings, inside Magnetic 43.58% / 43.58% / 54.25% / 54.25%, after-tag unchanged. In those three reports every share is exactly 0 or at least 43.58%.

Margin, stated plainly: the noise floor is 0 and the smallest real change in the cases is 43.58%, so these cases cannot separate 0.005 from 0.01. With the old percentage boxes the css-move case also showed pixel changes of 3.55%, 1.52% and 1.51% on LineReveal; with exact boxes they are gone, so they were cutting error, not real change. 0.005 is the lowest value tested, not a value the cases prove is needed.

### Task 3: GlassScene

Reproduced on the old code: 0.68% (desktop-motion) and 2.05% (desktop-reduce) between runs, phone passes 0.00%. Cause: the postprocessing Noise pass advances its own clock every frame, so the grain depends on when the first frame was drawn. Fix: in the still frame each pass's time scale is 0 and its time is 0. After: 0.00% in all four passes over 3 runs. The block's invariants are unchanged.

### Task 4: cost and counts

`maxTurns` limits tool results. Stated in AGENTS.md. The agent's own `num_turns` is tool results plus one.

| Run | State | Answers | Tool results | Reported | Estimated |
| --- | --- | --- | --- | --- | --- |
| Stub, finishes | done | 3 | 3 | 0.01 (stub's fixed figure) | 0.00216 |
| Stub, turn limit 90 | failed-budget | 90 | 90 | none | 0.0648 |
| Stub, stopped | stopped | 14 | 13 | none | 0.01008 |
| Real, turn limit 6 | failed-budget | 4 | 6 | none | 0.211598 (see below) |
| Real, finishes | done | 2 | 2 | 0.20284400000000002 | 0.202844 |
| Real, turn limit 2 | failed-budget | 1 | 2 | none | 0.155807 |
| Real fix pass (verify loop) | done | 9 | 12 | 0.34647839999999996 | 0.346478 |
| Real build (verify loop) | done | not recorded, run before the counter | | 0.5746194 | |

The finished real run's estimate is 0% from its reported cost; the fix pass matches too. The review page showed `data-answers` 1, `data-tool-results` 2, `data-cost-estimated` 0.155807 for the turn-limit run, with the message "It reached the limit of 2 tool results (maxTurns)."

A bug found on the way: the first real turn-limit run recorded 0.309816 because cache writes were counted twice (the end of an answer gives them as one number with no split). After the fix a replay of the same log gives 0.211598. The wrong figure existed only in the deleted fixture's history.

Prices used for `sonnet` (US dollars per million tokens): input 2, output 10, cache read 0.2, cache write 1 hour 4. These reproduce the reported cost of every real finished run this phase. Cache write 5 minutes is set to 2.5 and is not verified: no run used any.

### Task 5: rollback

On phase5-queue: approved, then `rollback --to pre-build`. Status became in-review with the history entry "rollback to pre-build (was approved)". The QA report was marked stale, the review page showed "QA is out of date", approve was refused, and the publish dry run refused (exit 1). After a new stub build (which runs QA) and approval the dry run printed "passes every check".

One thing to know: after a rollback to pre-build the site is the bare template again, with no `placeholders.json`. A new QA alone is not enough there; it needs a new build. After a rollback to pre-fix a new QA is enough.

### Task 6: packages

On phase5-check with `maath` and `three-custom-shader-material` removed from its package.json: the dry run listed both and changed nothing; without the flag the real run only noted them; with `--add-packages` it added `"maath": "^0.10.8"` and `"three-custom-shader-material": "^6.4.0"`, the template's versions, between snapshots 2ddc1e6 and 97b3ad7. The time stamps of `node_modules` and the lockfile did not change. It printed "Now run: npm install". Dry runs with the flag on afterframe and sample exit 0 and leave `git status` clean for both.

### Verify

Full loop on phase5-check with the real agent: new-site, auto-build (done, 0.5746194), content-request (3 placeholders), import of a test answers file (3 notes; test answers written for the fixture only), request fixes, real fix pass (done, QA pass, 172 s, 0.3464784), scope report, notes resolved, approved, publish dry run passed, rollback to pre-fix (in-review, QA stale, scope report removed), publish dry run refused (exit 1).

The fix pass's scope report first warned on three unflagged blocks in the phone motion pass (CharReveal 9.17%, ClipReveal 0.63%, PinScrub 2.86%). That was the cutting error of Change 4. Checked again with exact boxes, comparing the page before and after the fix: every unflagged block 0.00% in all four passes; only the block the fix changed differs (LineReveal#4, 18.61% / 7.53% / 36.02% / 39.06%), and Magnetic moved 81 px on the phone because the text above it grew.

Scope cases and queue tests: as in Tasks 2 and 4. No real deploy was run. Both fixtures are deleted and the queue is pruned (19 jobs removed, 0 left, worker null). Studio tsc and eslint exit 0; scope-check prints PASS.

## Total agent cost

- Reported by the agent (three finished real runs): 1.1239418 US dollars.
- Estimated for the two real runs that were cut off: 0.367405 US dollars.
- Together: 1.4913468 US dollars. The limit for the phase was 3.

## Manual steps for you

1. Nothing has to be done for the system to work.
2. When the model or its prices change, update `prices` in `studio/build-config.json`, then check it with `node scripts/fixtures/cost-from-log.mjs <a finished run's log.jsonl>`.
3. If you run `migrate --sync-blocks --add-packages` on an older site, run `npm install` afterwards. The tool will not.
4. The QA reports of afterframe, sample and trial-autobuild were made before Phase 5 and have no `px` boxes. Their next QA run adds them. Until then a fix pass on them is cut by percentage, as before.

## Known gaps

- The 5 minute cache-write price is not verified.
- A run killed in the middle of an answer loses that answer's output tokens from the estimate. The estimate is a floor.
- The token counter assumes one stream. A run that starts sub-agents with their own interleaved messages is not tested.
- The threshold margin is not measured: no test case has a small real change (see Task 2).
- A build or fix that fails or is stopped on an approved site does not change its review status. Only rollback does.
- The real build in the verify loop ran before the counter existed, so it has a reported cost but no answer and tool-result counts.
- The real fix pass's stored scope report was made with the old boxes. The exact-box result comes from running the visual check again on the same two pages, not from a second paid fix pass.
- Per-pass time went up for the reduced-motion passes because the passes share the machine. On a machine with fewer cores, set `qa.parallel` lower.
