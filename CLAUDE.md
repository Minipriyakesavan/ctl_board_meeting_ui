# CTL Board Meeting — rules for Claude Code

You are building a board-meeting app for CTL Engineering. 10 users, many of them older. Clarity beats cleverness.

## Before writing code
- Read the ticket, the spec file it cites in docs/spec/, and docs/spec/00-overview.md.
- Propose a plan (files, migration, tests) and wait for approval.
- Never change a spec in the same PR as code.

## Repositories (see docs/decisions/0006-separate-repos.md)
This is **ctl-board-ui** (frontend). The other half is **ctl-board-api**, a sibling folder.
Specs and tickets say `api/` and `web/`: `api/` = ctl-board-api root, `web/` = ctl-board-ui root.
Tickets live in ctl-board-api/tickets/.

## Stack (settled — see docs/decisions/)
- Frontend: React 18 + TypeScript + Vite, TanStack Query, React Router, PDF.js. Repository: **ctl-board-ui**.
- Backend: Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2. Repository: **ctl-board-api**.
- Jobs: RQ + Redis (import, AI, email). Folder: `app/jobs/` in ctl-board-api.
- Database: PostgreSQL 16 (full-text search with tsvector). Files: MinIO (S3 API).
- AI: Gemma 4 on CTL's own servers, OpenAI-compatible endpoint. Only through `app/ai/llm_client.py` (ctl-board-api). Transcripts: faster-whisper.
- Sign-in: email + password (Argon2id) + mandatory TOTP 2-factor. httpOnly session cookie + CSRF token.
- Deploy: Docker Compose, on-premises. No cloud services.

## Backend layout
```
app/   (root of ctl-board-api)
  routers/      HTTP only: parse, call service, return
  services/     business rules (votes, minutes, agenda) — unit tested
  repositories/ all database access lives here
  models/       SQLAlchemy models
  schemas/      Pydantic request/response
  auth/         sessions, 2-factor, permission checks
  ai/           llm_client.py, prompts/, evaluators
  jobs/         RQ jobs
  audit.py      write_audit(actor, action, target, sentence)
```

## Commands
- `make dev` — Vite on :5173 (needs ctl-board-api running on :8000)
- `make check` — lint + type check + all tests. **Must pass before you open a PR.**
- `make test`, `make e2e`

## Never
- Never commit secrets. Config comes from environment variables (.env.example).
- Never write SQL outside repositories/. Never build SQL from strings.
- Never add an endpoint without a permission check and a test for each role that is denied.
- Never change data without calling write_audit with a plain sentence ("Priya Shah approved the Q3 2026 minutes").
- Never call the AI model except through llm_client. Never log document text or prompts.
- Never publish AI output without a human approval step.
- Never call external services (no cloud APIs, no CDNs at runtime). Self-host fonts.
- Never merge. Open a PR; the human merges.

## Design rules (match docs/design/CTL Board Meeting v2.dc.html)
- Fonts: Montserrat (interface), Source Serif 4 (document text). Body 16–18px, headings 20–22px, never below 14px. Sentence case.
- Colors: ink #222222, secondary #5F646B, CTL blue #1F55A5 (hover #18468A, tint #EAF0F9). CTL red #E31B23 for the logo only — never for buttons. Header #333333 with a 4px #1F55A5 bottom border. Borders #DDE1E7 / #C4CAD3, neutral #F0F2F5, page #F4F5F7, white cards.
- Status pills: green #2E6B3A on #E2F0E4, amber #8A5A12 on #F6EBD3, red #A23B2A on #F7E4DF, blue #2F5D8A on #E3ECF5.
- Buttons at least 50px tall, radius 10px. Cards radius 12–14px, 1px border. Checkboxes 26px.
- Important actions (publish agenda, approve minutes, cast/close vote) need a confirmation checkbox before the button is enabled. The API also requires `confirmed: true`.
- One main task per screen. Plain labels. Errors say what happened and what to do next.
- Say who did what and what happens next, in sentences.
- Contrast at least 4.5:1. Usable by keyboard. Works at 768px wide (tablet).

## Tests
- Write tests first. Backend: pytest (+ Testcontainers for integration). Frontend: Vitest + Testing Library. E2E: Playwright.
- Coverage: services/ ≥ 85%, web ≥ 75%.
- Every PR: include screenshots at 1280px and 768px for UI changes.

## Change request CR-01 (see docs/decisions/0007)
- Release 1 is live. Do not change release 1 behaviour.
- Everything new sits behind `FEATURE_BOARD_CYCLE`. With it off, new endpoints return 404 and new UI is hidden.
- Migrations are additive only: new tables or nullable columns. Never rename, drop or repurpose a column.
- Add new endpoints next to existing ones rather than widening an existing endpoint's permissions.
- Release 1 Playwright journeys must pass with the flag off and on.
