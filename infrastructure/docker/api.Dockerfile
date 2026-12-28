FROM python:3.12-slim
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.11.19 /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY apps/api apps/api
COPY packages packages
RUN useradd -m butterfly && mkdir -p var && chown -R butterfly:butterfly /app
USER butterfly
EXPOSE 8000
CMD [".venv/bin/uvicorn", "apps.api.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
