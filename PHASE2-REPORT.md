# Phase 2 report

Date: 2026-11-22. All four tasks are done. Every acceptance test passed. Nothing was deployed or pushed.

Preconditions were checked first and all held, so there is no `PHASE2-BLOCKED.md`.

## Changes

**Task 1. Targeting and review state**
- All 18 blocks that render an element carry `data-block="<Name>"` on the root. `data-final` is on the key content element of CharReveal, LineReveal, ScrambleText, ClipReveal, Magnetic, Tilt, PinScrub and the inner track of HorizontalTrack. No behaviour change.
- `sites/<name>/review.json`: `status`, `notes`, `approvals`, `fixJobs`.
- Publish has a fourth gate: status `approved`, with a timestamped `approved` entry in `approvals`.
- The unattended agent cannot write `review.json` or `placeholders.json` (added to the hook's protected list).

**Task 2. Review dashboard** at `http://localhost:3300/review/<name>`
- Four QA screenshots with pass or fail labels, QA problems tagged with the nearest block, placeholders checklist with "Mark resolved" (records user name and time), run history with total cost, git diff since the pre-build snapshot, status badge, Approve and Request fixes.
- Approve is disabled, with the reasons shown, until QA passes and no placeholder or note is open.
- The page returns 404 in production or on Vercel. All logic is in `scripts/review.mjs`, which the page calls, so the page and the command line cannot disagree.

**Task 3. Notes and fix request**
- Click a screenshot to pin a note at (x%, y%). The block dropdown lists the blocks used on the site and is prefilled from the block under the click.
- Request fixes writes `.studio-build/fix-brief.md` from three sources (failing QA items, open placeholders, open notes), adds a fix job and sets `fixes-requested`.

**Task 4. Fix pass runner**
- `build-runner.mjs <name> --fix <jobId>`. Same locks and hooks as a build. Limits from the `fix` key in `studio/build-config.json`: 40 turns, $2, 8 minutes.
- One job at a time across all sites (`studio/.worker-lock.json`). A second job waits.
- "pre-fix" and "post-fix" git snapshots. QA always re-runs. The result is appended to `.studio-build/history.json`. `scope-report.json` lists each changed hunk, the block it falls in, and whether that block was flagged. It is a warning on the dashboard, not a block.
- Status returns to `in-review`.

## Files touched

New:
- `scripts/review-lib.mjs`, `scripts/review.mjs`
- `studio/app/review/review.ts`
- `studio/app/review/[name]/page.tsx`, `actions.ts`, `ReviewBoard.tsx`
- `PHASE2-REPORT.md`

Changed:
- `studio/motion/*.tsx` (18 block files, attributes only)
- `scripts/lib.mjs`, `scripts/build-runner.mjs`, `scripts/qa-check.mjs`, `scripts/publish.mjs`
- `scripts/fixtures/fake-claude.mjs` (new `FAKE_MODE=outside` for the scope test)
- `studio/hooks/deny-outside-scope.mjs`, `studio/build-config.json`, `studio/app/page.tsx`
- `package.json` (script `review`), `.gitignore`, `AGENTS.md`

Outside this repo: `../.claude/launch.json` had a `site-phase2-check` entry added by the form during the test. It is removed again.

Not touched: `sites/afterframe`, `sites/sample`. `sites/trial-autobuild` was only read (`git status --short sites/trial-autobuild` was empty after the dashboard rendered).

## Installs

None.

## Acceptance tests

All on the fixture `sites/phase2-check`, made through the New client form with auto-build. Numbers are from the actual runs.

| # | Test | Result |
|---|------|--------|
| 1a | Fixture HTML carries `data-block` | Pass. Built `index.html`: ClipReveal 1, LineReveal 4, Magnetic 1, PinScrub 1, ShaderFill 1 |
| 1b | Publish refuses until approved | Pass. `--confirm --dry-run` before approval: exit 1, "The site is not approved (status: in-review)" |
| 1c | Approval is recorded | Pass. `approvals` ends with `{"ts":"2026-11-22T04:01:17.878Z","action":"approved"}` |
| 2a | Dashboard renders for trial-autobuild, read-only | Pass. Both buttons disabled, four passes labelled, nothing written |
| 2b | Dashboard renders for phase2-check | Pass |
| 2c | Approve stays disabled until all gates met | Pass. Reasons seen in turn: "2 placeholders are unresolved", plus "1 note is unresolved", then enabled only when both were zero |
| 2d | Cost sums match history | Pass. Four rows: 0.7692496000000001 + 0.23215580000000002 + 0.01 + 0.3324712. Sum 1.3438766000000002, dashboard `totalCost` 1.3438766000000002 |
| 3a | Notes persist across reload | Pass. Note at 73.83%, 22.99% on desktop-motion, pin still there after reload |
| 3b | `fix-brief.md` has all three sources | Pass. QA section ("None"), two placeholders, the note with pass, coordinates, block and text |
| 3c | Job is queued | Pass. With the worker lock held by a test process the dashboard showed `fixes-requested` and "A fix pass is running (queued) ... Waiting for its turn". It ran after release |
| 4a | Fix job with one seeded note changes only the targeted area | Pass. Real run: 8 turns, $0.23215580000000002, 140 s. `git diff c2642e8 4e435b8`: one file, `app/page.tsx`, 1 insertion, 1 deletion, inside ClipReveal. Scope report: in scope, no warning |
| 4b | QA re-runs after a fix | Pass. New report after each of the three fix runs, all passing |
| 4c | Forced out-of-scope edit gives a scope warning | Pass. Stub agent edited `app/globals.css`. Scope report: `outside` 1, `warning` true. Dashboard showed the warning |
| 4d | Placeholder not invented | Pass. First fix pass had no contact address, left both placeholders open and said so |

Second real fix pass (content supplied in a note): 12 turns, $0.3324712, 138 s. It changed only lines 87 to 94 of `app/page.tsx`, inside Magnetic. The `copy-` placeholder closed by itself because the marker left the source.

Publish gate tests (none of them deployed anything):

| Case | Exit | Message |
|------|------|---------|
| No `--confirm` | 1 | "--confirm is missing" |
| Approved, `--confirm --dry-run` | 0 | "passes every check. Nothing was changed or deployed." |
| QA report set to fail | 1 | "The latest QA report failed" |
| Note added after approval | 1 | status fell back to `in-review`, "The site is not approved" |

After all tests `site.config.json` still had `indexable: false` and no `.vercel` folder existed.

Final checks: `npx tsc --noEmit` exit 0 and `npx eslint app` exit 0 in `studio/`.

The fixture was deleted. Total spent on real agent runs in this phase: $1.3338766 (the $0.01 row is the stub and cost nothing).

## Notes on the test content

The client never exists for a fixture, so I supplied the contact address myself as the fixture owner, clearly as test data: `press@phase2-check.test`, given through a review note. The agent did not invent it.

## Manual steps for you

1. Open `http://localhost:3300`, pick a site, click "review".
2. To review an older site such as `trial-autobuild` properly, it needs `site.config.json` and `placeholders.json`. Until then its review page is read-only.
3. Still open from Phase 1: nothing sets `denyInsteadOfPrompting` for you. That is a security setting and stays yours.
4. A real publish is still yours to run: `npm run publish -- <name> --confirm`.

## Known gaps

**Limits of the scope check**
- It maps a changed line to a block by reading the JSX in the site's source: the nearest opening block tag above the line. Closing tags are not tracked, so a change just after `</Magnetic>` is still counted as Magnetic.
- Nested blocks are attributed to the innermost opening tag above the line, which may not be the one flagged.
- Changes in shared files (`globals.css`, `layout.tsx`) are counted as block "page". They always warn unless a note has no block tag.
- A `brief-` placeholder flags a pseudo-block "brief", which matches nothing in the source.
- It only sees tracked files in the git diff. Ignored or untracked files are invisible to it.
- It checks where the change is, not whether the change is right.
- It is advice only. It never stops an approval.

**Other**
- `SmoothScroll` renders no element, so it has no `data-block`. Notes cannot be tagged to it by position.
- GlassScene, ShardScene and VideoScrub have `data-block` but no `data-final` on inner parts.
- Notes stay open after a fix pass. A person has to look and mark them resolved. That is on purpose.
- "Who" on a resolved placeholder is the Windows user name. There are no accounts.
- The turn limit is counted from the stream, so a run can overshoot by a turn before it is stopped.
- The queue is a lock file with a one hour wait cap, not a real job queue. Jobs do not survive a reboot. A lost job is marked `stopped` the next time the state is read.
- The publish freshness check only looks at `app`, `motion`, `components` and `public`.
- Screenshots are still not shown in the New client form (Phase 1 gap).
- The failing-QA publish test was done by editing the fixture's report to `pass: false`, not by breaking the site.
