# Architecture and implementation plan

## First milestone: a complete path through one model

The first deliverable is a usable Carless City experiment, rather than placeholder routes for the entire product. Foundation and the first scenario are developed together, with later features gated by verification of the numerical core.

1. Foundation: monorepo, strict frontend, API, storage, shared schema, original design language, local launcher, tests and container definitions.
2. Carless City: synthetic residents, probabilistic mode choice, congestion, capacity and emissions; paired ensembles; stored results; visual controls and playback.
3. Cinematic refinement: measured renderer quality, stronger procedural geography, camera presets, district models and engine-backed landing demonstrations.
4. Alternate realities: persist per-run checkpoints, preserve common history, fork interventions, implement synchronized comparison and branch explorer.
5. Scientific computing: configurable parameter distributions, confidence intervals, sensitivity analysis and constrained optimization with validation runs.
6. Remaining scenarios: independently specified and tested model modules.
7. Performance: profile first, then multiprocessing/Ray/Rust only for demonstrated bottlenecks.
8. Production: worker durability, migrations, artifact storage, observability, quotas, identity, exports, accessibility audit and CI integration coverage.

## Data path

Browser → same-origin Next.js `/api` rewrite → FastAPI → bounded local executor → NumPy model → SQLAlchemy result → browser polling and cached playback.

The engine imports neither FastAPI nor frontend code. Pydantic owns parameter validation and exports a JSON Schema. TypeScript mirrors this first contract; automatic TypeScript generation remains a follow-up.

The API has a maximum of two active executor threads and four accepted queued/running experiments. Each request is capped at 20 million nominal agent-days (`population × days × runs`); paired baseline and intervention work and day zero are additional. The simulation is off the browser thread and off the API event loop. NumPy vectorizes the agent operations. This is a single-API-process local executor, not a durable distributed job system. Do not run multiple API workers against this coordinator.

Progress counts completed paired runs. Cancellation is checked between runs. Interrupted jobs become failed on server restart, and saved configurations can be rerun. Polling provides recovery after brief connection failures; WebSockets and worker checkpoint recovery are not implemented yet.

## Scientific semantics

Model version `carless-0.1.0`:

- A resident generates one one-way journey per day. Distance and personal preferences are fixed per run.
- The intervention is a linearly phased car restriction. Infrastructure settings apply equally to baseline and intervention; only restriction differs.
- Day zero has zero effective restriction and zero inherited congestion. Baseline and intervention share day zero.
- Mode availability is filtered before stable-softmax sampling. A resident with no available mode contributes to unmet demand.
- Transit seats are a hard daily capacity. Overflow is unmet; no passenger disappears.
- Car travel time uses the previous day’s traffic through a BPR-style function. Zero road capacity makes cars unavailable.
- Emissions use occupancy-adjusted passenger-kilometer factors. Values are illustrative, not empirical measurements.
- Mean commute covers served trips, so it must be read with unmet demand. Internally zero encodes no served trips; the UI shows N/A when no trips are served across the ensemble.
- The activity index is a bounded access-and-commute proxy, not an economic model.
- All outcomes originate in the Python engine. The city layout is decorative synthetic geometry; visible vehicles represent computed car share, not exact individual agents or district traffic.

The per-day random stream key is `[root seed, run index, process identifier, day]`. Independent run streams are invariant to execution order. Paired runs use common random numbers. `CarlessCity.snapshot/restore` reproduces internal state by recording day, lagged traffic, parameters, seed, run and model version; agents are regenerated deterministically. Checkpoints are currently an engine capability, not a user-facing branch feature.

Percentiles are empirical outcome intervals. MCSE uses sample standard deviation / √runs. No percentile band is called a confidence interval for the mean. Parameter uncertainty, calibration and geographic routing are outside this first model.

## Storage and access

Native development uses SQLite. Compose selects PostgreSQL using the same SQLAlchemy model. One experiment record contains the immutable configuration, execution state, timestamps and aggregate result JSON, including final samples and NumPy/model versions. This deliberately limits artifact volume at current quotas. Alembic migrations and compressed series/checkpoint artifacts are needed before schema evolution or larger workloads; initial tables currently use `create_all`.

A browser-generated random UUID is an opaque guest capability stored in localStorage and passed as `X-Guest-ID`. API reads, exports, cancellations and deletes check ownership. This is local guest access, not a complete authentication system. Possession of the key gives access; clearing browser storage loses the library association. JSON export is portable. Pagination exists in the API; the first library view shows the most recent 50 experiments.

## Frontend

The five routes are landing, explore, simulator, methodology and library. Unimplemented routes and inactive feature buttons are intentionally absent. WebGL is client-only, uses instanced buildings/vehicles, caps DPR at 1.5, and falls back to an SVG map if unavailable or rendering throws. Playback updates cached series without rerunning. SVG charts provide tabular data access and CSV export. Shortcuts ignore form controls and links.

CSS tokens implement the requested palette. Additional state/chart/animation libraries are deferred until their functionality is needed; this slice uses React state and native SVG. No paid service, generated artwork or GPU compute is required.

## Deployment boundary

Native commands and the web production build are tested independently. Container definitions, PostgreSQL configuration and GitHub Actions are provided, but running Docker/PostgreSQL and remote CI are separate verification steps. Local code execution must not be described as production-readiness. A reverse proxy, secure session management, durable worker coordination and operational controls belong to later hardening.
