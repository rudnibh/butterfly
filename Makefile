.PHONY: setup dev test lint build benchmark schema
setup:
	uv sync --locked
	cd apps/web && npm ci

dev:
	.venv/bin/python scripts/dev.py

test:
	.venv/bin/pytest -q
	cd apps/web && npm test

lint:
	.venv/bin/ruff check packages apps/api scripts
	cd apps/web && npm run typecheck

build:
	cd apps/web && npm run build

benchmark:
	.venv/bin/python -m scripts.benchmark

schema:
	.venv/bin/python -m scripts.export_schema
