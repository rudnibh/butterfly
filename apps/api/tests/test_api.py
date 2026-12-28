import time
from uuid import uuid4

from fastapi.testclient import TestClient

from apps.api.app.main import app


def test_api_lifecycle_and_ownership():
    headers = {"X-Guest-ID": str(uuid4())}
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 200
        assert client.get("/api/v1/scenarios").json()[0]["id"] == "carless-city"
        assert client.get("/api/v1/experiments").status_code == 422
        assert (
            client.post(
                "/api/v1/experiments", headers=headers, json={"config": {"runs": 1}}
            ).status_code
            == 422
        )
        response = client.post(
            "/api/v1/experiments",
            headers=headers,
            json={"config": {"parameters": {"population": 20}, "days": 2, "runs": 2}},
        )
        assert response.status_code == 202
        experiment_id = response.json()["id"]
        path = f"/api/v1/experiments/{experiment_id}"
        assert client.get(path, headers={"X-Guest-ID": str(uuid4())}).status_code == 404
        for _ in range(100):
            status = client.get(path, headers=headers).json()["status"]
            if status == "completed":
                break
            time.sleep(0.02)
        assert status == "completed"
        results = client.get(path + "/results", headers=headers).json()
        assert results["config"]["seed"] == 42
        assert len(results["series"]["baseline"]["emissions"]["mean"]) == 3
        assert any(
            item["id"] == experiment_id
            for item in client.get("/api/v1/experiments", headers=headers).json()
        )
        assert client.delete(path, headers=headers).status_code == 204
        assert client.get(path, headers=headers).status_code == 404


def test_cancellation_stops_at_batch_boundary(monkeypatch):
    import threading

    from apps.api.app import main

    started, proceed, stopped = threading.Event(), threading.Event(), threading.Event()

    def held_simulation(config, progress):
        started.set()
        assert proceed.wait(5)
        try:
            progress(1, config.runs)
        finally:
            stopped.set()
        raise AssertionError("Cancelled job must not aggregate")

    monkeypatch.setattr(main, "simulate", held_simulation)
    headers = {"X-Guest-ID": str(uuid4())}
    with TestClient(app) as client:
        response = client.post("/api/v1/experiments", headers=headers, json={})
        path = f"/api/v1/experiments/{response.json()['id']}"
        try:
            assert started.wait(5)
            assert client.delete(path, headers=headers).status_code == 409
            assert client.post(path + "/cancel", headers=headers).json()["status"] == "cancelled"
            assert client.get(path + "/results", headers=headers).status_code == 409
        finally:
            proceed.set()
        assert stopped.wait(5)
        assert client.get(path, headers=headers).json()["status"] == "cancelled"
        assert client.delete(path, headers=headers).status_code == 204
