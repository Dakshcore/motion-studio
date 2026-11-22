# Phase 1 report

Written 2026-11-22. All numbers below come from runs made on this computer during this work.

## Real build under the locks

After you reviewed `studio/build-locks.json`, one real `claude` build of the fixture ran from the form.

- Started from the form with "Build the site straight away" ticked.
- The studio was stopped at turn 17. The build carried on (turn 19 forty seconds later) and finished.
- Result: state `done`, 26 turns, 0.53 US dollars (0.5304606), 249 seconds including the QA gate, QA pass on all four passes.
- Blocks used: ClipReveal, LineReveal, Magnetic, Parallax, PinScrub, ShaderFill, SmoothScroll.
- Placeholders: 12 open (5 from the brief, 7 entries from `[CLIENT: ...]` markers in the site's source, 6 of them in `app/page.tsx`). No client facts were invented.
- Snapshots: `81dae65 pre-build` and `0de3dd5 post-build`. No file outside `sites/phase1-check` changed.

Still not seen: the QA screenshots rendered in the form. I stopped the studio mid-build for the detach test, and the form only shows that view in the page that started the build.

## Changes

1. Safety baseline
   - `motion-studio/` is its own git repository. Baseline commit `340ba44`.
   - `scripts/build-runner.mjs` runs the build as a detached process, commits "pre-build" and "post-build" snapshots, and writes `sites/<name>/.studio-build/status.json`. The unattended agent has no git access.
   - `npm run build:stop` kills the runner and the build.
   - The launcher passes `--settings` with the absolute path of `studio/build-locks.json`, runs from the site folder, with `--permission-mode acceptEdits`. It refuses to start if the locks file is missing.
   - `studio/hooks/deny-outside-scope.mjs` denies Edit, Write, MultiEdit and NotebookEdit outside the site folder.
2. noindex and publish gate
   - The template ships `site.config.json` (`"indexable": false`), a robots meta tag and a disallow-all `robots.txt`.
   - `npm run publish -- <name> --confirm` refuses unless every check passes. `--dry-run` checks without deploying.
3. Brief schema and placeholders
   - zod schema in `studio/app/new/brief-schema.ts`. Strict folder names, the same rule in `scripts/lib.mjs`.
   - Empty client facts become `[CLIENT: ...]` in the brief and entries in `placeholders.json`.
   - `studio/motion/slots.json` lists the content each of the 19 blocks needs.
4. QA gate
   - `scripts/qa-check.mjs`, four passes, run after every auto-build. The form shows pass or fail and the screenshots.
5. Budget and result
   - Limits in `studio/build-config.json`: 90 turns, 4 US dollars, 15 minutes. `result.json` is written on every run.

## Files touched

New: `scripts/lib.mjs`, `scripts/build-runner.mjs`, `scripts/build-stop.mjs`, `scripts/qa-check.mjs`, `scripts/placeholders.mjs`, `scripts/publish.mjs`, `scripts/fixtures/overflow.html`, `scripts/fixtures/fake-claude.mjs`, `studio/build-locks.json`, `studio/build-config.json`, `studio/hooks/deny-outside-scope.mjs`, `studio/hooks/deny-other-commands.mjs`, `studio/motion/slots.json`, `studio/app/new/brief-schema.ts`, `studio/app/new/shot/route.ts`, `template/site.config.json`, `template/app/robots.ts`, `PHASE1-REPORT.md`.

Changed: `.gitignore`, `package.json`, `package-lock.json`, `AGENTS.md`, `scripts/new-site.mjs`, `studio/package.json`, `studio/app/new/actions.ts`, `studio/app/new/build.ts`, `studio/app/new/IntakeForm.tsx`, `studio/app/new/status/route.ts`, `template/app/layout.tsx`.

Outside motion-studio: `New folder/.claude/launch.json` gained and then lost a `site-phase1-check` entry (9 entries, back to 8).

`sites/trial-autobuild`: no tracked file changed. The QA run wrote build output and `.studio-build/qa/` there, both ignored by git.

## Installs

- `zod` 4.6.7 (studio)
- `playwright` 1.65.1 (root, dev dependency)
- `npx playwright install chromium` (Chrome Headless Shell 159.0.8154.6)

Not installed, not needed: `@axe-core/playwright`, `pixelmatch`, `pngjs`.

## Acceptance tests

| Task | Test | Result |
| --- | --- | --- |
| 1 | Build continues after its parent is killed | Pass. Real build: studio stopped at turn 17, build finished at 26 turns. Stand-in: parent tree killed with `taskkill /T /F`, turns went from 7 to 13. |
| 1 | `build:stop` kills it | Pass. "Stopped the build of phase1-check.", runner and child dead, status `stopped`. |
| 1 | git log shows snapshots | Pass. For example `69ec2d3 pre-build phase1-check ...` and `957502e post-build phase1-check ...`. |
| 1 | Hook denies an outside write | Pass. `../sample/app/page.tsx` exit 2, absolute path with `../` exit 2, junction escape exit 2, inside write exit 0. |
| 1 | Missing locks file stops the build | Pass. Exit 1, "studio/build-locks.json is missing." |
| 2 | Publish without `--confirm` exits non-zero | Pass. Exit 1. |
| 2 | Publish with a failing QA report exits non-zero | Pass. Exit 1, "The latest QA report failed." `site.config.json` stayed `false`. |
| 2 | A fresh site is noindex | Pass. Production build has `<meta name="robots" content="noindex, nofollow"/>` and `robots.txt` is `Disallow: /`. |
| 2 | Extra: no QA report, or open placeholders | Pass. Exit 1 each. With all checks passing, `--dry-run` exits 0 and changes nothing. |
| 3 | Invalid folder names rejected | Pass. `Bad Name`, `a--b`, `-lead`, `../x`, `con`, `studio` and a 41-character name all exit 1 in `new-site`. The form rejected `a--b` and made no folder. |
| 3 | Content-free brief gives placeholders, no invented facts | Pass. Five `[CLIENT: ...]` lines in the brief and five open entries in `placeholders.json`. |
| 4 | trial-autobuild gets a report | Pass. Four passes, overflow 0px, 0 console errors, 0 failed requests. |
| 4 | A 2000px-wide div fails the gate | Pass. HTML fixture: overflow 568px desktop, 1618px iPhone. Same div in a real site page: 560px and 1610px. Exit 1. |
| 4 | Gate runs after a build, form can read it | Partly. Stand-in build ran the gate; `/new/status` returned the report and `/new/shot` returned a PNG (bad file name: 404). I did not see the screenshots rendered in the form, because that view only appears after a form-started build. |
| 5 | Budgets in one place | Pass. `studio/build-config.json`. Turn, cost and time limits each ended a stand-in build as `failed-budget`. |
| 5 | `result.json` on every run | Pass on every stand-in run (done, failed-budget, stopped). |

Checks run on the studio code: `npx tsc --noEmit` exit 0, `npx eslint app` exit 0. I did not run `next build` on the studio while its dev server was using the same folder.

## Manual steps for you

1. Set `permissions.denyInsteadOfPrompting` to true in your user settings (`C:\Users\daksh\.claude\settings.json`). I do not change security settings. I also could not confirm this key exists in Claude Code 2.1.283, so check the docs first.
2. Turn on Vercel Authentication for each existing Vercel project (project Settings, Deployment Protection). afterframe is live and public today.
3. `afterframe`, `sample` and `trial-autobuild` were made before the publish gate. Publish refuses them until they get `site.config.json`, `app/robots.ts` and the robots line from `template/`.

## Conflicts and decisions

- `claude` has no `--max-turns` flag. The runner counts turns from the log and kills the build, so it can overshoot (one test ended at 104 against a limit of 90). Cost is also passed as `--max-budget-usd`.
- The earlier trial showed the allowed-tools list did not stop `cd`, `rm -rf` and builds of other sites. I added a second hook, `deny-other-commands.mjs`, that allows only `npm run build` and `npm run lint`. This is beyond the spec.
- The scope hook also blocks `.studio-build` and `site.config.json` inside the site. Also beyond the spec.
- The studio dev server now binds to 127.0.0.1.

## Known gaps

- Commits are not one per task. The pre-build snapshots commit everything in the repository, so test runs swept in work in progress. History is the baseline, the snapshot pairs, and one final commit.
- The locks file holds absolute paths for this computer.
- A marker's block in `placeholders.json` is a best guess from the file it sits in.
- The publish path that really deploys was never run.
- `sites/phase1-check` is deleted. `scripts/fixtures/` stays for future tests.
