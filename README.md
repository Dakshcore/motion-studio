# Motion studio

A private workspace that turns a client's details into a motion-heavy website. A form takes the brief, Claude Code builds the site from reusable animation blocks under a sandbox, a QA gate checks it in a real browser, a review desk gates approval, and Vercel publishes it only when you say so.

Nothing here is public until a site is deployed.

## How it fits together

```mermaid
flowchart LR
  brief[New client form<br/>brief.md] --> queue[Queue<br/>one agent job at a time]
  queue --> runner[build-runner.mjs<br/>claude -p in sites/NAME<br/>locks + hooks, limits]
  blocks[studio/motion<br/>blocks] --> site[(sites/NAME<br/>Next.js app)]
  runner --> site
  site --> qa[QA gate<br/>4 browser passes, JS budget,<br/>axe, links and SEO, clips]
  qa --> review[Review desk<br/>notes, fix passes, scope report]
  review -->|fix pass| queue
  review --> gates{publish gates}
  sec[Security check] --> gates
  gates -->|approved + QA + security + placeholders| deploy[npm run publish --confirm]
  gates --> handover[handover zip]
```

- **`studio/`** the private gallery on port 3300, the block source (`studio/motion/`) and the review pages.
- **`template/`** the starter copied into every new site. **`sites/<client>/`** one self-contained Next.js app per client.
- **`scripts/`** every command: build runner, queue, QA, security check, review, publish, handover, costs, status.
- **`studio/hooks/`** the PreToolUse hooks that confine the unattended agent to its site folder.

`AGENTS.md` is the full reference: commands, safety rules, block rules and each phase's behaviour. `STATUS.md` is generated from the records by `npm run status`.

## Quick start

```
npm install
npm run studio                 # gallery on http://localhost:3300
npm run new-site -- my-client  # or use the New client form
npm run qa -- my-client
```

## Checks that protect the studio

`.github/workflows/ci.yml` runs types, lint, the fixture checks and the whole build pipeline against a stub (`scripts/fixtures/fake-claude.mjs`), so it costs nothing in API use.

## Licence

MIT, see `LICENSE`. Third-party material is listed in `NOTICE`.
