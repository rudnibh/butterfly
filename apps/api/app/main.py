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
from packages.simulation.engine import MODEL_VERSION, Configuration, Parameters, simulate_fork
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


class ForkExperiment(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    fork_day: int = Field(ge=0)
    parameters: Parameters


class CompareRequest(BaseModel):
    left_id: str = Field(min_length=1, max_length=64)
    right_id: str = Field(min_length=1, max_length=64)


class Cancelled(Exception):
    pass


def _save_checkpoints(session, experiment_id: str, checkpoints: dict | None) -> None:
    if checkpoints is None:
        return
    existing = session.get(ExperimentCheckpoint, experiment_id)
    if existing is not None:
        existing.model_version = checkpoints["model_version"]
        existing.checkpoints = checkpoints
    else:
        session.add(
            ExperimentCheckpoint(
                experiment_id=experiment_id,
                model_version=checkpoints["model_version"],
                checkpoints=checkpoints,
            )
        )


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

        checkpoints: dict | None = None
        if scenario_id == "carless-city" and getattr(spec.simulate_fn, "__name__", "") == "simulate":
            result, checkpoints = spec.simulate_fn(config, progress, capture_checkpoints=True)
        else:
            result = spec.simulate_fn(config, progress)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None and record.status != "cancelled":
                record.result = result
                record.status = "completed"
                record.completed = config.runs
                record.updated_at = _now()
                _save_checkpoints(session, experiment_id, checkpoints)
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


def execute_fork(
    experiment_id: str,
    parent_config: Configuration,
    parent_checkpoints: dict,
    fork_day: int,
    new_parameters: Parameters,
):
    started = time.perf_counter()
    try:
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

        result, checkpoints = simulate_fork(
            parent_config, parent_checkpoints, fork_day, new_parameters, progress
        )
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None and record.status != "cancelled":
                record.result = result
                record.status = "completed"
                record.completed = parent_config.runs
                record.updated_at = _now()
                _save_checkpoints(session, experiment_id, checkpoints)
        logger.info(
            "Fork completed",
            extra={
                "experiment_id": experiment_id,
                "duration_ms": duration_ms,
                "status": "completed",
            },
        )
    except Cancelled:
        pass
    except Exception:
        logger.exception("Fork failed", extra={"experiment_id": experiment_id, "status": "failed"})
        with Session.begin() as session:
            record = session.get(Experiment, experiment_id)
            if record is not None:
                record.status = "failed"
                record.updated_at = _now()
                record.error = "Fork simulation failed; check API logs."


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


@app.post("/api/v1/experiments/{experiment_id}/fork", status_code=202)
def fork_experiment(experiment_id: str, body: ForkExperiment, guest: str = Depends(owner)):
    with submission_lock, Session.begin() as session:
        parent = owned(session, experiment_id, guest)
        if parent.status != "completed" or parent.result is None:
            raise HTTPException(409, "Wait for the parent experiment to complete before forking.")
        parent_config = Configuration(**parent.config)
        if body.fork_day >= parent_config.days:
            raise HTTPException(422, f"fork_day must be less than horizon ({parent_config.days}).")
        if body.parameters.population != parent_config.parameters.population:
            raise HTTPException(
                422, "Forked branch must keep the same resident population as its parent."
            )
        ckpt_row = session.get(ExperimentCheckpoint, experiment_id)
        if ckpt_row is None:
            raise HTTPException(
                409,
                "Parent experiment has no saved checkpoints (created before v0.2.0). Rerun to fork.",
            )
        _check_queue_capacity(session)
        child_config = Configuration(
            parameters=body.parameters,
            seed=parent_config.seed,
            days=parent_config.days,
            runs=parent_config.runs,
        )
        now = _now()
        child = Experiment(
            id=str(uuid4()),
            owner=guest,
            scenario_id=parent.scenario_id,
            parent_id=parent.id,
            fork_day=body.fork_day,
            name=body.name.strip() or f"{parent.name[:85]} (Branch)",
            bookmarked=False,
            created_at=now,
            updated_at=now,
            config=child_config.model_dump(),
            status="queued",
            completed=0,
        )
        session.add(child)
        session.flush()
        data = serialize(child)
        parent_checkpoints = ckpt_row.checkpoints

    pool.submit(
        execute_fork, child.id, parent_config, parent_checkpoints, body.fork_day, body.parameters
    )
    return data


@app.get("/api/v1/experiments/{experiment_id}/tree")
def experiment_tree(experiment_id: str, guest: str = Depends(owner)):
    with Session() as session:
        current = owned(session, experiment_id, guest)
        # Walk up to the root owned ancestor.
        root = current
        seen = {root.id}
        while root.parent_id and root.parent_id not in seen:
            parent = session.get(Experiment, root.parent_id)
            if not parent or parent.owner != guest:
                break
            root = parent
            seen.add(root.id)

        # BFS all descendants belonging to this guest.
        all_rows = list(
            session.scalars(select(Experiment).where(Experiment.owner == guest))
        )
        by_parent: dict[str | None, list[Experiment]] = {}
        for row in all_rows:
            by_parent.setdefault(row.parent_id, []).append(row)

        nodes = []
        queue = [root]
        visited = set()
        while queue:
            node = queue.pop(0)
            if node.id in visited:
                continue
            visited.add(node.id)
            summary = None
            changed_parameters: dict = {}
            if node.status == "completed" and node.result:
                d_end = node.config.get("days", 0)
                series = node.result.get("series", {}).get("intervention", {})
                summary = {
                    k: round(series[k]["mean"][d_end], 2)
                    for k in ("emissions", "commute", "unmet", "accessibility", "activity")
                    if k in series
                }
                changed_parameters = node.result.get("fork", {}).get("changed_parameters", {})
            nodes.append(
                {
                    **serialize(node),
                    "summary": summary,
                    "changed_parameters": changed_parameters,
                    "is_root": node.id == root.id,
                }
            )
            children = sorted(by_parent.get(node.id, []), key=lambda r: (r.fork_day or 0, r.created_at))
            queue.extend(children)

        return {
            "root_id": root.id,
            "focus_id": experiment_id,
            "nodes": nodes,
            "note": (
                "Branches represent user-created counterfactual decisions, "
                "not objectively probable outcomes."
            ),
        }


@app.get("/api/v1/experiments/{experiment_id}/dependencies")
def experiment_dependencies(
    experiment_id: str,
    day: int | None = Query(default=None, ge=0),
    guest: str = Depends(owner),
):
    with Session() as session:
        record = owned(session, experiment_id, guest)
        spec = get_scenario(record.scenario_id)
        graph = spec.dependencies
        if record.status != "completed" or not record.result:
            return {**graph, "day": day, "values": {}}

        result = record.result
        horizon = int(result["config"]["days"])
        t = horizon if day is None else min(day, horizon)
        t_prev = max(0, t - 1)
        params = result["config"]["parameters"]
        series_i = result["series"]["intervention"]
        series_b = result["series"]["baseline"]

        def _val_map(idx: int, src: dict, *, is_baseline: bool = False) -> dict[str, float]:
            restriction = 0.0 if is_baseline else float(params["restriction"])
            phase = min(idx / max(params["implementation_days"], 1), 1.0)
            prev_cars = src["car"]["mean"][max(0, idx - 1)] if idx > 0 else 0.0
            ratio = prev_cars / params["road_capacity"] if params["road_capacity"] else 0.0
            vals = {
                "restriction": restriction,
                "implementation_days": float(params["implementation_days"]),
                "transit_capacity": float(params["transit_capacity"]),
                "cycling": float(params["cycling"]),
                "walking": float(params["walking"]),
                "fuel_price": float(params["fuel_price"]),
                "road_capacity": float(params["road_capacity"]),
                "effective_restriction": float(restriction * phase),
                "congestion_factor": float(1.0 + 0.15 * ratio**4),
            }
            for metric_id, stat in src.items():
                vals[metric_id] = float(stat["mean"][idx])
            return vals

        curr_i = _val_map(t, series_i)
        prev_i = _val_map(t_prev, series_i)
        curr_b = _val_map(t, series_b, is_baseline=True)

        values = {}
        for node in graph["nodes"]:
            nid = node["id"]
            c = curr_i.get(nid, 0.0)
            b = curr_b.get(nid, c)
            p = prev_i.get(nid, c)
            values[nid] = {
                "current": round(c, 3),
                "previous": round(p, 3),
                "baseline": round(b, 3),
                "delta": round(c - b, 3),
                "pct_delta": round(((c - b) / b) * 100, 2) if abs(b) > 1e-9 else None,
            }
        return {**graph, "day": t, "horizon": horizon, "values": values}


@app.post("/api/v1/analysis/compare")
def compare_experiments(body: CompareRequest, guest: str = Depends(owner)):
    with Session() as session:
        left = owned(session, body.left_id, guest)
        right = owned(session, body.right_id, guest)
        if left.status != "completed" or not left.result:
            raise HTTPException(409, "Left experiment is not completed.")
        if right.status != "completed" or not right.result:
            raise HTTPException(409, "Right experiment is not completed.")

        l_cfg, r_cfg = left.result["config"], right.result["config"]
        l_params, r_params = l_cfg["parameters"], r_cfg["parameters"]
        param_diffs = {
            k: {"left": l_params[k], "right": r_params[k]}
            for k in l_params
            if k in r_params and l_params[k] != r_params[k]
        }

        l_series = left.result["series"]["intervention"]
        r_series = right.result["series"]["intervention"]
        days = min(int(l_cfg["days"]), int(r_cfg["days"])) + 1
        shared_metrics = [m for m in l_series if m in r_series]

        deltas = {}
        divergence_day: int | None = None
        for m in shared_metrics:
            lm = l_series[m]["mean"][:days]
            rm = r_series[m]["mean"][:days]
            diff = [round(r - l, 4) for l, r in zip(lm, rm)]
            pct = [round(((r - l) / l) * 100, 2) if abs(l) > 1e-9 else None for l, r in zip(lm, rm)]
            deltas[m] = {"delta": diff, "pct_delta": pct}
            for d, dv in enumerate(diff):
                if abs(dv) > 1e-6 and (divergence_day is None or d < divergence_day):
                    divergence_day = d

        return {
            "left": serialize(left),
            "right": serialize(right),
            "days": days - 1,
            "divergence_day": divergence_day,
            "parameter_diffs": param_diffs,
            "deltas": deltas,
        }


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
