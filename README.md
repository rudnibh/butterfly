# BUTTERFLY

**One decision. A thousand possible futures.**

A local, full-stack alternate-reality simulation laboratory. This first implementation delivers the Carless City: real vectorized Python agent choices, paired Monte Carlo experiments, saved results, a procedural 3D city, uncertainty charts, and daily playback.

All populations and coefficients are synthetic or illustrative. Results are hypothetical model outputs, not forecasts.

## Run locally

Requires Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 22+, and npm.

```sh
make setup
make dev
```

Open **http://localhost:3000**. FastAPI documentation: **http://localhost:8000/docs**.

1. Open Simulator and change the transport assumptions.
2. Run the experiment. Each run is automatically persisted.
3. Inspect the baseline comparison, daily trajectory, and outcome range.
4. Rewind or play the cached timeline; toggle the 2D map if needed.
5. Export CSV or a JSON reproducibility package, or reopen a run from My experiments.

`Ctrl+C` stops both services. Native development uses SQLite at `var/butterfly.db`; no database service or paid API is required. Google Fonts are an optional browser request; system font fallbacks work offline.

## Docker

```sh
docker compose up --build
```

The supplied configuration runs Next.js, FastAPI, and PostgreSQL, with persistent database storage. The web port binds only to localhost. The default database password is a local-development placeholder; use `.env` to replace it before adapting this setup for a shared host. Docker Compose is not installed in the implementation environment, so this path has not yet been executed here.

## Checks

```sh
make test       # Python numerical/API tests and Vitest API-client tests
make lint       # Ruff and TypeScript
make build     # Next.js production build
make benchmark # one default reference-engine timing
make schema    # regenerate the shared JSON Schema
```

With `make dev` running in another terminal:

```sh
cd apps/web
npx playwright install chromium
npm run test:e2e
```

Playwright covers the run → inspect → rewind → export → reopen path and checks desktop, laptop, tablet, and mobile layouts. Set `CHROMIUM_PATH` to use a compatible preinstalled Chromium.

## Structure

- `apps/web`: Next.js App Router, strict TypeScript, React Three Fiber, original CSS design system.
- `apps/api`: FastAPI, SQLAlchemy persistence, bounded local background execution.
- `packages/simulation`: independent NumPy/Pydantic reference model and numerical tests.
- `packages/shared/schemas`: generated configuration contract.
- `scripts`: development launcher, benchmark, schema export.
- `infrastructure/docker`: container build definitions.
- `docs/ARCHITECTURE.md`: model, execution, and persistence decisions.
- `DEVELOPMENT.md`: completed work, verification evidence, limitations, next phases.

This is an initial working vertical slice, not completion of the entire specification in `plan.txt`. Timeline branching, additional scenarios, research tools, distributed workers, and production hardening remain planned.
