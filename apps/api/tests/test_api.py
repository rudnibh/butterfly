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


def test_scenario_endpoints_and_experiment_management():
    headers = {"X-Guest-ID": str(uuid4())}
    with TestClient(app) as client:
        assert client.get("/api/v1/scenarios/carless-city").status_code == 200
        assert client.get("/api/v1/scenarios/nonexistent").status_code == 404
        deps = client.get("/api/v1/scenarios/carless-city/dependencies").json()
        assert any(edge["feedback"] and edge["lag_days"] == 1 for edge in deps["edges"])
        assert len(client.get("/api/v1/scenarios/carless-city/assumptions").json()) >= 5
        assert "properties" in client.get("/api/v1/scenarios/carless-city/parameters").json()

        r1 = client.post(
            "/api/v1/experiments",
            headers=headers,
            json={
                "name": "Morning Commute Alpha",
                "config": {"parameters": {"population": 20}, "days": 2, "runs": 2},
            },
        )
        assert r1.status_code == 202
        exp_id = r1.json()["id"]
        assert "X-Request-ID" in r1.headers
        for _ in range(100):
            if client.get(f"/api/v1/experiments/{exp_id}", headers=headers).json()["status"] == "completed":
                break
            time.sleep(0.02)

        patched = client.patch(
            f"/api/v1/experiments/{exp_id}",
            headers=headers,
            json={"name": "Renamed Reality", "bookmarked": True},
        )
        assert patched.status_code == 200
        assert patched.json()["name"] == "Renamed Reality"
        assert patched.json()["bookmarked"] is True

        # Search, status, bookmark filter, and X-Total-Count header
        listed = client.get("/api/v1/experiments?q=renamed&bookmarked=true", headers=headers)
        assert listed.status_code == 200
        assert listed.headers["X-Total-Count"] == "1"
        assert listed.json()[0]["id"] == exp_id
        assert (
            client.get("/api/v1/experiments?q=missing", headers=headers).headers["X-Total-Count"]
            == "0"
        )

        # Duplicate submits a fresh run with copied config
        dup = client.post(f"/api/v1/experiments/{exp_id}/duplicate", headers=headers)
        assert dup.status_code == 202
        dup_id = dup.json()["id"]
        assert "(Copy)" in dup.json()["name"]
        for _ in range(100):
            if client.get(f"/api/v1/experiments/{dup_id}", headers=headers).json()["status"] == "completed":
                break
            time.sleep(0.02)

        # Completed experiment cannot be retried
        assert client.post(f"/api/v1/experiments/{exp_id}/retry", headers=headers).status_code == 409

        # Cleanup
        assert client.delete(f"/api/v1/experiments/{exp_id}", headers=headers).status_code == 204
        assert client.delete(f"/api/v1/experiments/{dup_id}", headers=headers).status_code == 204


def test_fork_tree_compare_and_dependencies_flow():
    headers = {"X-Guest-ID": str(uuid4())}
    with TestClient(app) as client:
        parent_res = client.post(
            "/api/v1/experiments",
            headers=headers,
            json={
                "name": "Original City",
                "config": {"parameters": {"population": 40, "restriction": 40}, "days": 6, "runs": 3},
            },
        )
        assert parent_res.status_code == 202
        parent_id = parent_res.json()["id"]
        for _ in range(150):
            if client.get(f"/api/v1/experiments/{parent_id}", headers=headers).json()["status"] == "completed":
                break
            time.sleep(0.02)

        # Fork at day 3 with stronger restriction + transit capacity
        fork_params = {
            **parent_res.json()["config"]["parameters"],
            "restriction": 90,
            "transit_capacity": 800,
        }
        child_res = client.post(
            f"/api/v1/experiments/{parent_id}/fork",
            headers=headers,
            json={"name": "Aggressive Transit Branch", "fork_day": 3, "parameters": fork_params},
        )
        assert child_res.status_code == 202
        child_id = child_res.json()["id"]
        assert child_res.json()["parent_id"] == parent_id
        assert child_res.json()["fork_day"] == 3
        for _ in range(150):
            if client.get(f"/api/v1/experiments/{child_id}", headers=headers).json()["status"] == "completed":
                break
            time.sleep(0.02)

        # Lineage tree includes both root and branch
        tree = client.get(f"/api/v1/experiments/{child_id}/tree", headers=headers).json()
        assert tree["root_id"] == parent_id
        assert {n["id"] for n in tree["nodes"]} == {parent_id, child_id}

        # Compare confirms pre-fork identity and divergence after day 3
        cmp = client.post(
            "/api/v1/analysis/compare",
            headers=headers,
            json={"left_id": parent_id, "right_id": child_id},
        ).json()
        assert cmp["divergence_day"] is not None and cmp["divergence_day"] >= 4
        assert "restriction" in cmp["parameter_diffs"]
        assert cmp["deltas"]["car"]["delta"][:4] == [0.0, 0.0, 0.0, 0.0]

        # Dependencies endpoint enriches real model nodes with simulation values
        deps = client.get(
            f"/api/v1/experiments/{child_id}/dependencies?day=6", headers=headers
        ).json()
        assert deps["day"] == 6
        assert "emissions" in deps["values"]
        assert "congestion_factor" in deps["values"]
        assert deps["values"]["restriction"]["baseline"] == 0.0
        assert deps["values"]["restriction"]["current"] == 90.0

        # Clean up parent first (verifies child parent_id cleared cleanly on SQLite)
        assert client.delete(f"/api/v1/experiments/{parent_id}", headers=headers).status_code == 204
        assert client.delete(f"/api/v1/experiments/{child_id}", headers=headers).status_code == 204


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

    from dataclasses import replace

    from packages.simulation.registry import get_scenario

    orig_spec = get_scenario("carless-city")
    monkeypatch.setattr(
        main,
        "get_scenario",
        lambda sid: replace(orig_spec, simulate_fn=held_simulation),
    )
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

        # Retry cancelled job using a fast deterministic stub
        monkeypatch.setattr(
            main,
            "get_scenario",
            lambda sid: replace(orig_spec, simulate_fn=lambda config, progress: {"ok": True}),
        )
        retried = client.post(path + "/retry", headers=headers)
        assert retried.status_code == 202
        for _ in range(100):
            if client.get(path, headers=headers).json()["status"] == "completed":
                break
            time.sleep(0.02)
        assert client.get(path, headers=headers).json()["status"] == "completed"
        assert client.delete(path, headers=headers).status_code == 204
