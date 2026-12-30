"""FastAPI service for BUTTERFLY simulation experiments."""

import json
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Literal
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text, update

from apps.api.app.database import (
    DATABASE_URL,
    Experiment,
    ExperimentCheckpoint,
    Session,
)
from apps.api.app.migrations import upgrade_database
from packages.simulation.engine import MODEL_VERSION, Configuration
from packages.simulation.registry import get_scenario, list_scenarios


class StructuredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "ts": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for field in ("request_id", "experiment_id", "scenario_id", "duration_ms", "status"):
            if hasattr(record, field):
                payload[field] = getattr(record, field)
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload)


logger = logging.getLogger("butterfly.api")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredFormatter())
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False

pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="simulation")
submission_lock = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    upgrade_database(DATABASE_URL)
    with Session.begin() as session:
        for record in session.scalars(
            select(Experiment).where(Experiment.status.in_(["queued", "running"]))
        ):
            record.status = "failed"
            record.updated_at = datetime.now(UTC).isoformat()
            record.error = "Server restarted during execution. Retry or rerun the configuration."
    yield


app = FastAPI(title="BUTTERFLY", version="0.2.0", lifespan=lifespan)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or str(uuid4())
    started = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - started) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "%s %s -> %s",
        request.method,
        request.url.path,
        response.status_code,
        extra={
            "request_id": request_id,
            "duration_ms": duration_ms,
            "status": response.status_code,
        },
    )
    return response


def owner(x_guest_id: str = Header(min_length=32, max_length=64, pattern=r"^[a-zA-Z0-9-]+$")):
    return x_guest_id


def owned(session, experiment_id: str, guest: str) -> Experiment:
    experiment = session.get(Experiment, experiment_id)
    if not experiment or experiment.owner != guest:
        raise HTTPException(404, "Experiment not found")
    return experiment


def serialize(record: Experiment) -> dict:
    return {
        "id": record.id,
        "name": record.name,
        "scenario_id": record.scenario_id,
        "parent_id": record.parent_id,
        "fork_day": record.fork_day,
        "bookmarked": bool(record.bookmarked),
        "created_at": record.created_at,
        "updated_at": record.updated_at,
        "config": record.config,
        "status": record.status,
        "completed": record.completed,
        "error": record.error,
    }


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _check_queue_capacity(session) -> None:
    active = session.scalar(
        select(func.count())
        .select_from(Experiment)
        .where(Experiment.status.in_(["queued", "running"]))
    )
    if active >= 4:
        raise HTTPException(429, "Local queue is full. Wait for an experiment to finish.")


class CreateExperiment(BaseModel):
    name: str = Field(default="The Carless City", min_length=1, max_length=100)
    scenario_id: str = Field(default="carless-city", min_length=1, max_length=64)
    config: Configuration = Field(default_factory=Configuration)


