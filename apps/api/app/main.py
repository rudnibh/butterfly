import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text

from apps.api.app.database import Base, Experiment, Session, engine
from packages.simulation.engine import (
    ASSUMPTIONS,
    METRICS,
    MODEL_VERSION,
    Configuration,
    Parameters,
    simulate,
)

logger = logging.getLogger("butterfly.jobs")
pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="simulation")
submission_lock = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    with Session.begin() as session:
        for record in session.scalars(
            select(Experiment).where(Experiment.status.in_(["queued", "running"]))
        ):
            record.status = "failed"
            record.error = "Server restarted during execution. Run the saved configuration again."
    yield


app = FastAPI(title="BUTTERFLY", version="0.1.0", lifespan=lifespan)


def owner(x_guest_id: str = Header(min_length=32, max_length=64, pattern=r"^[a-zA-Z0-9-]+$")):
    return x_guest_id


def owned(session, experiment_id, guest):
    experiment = session.get(Experiment, experiment_id)
    if not experiment or experiment.owner != guest:
        raise HTTPException(404, "Experiment not found")
    return experiment


def serialize(record):
    return {
        key: getattr(record, key)
        for key in ("id", "name", "created_at", "config", "status", "completed", "error")
    }


class CreateExperiment(BaseModel):
    name: str = Field(default="The Carless City", min_length=1, max_length=100)
    config: Configuration = Field(default_factory=Configuration)


class Cancelled(Exception):
    pass


def execute(experiment_id: str, config: Configuration):
    try:
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is None or record.status == "cancelled":
                return
            record.status = "running"

        def progress(completed, total):
            with Session.begin() as session:
                record = session.get(Experiment, experiment_id)
                if record is None or record.status == "cancelled":
                    raise Cancelled()
                record.completed = completed

        result = simulate(config, progress)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None and record.status != "cancelled":
                record.result, record.status = result, "completed"
    except Cancelled:
        pass
    except Exception:
        logger.exception("Simulation failed: %s", experiment_id)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None:
                record.status, record.error = (
                    "failed",
                    "Simulation failed; check API logs and rerun.",
                )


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
    return [
        {
            "id": "carless-city",
            "name": "The Carless City",
            "model_version": MODEL_VERSION,
            "defaults": Parameters().model_dump(),
            "parameters": Parameters.model_json_schema(),
            "metrics": METRICS,
            "assumptions": ASSUMPTIONS,
        }
    ]


@app.post("/api/v1/experiments", status_code=202)
def create(body: CreateExperiment, guest: str = Depends(owner)):
    with submission_lock, Session.begin() as session:
        active = session.scalar(
            select(func.count())
            .select_from(Experiment)
            .where(Experiment.status.in_(["queued", "running"]))
        )
        if active >= 4:
            raise HTTPException(429, "Local queue is full. Wait for an experiment to finish.")
        record = Experiment(
            id=str(uuid4()),
            owner=guest,
            name=body.name,
            created_at=datetime.now(UTC).isoformat(),
            config=body.config.model_dump(),
            status="queued",
            completed=0,
        )
        session.add(record)
        session.flush()
        data = serialize(record)
    pool.submit(execute, record.id, body.config)
    return data


@app.get("/api/v1/experiments")
def experiments(
    guest: str = Depends(owner), offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100)
):
    with Session() as session:
        return [
            serialize(row)
            for row in session.scalars(
                select(Experiment)
                .where(Experiment.owner == guest)
                .order_by(Experiment.created_at.desc())
                .offset(offset)
                .limit(limit)
            )
        ]


@app.get("/api/v1/experiments/{experiment_id}")
def get_experiment(experiment_id: str, guest: str = Depends(owner)):
    with Session() as session:
        return serialize(owned(session, experiment_id, guest))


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
        return serialize(record)


@app.delete("/api/v1/experiments/{experiment_id}", status_code=204)
def delete(experiment_id: str, guest: str = Depends(owner)):
    with Session.begin() as session:
        record = owned(session, experiment_id, guest)
        if record.status in ("queued", "running"):
            raise HTTPException(409, "Cancel the running experiment before deleting it")
        session.delete(record)
    return Response(status_code=204)
