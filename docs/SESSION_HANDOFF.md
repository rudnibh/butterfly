# Session handoff — 2026-12-28

User requested a pause after the first implementation milestone. Resume only when asked.

## User instructions to preserve

- Implement the original local `plan.txt` incrementally; prioritize a working Carless City.
- Keep making commits as verified milestones land.
- Use the existing **public** GitHub repository: https://github.com/rudnibh/butterfly.
- Keep `plan.txt` in `.gitignore`, never force-add it. It remains available locally.
- Maintain the README and `DEVELOPMENT.md`.

## Saved state

- Branch: `main`, tracking `origin/main`.
- Remote: `https://github.com/rudnibh/butterfly.git`.
- Initial engine/API, frontend, docs/infrastructure, and repository notes pushed successfully.
- GitHub CLI installed at `/home/rudnibh/.local/bin/gh`; authenticated as `rudnibh`, credentials stored in the system keyring. Git helper points to this persistent binary. Do not use the temporary CLI under `/tmp`.
- Full implementation status, files, limitations and next phases: `DEVELOPMENT.md`.
- Architecture/model semantics: `docs/ARCHITECTURE.md`.
- Setup and commands: `README.md`.

## Verification at pause

- 22 Python tests, 4 Vitest tests, and 5 Playwright tests passed.
- TypeScript, Ruff and final Next.js production build passed.
- Browser run/save/reopen/export/playback verified; desktop/laptop/tablet/mobile layouts checked and screenshots reviewed.
- Final browser suite: 5 passed in 25.6 seconds. `devIndicators: false` prevents the Next.js idle badge from covering Rewind.
- Screenshots live in ignored `apps/web/test-results/`; local example experiments in ignored `var/butterfly.db`.
- Local Docker Compose is unavailable. Container/PostgreSQL runtime verification and GitHub CI results must be checked next.
- This is a working first vertical slice, **not completion of all phases**.

## Resume checklist

1. Read `DEVELOPMENT.md`, this note, and `apps/web/AGENTS.md` (generated Next.js guidance).
2. Check `git status` and `gh run list --repo rudnibh/butterfly`; inspect/fix any CI failures before expanding scope.
3. Start with `make dev`; browse http://localhost:3000. API docs are at http://localhost:8000/docs.
4. Finish foundation follow-ups: Alembic migrations, Docker/PostgreSQL verification, generated TS contracts and durable job/retry work. Then follow the phases in order.
5. Keep model assumptions explicit and derive every displayed result from the engine. Never introduce fake outcomes or inactive feature controls.
6. Commit coherent verified milestones and push to the existing repository.

## Environment notes

- Python dependencies: `.venv` via `uv sync --locked`; frontend: `apps/web/node_modules` via `npm ci`.
- Browser tests require the dev servers running. Chromium is installed by Playwright; the last verified explicit executable was `/home/rudnibh/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome`.
- Native sandbox blocks server ports, API test thread signaling and some Next.js subprocess behavior. Approved outside-sandbox execution was needed for `make dev` equivalents, Python API tests, production builds and browser checks.
- Git metadata writes also require permission outside the workspace sandbox. The existing user authorization covers ordinary milestone commits/pushes; use native escalation where required.
- No paid APIs or cloud compute are needed for the app.
