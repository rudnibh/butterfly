"""Registry of implemented simulation scenarios."""

from packages.simulation.engine import (
    ASSUMPTIONS,
    DEPENDENCIES,
    METRICS,
    MODEL_VERSION,
    CarlessCity,
    Configuration,
    Parameters,
    simulate,
)
from packages.simulation.protocol import ScenarioSpec

SCENARIOS: dict[str, ScenarioSpec] = {
    "carless-city": ScenarioSpec(
        id="carless-city",
        number="01",
        name="The Carless City",
        tagline="Trade private cars for public space.",
        description=(
            "Explore how phased private-vehicle restrictions, limited transit capacity, "
            "active mobility access, and lagged congestion reshape a synthetic city's daily journeys."
        ),
        model_version=MODEL_VERSION,
        complexity="Agent-based · Delayed feedback",
        parameters_model=Parameters,
        configuration_model=Configuration,
        metrics=METRICS,
        assumptions=ASSUMPTIONS,
        dependencies=DEPENDENCIES,
        simulate_fn=simulate,
        engine_cls=CarlessCity,
    ),
}


def list_scenarios() -> list[dict]:
    return [spec.metadata() for spec in SCENARIOS.values()]


def get_scenario(scenario_id: str) -> ScenarioSpec:
    if scenario_id not in SCENARIOS:
        raise KeyError(scenario_id)
    return SCENARIOS[scenario_id]