class UpdateExperiment(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    bookmarked: bool | None = None


class Cancelled(Exception):
    pass


def execute(experiment_id: str, scenario_id: str, config: Configuration):
    started = time.perf_counter()
    try:
        spec = get_scenario(scenario_id)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is None or record.status == "cancelled":
                return
            record.status = "running"
            record.updated_at = _now()

        def progress(completed, total):
            with Session.begin() as session:
                record = session.get(Experiment, experiment_id)
                if record is None or record.status == "cancelled":
                    raise Cancelled()
                record.completed = completed
                record.updated_at = _now()

        result = spec.simulate_fn(config, progress)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None and record.status != "cancelled":
                record.result = result
                record.status = "completed"
                record.completed = config.runs
                record.updated_at = _now()
        logger.info(
            "Simulation completed",
            extra={
                "experiment_id": experiment_id,
                "scenario_id": scenario_id,
                "duration_ms": duration_ms,
                "status": "completed",
            },
        )
    except Cancelled:
        logger.info(
            "Simulation cancelled",
            extra={
                "experiment_id": experiment_id,
                "scenario_id": scenario_id,
                "status": "cancelled",
            },
        )
    except Exception:
        logger.exception(
            "Simulation failed",
            extra={"experiment_id": experiment_id, "scenario_id": scenario_id, "status": "failed"},
        )
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None:
                record.status = "failed"
                record.updated_at = _now()
                record.error = "Simulation failed; check API logs and retry."


@app.get("/health")
def health():
    return {"status": "ok", "model_version": MODEL_VERSION}


@app.get("/ready")
def ready():
    with Session() as session:
        session.execute(text("SELECT 1"))
    return {"status": "ready"}


@app.get("/api/v1/scenarios")
def scenarios():
    return list_scenarios()


@app.get("/api/v1/scenarios/{scenario_id}")
def get_scenario_detail(scenario_id: str):
    try:
        return get_scenario(scenario_id).metadata()
    except KeyError:
        raise HTTPException(404, "Scenario not found")


@app.get("/api/v1/scenarios/{scenario_id}/parameters")
def get_scenario_parameters(scenario_id: str):
    try:
        return get_scenario(scenario_id).parameters_model.model_json_schema()
    except KeyError:
        raise HTTPException(404, "Scenario not found")


@app.get("/api/v1/scenarios/{scenario_id}/assumptions")
def get_scenario_assumptions(scenario_id: str):
    try:
        return get_scenario(scenario_id).assumptions
    except KeyError:
        raise HTTPException(404, "Scenario not found")


@app.get("/api/v1/scenarios/{scenario_id}/dependencies")
def get_scenario_dependencies(scenario_id: str):
    try:
        return get_scenario(scenario_id).dependencies
    except KeyError:
        raise HTTPException(404, "Scenario not found")


@app.post("/api/v1/experiments", status_code=202)
def create(body: CreateExperiment, guest: str = Depends(owner)):
    try:
        get_scenario(body.scenario_id)
    except KeyError:
        raise HTTPException(404, f"Unknown scenario: {body.scenario_id}")
    with submission_lock, Session.begin() as session:
        _check_queue_capacity(session)
        now = _now()
        record = Experiment(
            id=str(uuid4()),
            owner=guest,
            scenario_id=body.scenario_id,
            name=body.name.strip() or "The Carless City",
            bookmarked=False,
            created_at=now,
            updated_at=now,
            config=body.config.model_dump(),
            status="queued",
            completed=0,
        )
        session.add(record)
        session.flush()
        data = serialize(record)
    pool.submit(execute, record.id, body.scenario_id, body.config)
    return data


@app.get("/api/v1/experiments")
def experiments(
    response: Response,
    guest: str = Depends(owner),
    q: str | None = Query(default=None, max_length=100),
    status: Literal["queued", "running", "completed", "failed", "cancelled"] | None = Query(
        default=None
    ),
    scenario_id: str | None = Query(default=None, max_length=64),
    bookmarked: bool | None = Query(default=None),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    filters = [Experiment.owner == guest]
    if q and q.strip():
        filters.append(func.lower(Experiment.name).contains(q.strip().lower(), autoescape=True))
    if status is not None:
        filters.append(Experiment.status == status)
    if scenario_id is not None:
        filters.append(Experiment.scenario_id == scenario_id)
    if bookmarked is not None:
        filters.append(Experiment.bookmarked == bookmarked)

    with Session() as session:
        total = session.scalar(select(func.count()).select_from(Experiment).where(*filters)) or 0
        response.headers["X-Total-Count"] = str(total)
        rows = session.scalars(
            select(Experiment)
            .where(*filters)
            .order_by(Experiment.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        return [serialize(row) for row in rows]


@app.get("/api/v1/experiments/{experiment_id}")
def get_experiment(experiment_id: str, guest: str = Depends(owner)):
    with Session() as session:
        return serialize(owned(session, experiment_id, guest))


@app.patch("/api/v1/experiments/{experiment_id}")
def update_experiment(experiment_id: str, body: UpdateExperiment, guest: str = Depends(owner)):
    with Session.begin() as session:
        record = owned(session, experiment_id, guest)
        if body.name is not None:
            cleaned = body.name.strip()
            if not cleaned:
                raise HTTPException(422, "Experiment name cannot be empty")
            record.name = cleaned
        if body.bookmarked is not None:
            record.bookmarked = body.bookmarked
        record.updated_at = _now()
        return serialize(record)


@app.post("/api/v1/experiments/{experiment_id}/duplicate", status_code=202)
def duplicate_experiment(experiment_id: str, guest: str = Depends(owner)):
    with submission_lock, Session.begin() as session:
        source = owned(session, experiment_id, guest)
        _check_queue_capacity(session)
        spec = get_scenario(source.scenario_id)
        config = spec.configuration_model(**source.config)
        now = _now()
        copy_name = f"{source.name[:92]} (Copy)"
        record = Experiment(
            id=str(uuid4()),
            owner=guest,
            scenario_id=source.scenario_id,
            name=copy_name,
            bookmarked=False,
            created_at=now,
            updated_at=now,
            config=config.model_dump(),
            status="queued",
            completed=0,
        )
        session.add(record)
        session.flush()
        data = serialize(record)
    pool.submit(execute, record.id, record.scenario_id, config)
    return data


@app.post("/api/v1/experiments/{experiment_id}/retry", status_code=202)
def retry_experiment(experiment_id: str, guest: str = Depends(owner)):
    with submission_lock, Session.begin() as session:
        record = owned(session, experiment_id, guest)
        if record.status not in ("failed", "cancelled"):
            raise HTTPException(409, "Only failed or cancelled experiments can be retried")
        _check_queue_capacity(session)
        spec = get_scenario(record.scenario_id)
        config = spec.configuration_model(**record.config)
        record.status = "queued"
        record.completed = 0
        record.error = None
        record.result = None
        record.updated_at = _now()
        data = serialize(record)
    pool.submit(execute, record.id, record.scenario_id, config)
    return data


@app.get("/api/v1/experiments/{experiment_id}/results")
def results(experiment_id: str, guest: str = Depends(owner)):
    with Session() as session:
        record = owned(session, experiment_id, guest)
        if record.status != "completed":
            raise HTTPException(409, "Results are not ready")
        return record.result


@app.post("/api/v1/experiments/{experiment_id}/cancel")
def cancel(experiment_id: str, guest: str = Depends(owner)):
    with Session.begin() as session:
        record = owned(session, experiment_id, guest)
        if record.status in ("queued", "running"):
            record.status = "cancelled"
            record.updated_at = _now()
        return serialize(record)


@app.delete("/api/v1/experiments/{experiment_id}", status_code=204)
def delete(experiment_id: str, guest: str = Depends(owner)):
    with Session.begin() as session:
        record = owned(session, experiment_id, guest)
        if record.status in ("queued", "running"):
            raise HTTPException(409, "Cancel the running experiment before deleting it")
        # Clear child references and checkpoints explicitly for SQLite compatibility.
        session.execute(
            update(Experiment).where(Experiment.parent_id == experiment_id).values(parent_id=None)
        )
        checkpoint = session.get(ExperimentCheckpoint, experiment_id)
        if checkpoint is not None:
            session.delete(checkpoint)
        session.delete(record)
    return Response(status_code=204)
