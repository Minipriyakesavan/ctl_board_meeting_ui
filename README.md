# CTL Board Meeting — frontend (ctl-board-ui)

Other half: ctl-board-api. See docs/decisions/0006-separate-repos.md.

## Origin: starter kit

Drop these files into the root of your empty repository, commit, then start Claude Code there.

## First session with Claude Code
1. `git add . && git commit -m "Starter kit: rules, specs, tickets"`
2. Open the repository in Claude Code.
3. Paste: *"Read CLAUDE.md, docs/spec/00-overview.md and tickets/week-0.md. Plan ticket W0-01 only. Don't write code until I approve the plan."*
4. Approve the plan → Claude Code writes tests, then code, then opens a PR.
5. Ask Codex to review the PR: *"Review this PR using AGENTS.md and docs/review-checklist.md."*
6. Read the review, check the preview, merge. Next ticket.

## Rules of thumb
- One ticket per session. Start a fresh session for each ticket.
- Always ask for a plan first on anything touching permissions, votes, minutes or the database.
- If Claude Code changes a spec, that's a separate PR you review on its own.
- When a decision gets settled, add a file to docs/decisions/ so neither agent re-argues it.

## Run locally

> The backend (`ctl-board-api`) must be running on `http://localhost:8000` first.

```bash
npm install        # first time only
npm run dev        # Vite dev server → http://localhost:5173
```

Other commands:

```bash
npm run build      # production build → dist/
npm run preview    # serve the production build locally
npm run lint       # ESLint
npm run typecheck  # tsc (no emit)
npm test           # Vitest unit tests
```

E2E (Playwright):

```bash
npx playwright install  # first time only
npm run e2e             # or: make e2e
```

## Layout
- CLAUDE.md — rules for Claude Code (builder)
- AGENTS.md — rules for Codex (reviewer)
- docs/spec/ — what to build, with acceptance criteria
- docs/design/ — the approved mockup (open the .dc.html file in a browser)
- docs/decisions/ — settled architecture choices
- docs/review-checklist.md — used on every PR
- tickets/00-schedule.md — the 12-week schedule, daily rhythm, milestones
- tickets/week-*.md — every ticket for every week, in order
