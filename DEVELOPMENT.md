# Development status

Updated: 2026-12-30. Phase 3 (Cinematic Experience) completed and visually verified; Phase 4 (Alternate Realities) next.

The complete `plan.txt` is **not finished**. Phases 1–3 are implemented and verified, with remaining phase requirements tracked below.

## Completed functionality

- Monorepo with Next.js App Router/strict TypeScript frontend, independent Python model and FastAPI API.
- Original dark/lavender visual identity, geometric butterfly SVG, landing page, scenario gallery, simulator, methodology and library.
- Seeded NumPy synthetic residents, fixed personal preferences, stable-softmax transport selection, unavailable-mode filtering and phased restriction.
- Previous-day congestion feedback, hard transit capacity, explicit unmet demand, passenger-kilometer emissions and documented activity proxy.
- Paired baseline/intervention ensembles with independent run streams, common random numbers, daily means, empirical percentiles and MC standard errors.
- Engine checkpoint serialization/restoration and deterministic continuation tests.
- Validated parameters, execution quotas, a bounded local background executor, completed-run progress and cancellation at run boundaries.
- SQLAlchemy experiment/configuration/result persistence. SQLite native fallback and PostgreSQL Compose configuration.
- Guest ownership checks, pagination, experiment deletion, server-restart failure recovery and OpenAPI docs.
- Interactive range and numeric inputs, advanced assumptions, clear empty/error states, actual metric comparisons and uncertainty bands.
- Instanced 3D buildings/traffic, orbit/zoom, computed car-share representation, activity-linked illumination and 2D map fallback.
- Cached timeline scrub/play/pause/step/rewind, selectable playback speeds and input-safe keyboard shortcuts.
- SVG outcome charts with a daily data table; CSV and JSON exports; saved-run reopening.
- Local development launcher, dependency locks, schema export, benchmark script, Dockerfiles, Compose file and CI definitions.
- Shared `ScenarioEngine` protocol, `SCENARIOS` registry, and exact model `DEPENDENCIES` graph (with 1-day congestion feedback loop) exported via `/api/v1/scenarios/{id}/*`.
- Deterministic TypeScript contract generation (`apps/web/lib/generated-types.ts`) from Python Pydantic schemas, wired into CI drift checks.
- Alembic migrations (`0001_initial_experiments`, `0002_lineage_and_checkpoints`) with safe programmatic upgrades for fresh and pre-Alembic SQLite/PostgreSQL databases.
- Structured JSON request/job logging (`X-Request-ID`), scenario detail endpoints, experiment rename/bookmark (`PATCH`), duplicate (`POST /duplicate`), retry (`POST /retry`), and filtered/paginated listing (`q`, `status`, `bookmarked`, `X-Total-Count`).
- Experiment library search, status filter, bookmark toggle, inline rename, duplicate, retry, and load-more pagination.
- Engine `carless-0.2.0` with 5 deterministic synthetic districts (`civic-core`, `midtown`, `westside`, `harbor`, `north-ridge`) using separate `SeedSequence` process stream `3`, preserving city-wide random draws and adding district conservation tests plus optional checkpoint capture (`capture_checkpoints=True`).
- Engine-backed precomputed hero demos (`scripts/export_hero_demos.py` -> `apps/web/data/hero-demos.json`) driving the landing page interactive demo switcher and Possibilities cards with zero fabricated numbers.
- Modular procedural 3D city (`apps/web/components/city/`): river, arched bridges, transit hubs, bike corridors, multi-district architecture, swaying layered foliage, instanced cars/transit shuttles/pedestrians, Ghost City baseline traffic overlay, clickable district highlight & focus camera, camera presets (`overview`, `isometric`, `topdown`, `street`, `cinematic`), day/dusk/night moods, 8 data-driven visualization layers, measured FPS readout, persistent quality settings (`/settings`), WebGL context-loss recovery, and district-labeled 2D SVG map fallback.
- Upgraded landing page with animated Butterfly logo, engine-backed interactive hero demonstration, Decision branching diagram, Ripple causal chain, Possibilities comparison cards, Science overview, Scenario Lab roadmap, and responsive mobile flex layout.
- Modular simulator workspace (`apps/web/components/simulation/`) with collapsible desktop panels, tablet/mobile drawers, gradient slider tracks, baseline delta indicators, inline sparklines, expanded metric modal with MCSE table, branded Butterfly loading stage with truthful progress, Ghost City baseline overlay bar, inline experiment rename, retry/duplicate actions, and `R`/`M`/`Space`/`←`/`→`/`Escape` shortcuts.

## Files created

- `apps/web/app/{page,layout,globals.css}` and routes `explore`, `simulator`, `methodology`, `library`.
- `apps/web/components/{brand,hero,city,chart,studio,library}.tsx`.
- `apps/web/lib/{api,types}.ts`, API-client unit tests, Playwright experience tests and tool configuration.
- `apps/api/app/{main,database}.py`, API lifecycle/ownership/cancellation tests.
- `packages/simulation/engine.py`, numerical tests and package initialization.
- `packages/shared/schemas/configuration.json` generated from the Python contract.
- `scripts/{dev,benchmark,export_schema}.py`, `Makefile`, `pyproject.toml`, `uv.lock`.
- `infrastructure/docker/{api,web}.Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`.
- `.github/workflows/ci.yml`, `.gitignore`, isolated test database `conftest.py`.
- `README.md`, `docs/ARCHITECTURE.md`, this progress log. `plan.txt` preserved.
- Next.js generated `apps/web/AGENTS.md`; retained as framework guidance.

## Verification evidence

