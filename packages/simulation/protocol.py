"""Shared simulation interface and schema contracts (framework-independent)."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal, Protocol, runtime_checkable

from pydantic import BaseModel

AssumptionStatus = Literal[
    "User-defined",
    "Synthetic",
    "Literature-derived",
    "Calibrated",
    "Illustrative assumption",
]

MetricDirection = Literal["lower", "higher", "neutral"]


class DependencyNode(BaseModel):
    id: str
    label: str
    kind: Literal["parameter", "intermediate", "outcome"]
    unit: str
    definition: str
    formula: str
    status: str


class DependencyEdge(BaseModel):
    source: str
    target: str
    sign: Literal["positive", "negative", "mixed"]
    lag_days: int = 0
    feedback: bool = False
    mechanism: str


class DependencyGraph(BaseModel):
    model_version: str
    nodes: list[DependencyNode]
    edges: list[DependencyEdge]


@runtime_checkable
class ScenarioEngine(Protocol):
    """Contract every scenario module implements."""

    model_version: str
    day: int
    seed: int
    run: int

    @classmethod
    def validate_parameters(cls, raw: dict[str, Any]) -> BaseModel: ...

    def initialize(self) -> None: ...

    def create_agents(self) -> None: ...

    def apply_intervention(self, overrides: dict[str, Any]) -> None: ...

    def step(self) -> dict[str, float]: ...

    def calculate_metrics(self) -> dict[str, float]: ...

    def snapshot(self) -> dict[str, Any]: ...

    @classmethod
    def restore(cls, state: dict[str, Any]) -> "ScenarioEngine": ...

    @classmethod
    def get_dependencies(cls) -> dict[str, Any]: ...

    @classmethod
    def describe_assumptions(cls) -> list[dict[str, str]]: ...


@dataclass(frozen=True)
class ScenarioSpec:
    id: str
    number: str
    name: str
    tagline: str
    description: str
    model_version: str
    complexity: str
    parameters_model: type[BaseModel]
    configuration_model: type[BaseModel]
    metrics: dict[str, dict[str, str]]
    assumptions: list[dict[str, str]]
    dependencies: dict[str, Any]
    simulate_fn: Callable[..., dict[str, Any]]
    engine_cls: type[Any]

    def metadata(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "number": self.number,
            "name": self.name,
            "tagline": self.tagline,
            "description": self.description,
            "model_version": self.model_version,
            "complexity": self.complexity,
            "defaults": self.parameters_model().model_dump(),
            "parameters": self.parameters_model.model_json_schema(),
            "metrics": self.metrics,
            "assumptions": self.assumptions,
            "dependencies": self.dependencies,
        }
