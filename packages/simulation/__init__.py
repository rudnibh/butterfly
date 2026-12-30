"""Framework-independent simulation engine, protocol, and scenario registry."""

from packages.simulation.engine import (
    ASSUMPTIONS,
    DEPENDENCIES,
    METRICS,
    MODEL_VERSION,
    CarlessCity,
    Configuration,
    Parameters,
    aggregate,
    simulate,
)
from packages.simulation.protocol import ScenarioEngine, ScenarioSpec
from packages.simulation.registry import SCENARIOS, get_scenario, list_scenarios

__all__ = [
    "ASSUMPTIONS",
    "DEPENDENCIES",
    "METRICS",
    "MODEL_VERSION",
    "SCENARIOS",
    "CarlessCity",
    "Configuration",
    "Parameters",
    "ScenarioEngine",
    "ScenarioSpec",
    "aggregate",
    "get_scenario",
    "list_scenarios",
    "simulate",
]