- Python: **28 tests passed** (2026-12-30), including district conservation/distance weighting and checkpoint capture tests in addition to all prior engine/API/migration checks.
- Vitest: **5 tests passed** (2026-12-30) including `X-Total-Count` pagination header parsing.
- TypeScript: `npm run typecheck` passed (2026-12-30).
- Ruff: `ruff check packages apps/api scripts conftest.py` passed (2026-12-30).
- Next.js production build passed (2026-12-30): all 7 routes prerendered (`/`, `/explore`, `/library`, `/methodology`, `/settings`, `/simulator`, `/_not-found`).
- Playwright: **7 tests passed in 30.3 seconds** (2026-12-30): hero demo tab switching with real engine values, full run/Ghost City/rewind/layer/2D-map/export/library-search/reopen flow, mobile Controls drawer and `/settings`, plus responsive layout checks at 1440×1000, 1280×800, 768×1024, and 390×844. Screenshots visually inspected; fixed mobile nav wrap, mobile hero flex stacking, hero camera framing, 2D map district pill labels, and WebGL context-loss reset.
- GitHub Actions `Verify` workflow passed on the prior `main` push (`docs: save session handoff`).
- Next.js production build passed; five application routes prerendered successfully.
- Playwright: **5 tests passed**: complete experiment run/inspect/rewind/export/reopen, and landing/simulator layout checks at 1440×1000, 1280×800, 768×1024 and 390×844.
- Final browser rerun after layout fixes: **5 passed in 25.6 seconds**. Disabled the idle Next.js development badge because it intercepted the bottom-left Rewind control during development.
- Desktop and mobile screenshots visually inspected. Follow-up fixes enlarged small metadata, constrained desktop panel overflow to keep the timeline accessible, and reduced the mobile headline to avoid clipping.
- Screenshots are generated under `apps/web/test-results/` (ignored); use `npm run test:e2e` to regenerate. These are inspection captures, not approved pixel-regression baselines.
- `npm install` initially reported vulnerable test dependencies. Upgrading Vitest to 5.1.2 yielded **0 npm audit vulnerabilities** at installation.
- One default engine timing: **0.396 seconds** for 1,000 agents, 20 paired runs, 30 days plus day zero, Python 3.12.13 on this x86_64 environment. This is a single measurement, not a general performance guarantee or optimization claim.
- Sandbox restrictions blocked listening sockets, API test thread signaling, and the production build subprocess. The same checks succeeded with approved external execution.
- One non-failing upstream warning: Starlette deprecates its httpx-based test-client integration in favor of httpx2.
- Docker Compose could not be executed: the installed Docker command has no Compose subcommand. PostgreSQL/container runtime and remote GitHub Actions remain **unverified**.

## Architectural decisions

- Start with one coherent working scenario, not placeholder routes for all future features.
- Python/NumPy reference engine before profiling-driven Rust work.
- Same-origin API proxy; no browser compute or mandatory paid services.
- SQLite for service-free native development, PostgreSQL in Compose.
- Single-process local coordinator with polling before durable workers/WebSockets.
- Store bounded aggregate history and final samples as JSON initially; no per-agent database writes.
- Use React state, CSS and native SVG for this first slice; add heavier libraries only when their intended features are implemented.
- Clearly separate illustrative scene geometry, representative traffic, synthetic behavior uncertainty and real-world validation.

## Known limitations and remaining phase work

### Foundation / first scenario follow-ups

- Alembic migrations, database integration tests and verified Docker launch.
- Generate TypeScript types directly from the shared schema; expand contract tests.
- Durable jobs, retry endpoint, structured failure/logging instrumentation and streaming progress.
- Shared scenario protocol/registry beyond the current single engine class.
- Add independent baseline infrastructure configuration if comparing simultaneous infrastructure interventions.
- Add geographic routing, district statistics and configurable initial congestion before claiming those capabilities.
- The first library view displays the latest 50 experiments. API pagination is available, but library search/paging is not yet implemented.
- Native guest access is a local capability key, not authentication. There are no user accounts or production rate limits.
- The model is not calibrated. Mean commute excludes unmet journeys; geographic and economic claims must remain illustrative.

### Subsequent phases, in order

1. Finish foundation verification, then improve procedural city geography, camera presets, measured quality settings, engine-backed hero demos and mobile panel drawers.
2. Persist per-run checkpoints and implement timeline branching with identical history, Reality Split, synchronized cameras/playback and causal relationship inspection.
3. Parameter distributions, additional sampling designs, mean confidence intervals, convergence, sensitivity and optimization with fresh validation runs.
4. Remaining five scenarios with independent equations, assumptions and verification suites.
5. Benchmark multiple scales, profile actual bottlenecks, then add multiprocessing/Ray/Rust only where justified.
6. Durable worker coordination, migrations/artifact storage, observability, production identity, richer library/export formats, accessibility audit, browser regression baselines and integration CI.

No inactive controls for these pending capabilities are presented as functional features.

## Version control

Git initialized on `main`. `plan.txt` is explicitly ignored and is not tracked. Milestone commits separate the numerical/API implementation, frontend experience, and project documentation/infrastructure. Continue making commits after verified implementation milestones. GitHub access was authenticated during setup. The user selected the existing public repository `https://github.com/rudnibh/butterfly`; its remote was empty before the initial push. Preserve its existing visibility.

## Pause / resume context

The user requested wrapping up after the initial push on 2026-12-28. See `docs/SESSION_HANDOFF.md` for preserved instructions, environment details and the next-session checklist. Initial commits are pushed to `origin/main`. Check GitHub CI on resume; do not claim unobserved checks passed.
