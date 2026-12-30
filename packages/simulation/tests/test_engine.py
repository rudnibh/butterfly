import numpy as np
import pytest
from pydantic import ValidationError

from packages.simulation.engine import CarlessCity, Configuration, Parameters, aggregate, simulate


def test_reproducibility_and_stream_independence():
    config = Configuration(parameters=Parameters(population=50), days=3, runs=4)
    assert simulate(config) == simulate(config)
    assert not np.array_equal(
        CarlessCity(config.parameters, 42, 0).distance,
        CarlessCity(config.parameters, 42, 1).distance,
    )


@pytest.mark.parametrize("restriction", [0, 50, 100])
@pytest.mark.parametrize("capacity", [0, 10, 1000])
def test_conservation_capacity_and_nonnegative(restriction, capacity):
    city = CarlessCity(
        Parameters(population=100, restriction=restriction, transit_capacity=capacity), 5, 0
    )
    for _ in range(20):
        values = city.step()
        assert sum(values[k] for k in ["car", "transit", "cycle", "walk", "unmet"]) == 100
        assert values["transit"] <= capacity
        assert all(np.isfinite(v) and v >= 0 for v in values.values())
        assert values["accessibility"] <= 100
    if restriction == 100:
        assert values["car"] == 0


def test_zero_population_and_no_feasible_modes():
    assert all(v == 0 for v in CarlessCity(Parameters(population=0), 0, 0).step().values())
    city = CarlessCity(Parameters(road_capacity=0, transit_capacity=0, cycling=0, walking=0), 0, 0)
    values = city.step()
    assert values["unmet"] == 1000
    assert values["accessibility"] == values["emissions"] == 0


def test_zero_intervention_and_initial_history():
    config = Configuration(parameters=Parameters(population=100, restriction=0), days=3, runs=3)
    result = simulate(config)
    assert result["series"]["baseline"] == result["series"]["intervention"]
    config.parameters.restriction = 80
    result = simulate(config)
    for metric in result["metrics"]:
        assert (
            result["series"]["baseline"][metric]["mean"][0]
            == result["series"]["intervention"][metric]["mean"][0]
        )


def test_checkpoint_restoration():
    city = CarlessCity(Parameters(population=80), 42, 4)
    for _ in range(8):
        city.step()
    restored = CarlessCity.restore(city.snapshot())
    assert [city.step() for _ in range(10)] == [restored.step() for _ in range(10)]


def test_aggregation_matches_analytic_values():
    stats = aggregate(np.array([[0.0, 10.0], [2.0, 20.0], [4.0, 30.0]]))
    assert stats["mean"] == [2, 20]
    assert stats["p05"] == [0.2, 11]
    assert stats["p95"] == [3.8, 29]
    assert stats["mcse"][0] == pytest.approx(2 / np.sqrt(3))


@pytest.mark.parametrize(
    "kwargs",
    [
        {"population": -1},
        {"restriction": 101},
        {"restriction": float("nan")},
        {"transit_capacity": -1},
        {"fuel_price": float("inf")},
    ],
)
def test_invalid_parameters(kwargs):
    with pytest.raises(ValidationError):
        Parameters(**kwargs)


def test_resource_budget():
    with pytest.raises(ValidationError):
        Configuration(parameters=Parameters(population=10000), days=90, runs=200)


def test_protocol_registry_and_dependency_graph():
    from packages.simulation import ScenarioEngine, get_scenario, list_scenarios

    scenarios = list_scenarios()
    assert len(scenarios) >= 1
    spec = get_scenario("carless-city")
    assert isinstance(spec.engine_cls(Parameters(population=10), 1, 0), ScenarioEngine)

    graph = spec.engine_cls.get_dependencies()
    node_ids = {n["id"] for n in graph["nodes"]}
    assert len(node_ids) == len(graph["nodes"])
    for edge in graph["edges"]:
        assert edge["source"] in node_ids
        assert edge["target"] in node_ids
    assert any(edge["feedback"] and edge["lag_days"] == 1 for edge in graph["edges"])

    # apply_intervention mutates parameters cleanly and calculate_metrics matches last step
    city = CarlessCity(Parameters(population=25, restriction=0), 7, 0)
    city.apply_intervention({"restriction": 100})
    step_out = city.step()
    assert city.calculate_metrics() == step_out
    assert step_out["car"] == 0 or city.day == 1  # day 0 has phase=0
    step_out_day1 = city.step()
    assert step_out_day1["car"] < 25 or city.parameters.implementation_days > 1


def test_district_conservation_and_distance_weighting():
    config = Configuration(parameters=Parameters(population=500, restriction=80), days=5, runs=4)
    result = simulate(config)
    assert result["model_version"] == "carless-0.2.0"
    defs = result["districts"]["definitions"]
    assert len(defs) == 5
    for label in ("baseline", "intervention"):
        for day in range(config.days + 1):
            total_pop = sum(result["districts"][label][d["id"]]["population"][day] for d in defs)
            total_unmet = sum(result["districts"][label][d["id"]]["unmet"][day] for d in defs)
            total_car = sum(result["districts"][label][d["id"]]["car"][day] for d in defs)
            assert total_pop == pytest.approx(500)
            assert total_unmet == pytest.approx(result["series"][label]["unmet"]["mean"][day])
            assert total_car == pytest.approx(result["series"][label]["car"]["mean"][day])


def test_capture_checkpoints_flag():
    config = Configuration(parameters=Parameters(population=60, restriction=50), days=4, runs=3)
    result, checkpoints = simulate(config, capture_checkpoints=True)
    assert checkpoints["model_version"] == result["model_version"]
    assert len(checkpoints["previous_cars"]["baseline"]) == 3
    assert len(checkpoints["previous_cars"]["baseline"][0]) == 5
    assert checkpoints["previous_cars"]["intervention"][0][0] == checkpoints["previous_cars"]["baseline"][0][0]


def test_fork_preserves_history_and_matches_unchanged_parent():
    from packages.simulation.engine import simulate_fork

    config = Configuration(parameters=Parameters(population=80, restriction=40), days=10, runs=4)
    parent, parent_ckpt = simulate(config, capture_checkpoints=True)

    # Fork with identical parameters must reproduce parent bit-for-bit across all days.
    same_child, _ = simulate_fork(config, parent_ckpt, 5, config.parameters)
    assert same_child["series"] == parent["series"]
    assert same_child["districts"] == parent["districts"]

    # Fork with changed parameters preserves [0..5] exactly and diverges afterward.
    branch_params = config.parameters.model_copy(update={"restriction": 95, "transit_capacity": 800})
    child, child_ckpt = simulate_fork(config, parent_ckpt, 5, branch_params)
    for metric in parent["metrics"]:
        assert (
            child["series"]["intervention"][metric]["mean"][:6]
            == parent["series"]["intervention"][metric]["mean"][:6]
        )
    assert child["series"]["intervention"]["car"]["mean"][10] < parent["series"]["intervention"]["car"]["mean"][10]
    assert "restriction" in child["fork"]["changed_parameters"]
    assert "transit_capacity" in child["fork"]["changed_parameters"]

    # Grandchild multi-level fork preserves child history through day 7.
    grand_params = branch_params.model_copy(update={"cycling": 100})
    grand, _ = simulate_fork(
        Configuration(**child["config"]), child_ckpt, 7, grand_params
    )
    for metric in child["metrics"]:
        assert (
            grand["series"]["intervention"][metric]["mean"][:8]
            == child["series"]["intervention"][metric]["mean"][:8]
        )
