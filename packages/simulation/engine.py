from collections.abc import Callable
from typing import Annotated

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

MODEL_VERSION = "carless-0.1.0"
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]


class Parameters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    restriction: Percent = 60
    transit_capacity: int = Field(default=450, ge=0, le=10000)
    cycling: Percent = 50
    walking: Percent = 50
    fuel_price: float = Field(default=1, ge=0.1, le=5, allow_inf_nan=False)
    population: int = Field(default=1000, ge=0, le=10000)
    road_capacity: int = Field(default=600, ge=0, le=10000)
    implementation_days: int = Field(default=14, ge=1, le=90)


class Configuration(BaseModel):
    model_config = ConfigDict(extra="forbid")
    parameters: Parameters = Field(default_factory=Parameters)
    seed: int = Field(default=42, ge=0, le=2**32 - 1)
    days: int = Field(default=30, ge=1, le=90)
    runs: int = Field(default=20, ge=2, le=200)

    @model_validator(mode="after")
    def budget(self):
        if self.parameters.population * self.days * self.runs > 20_000_000:
            raise ValueError("Local budget exceeded: population × days × runs must be ≤ 20,000,000")
        return self


METRICS = {
    "commute": {"label": "Average commute", "unit": "min", "direction": "lower"},
    "emissions": {"label": "Transport emissions", "unit": "kg / day", "direction": "lower"},
    "congestion": {"label": "Road utilization", "unit": "%", "direction": "lower"},
    "transit_utilization": {"label": "Transit utilization", "unit": "%", "direction": "neutral"},
    "accessibility": {"label": "Trips served", "unit": "%", "direction": "higher"},
    "unmet": {"label": "Unmet trips", "unit": "trips / day", "direction": "lower"},
    "expenditure": {"label": "Travel expenditure", "unit": "credits / day", "direction": "lower"},
    "activity": {"label": "Commercial activity", "unit": "index", "direction": "higher"},
    "car": {"label": "Car trips", "unit": "trips / day", "direction": "neutral"},
    "transit": {"label": "Transit trips", "unit": "trips / day", "direction": "neutral"},
    "cycle": {"label": "Cycling trips", "unit": "trips / day", "direction": "neutral"},
    "walk": {"label": "Walking trips", "unit": "trips / day", "direction": "neutral"},
}

ASSUMPTIONS = [
    {
        "name": "Population",
        "formula": "One synthetic resident = one one-way trip per day",
        "status": "Synthetic",
    },
    {
        "name": "Choice utility",
        "formula": "U = −0.08 × minutes − 0.3 × cost + fixed individual preference",
        "status": "Illustrative assumption",
    },
    {
        "name": "Congestion",
        "formula": "time = free-flow time × (1 + 0.15 × (previous car trips / road capacity)^4)",
        "status": "Illustrative BPR-style assumption",
    },
    {
        "name": "Emissions",
        "formula": "kg = car passenger-km × 0.192 + transit passenger-km × 0.065",
        "status": "Illustrative assumption; factors include assumed occupancy",
    },
    {
        "name": "Transit overflow",
        "formula": "Random allocation up to daily seats; rejected demand is unmet",
        "status": "Illustrative assumption",
    },
    {
        "name": "Activity index",
        "formula": "100 × served fraction × exp(−mean commute / 120)",
        "status": "Illustrative proxy; not economic prediction",
    },
]


class CarlessCity:
    """Vectorized agents. Stateless per-day random streams make replay scheduling-independent."""

    def __init__(self, parameters: Parameters, seed: int, run: int):
        self.parameters = parameters
        self.seed = seed
        self.run = run
        self.day = 0
        self.previous_cars = 0
        self.create_agents()

    def rng(self, process: int, day: int = 0):
        return np.random.default_rng(np.random.SeedSequence([self.seed, self.run, process, day]))

    def create_agents(self):
        rng = self.rng(0)
        n = self.parameters.population
        self.distance = np.clip(rng.lognormal(1.5, 0.65, n), 0.2, 30)
        self.preference = rng.normal(0, 0.7, (n, 4))
        self.car_access = rng.random(n)
        self.cycle_access = rng.random(n)
        self.walk_access = rng.random(n)

    def snapshot(self):
        return {
            "day": self.day,
            "previous_cars": self.previous_cars,
            "seed": self.seed,
            "run": self.run,
            "parameters": self.parameters.model_dump(),
            "model_version": MODEL_VERSION,
        }

    @classmethod
    def restore(cls, state: dict):
        if state["model_version"] != MODEL_VERSION:
            raise ValueError("Unsupported checkpoint version")
        city = cls(Parameters(**state["parameters"]), state["seed"], state["run"])
        city.day, city.previous_cars = state["day"], state["previous_cars"]
        return city

    def step(self):
        p = self.parameters
        day = self.day
        self.day += 1
        if p.population == 0:
            return dict.fromkeys(METRICS, 0.0)
        phase = min(day / p.implementation_days, 1)
        ratio = self.previous_cars / p.road_capacity if p.road_capacity else 0
        congestion = 1 + 0.15 * ratio**4
        distance = self.distance
        times = np.column_stack(
            (
                distance / 30 * 60 * congestion,
                distance / 20 * 60 + 8,
                distance / 14 * 60,
                distance / 4.5 * 60,
            )
        )
        costs = np.column_stack(
            (
                distance * 0.25 * p.fuel_price,
                np.full(p.population, 1.5),
                np.zeros((p.population, 2)),
            )
        )
        available = np.column_stack(
            (
                (self.car_access >= p.restriction / 100 * phase) & (p.road_capacity > 0),
                np.full(p.population, p.transit_capacity > 0),
                (self.cycle_access < p.cycling / 100) & (distance <= 12),
                (self.walk_access < p.walking / 100) & (distance <= 3),
            )
        )
        utility = -0.08 * times - 0.3 * costs + self.preference
        utility = np.where(available, utility, -np.inf)
        feasible = available.any(axis=1)
        # Stable softmax; all-unavailable rows remain zero, never NaN.
        maximum = np.max(utility, axis=1, initial=-np.inf)
        maximum[~feasible] = 0
        weights = np.exp(utility - maximum[:, None])
        denominator = weights.sum(axis=1, keepdims=True)
        probabilities = np.divide(
            weights, denominator, out=np.zeros_like(weights), where=denominator > 0
        )
        draws = self.rng(1, day).random(p.population)
        modes = np.minimum((draws[:, None] > probabilities.cumsum(axis=1)).sum(axis=1), 3)
        modes[~feasible] = -1
        transit = np.flatnonzero(modes == 1)
        if len(transit) > p.transit_capacity:
            rejected = self.rng(2, day).permutation(transit)[p.transit_capacity :]
            modes[rejected] = -1
        counts = [int(np.sum(modes == i)) for i in range(4)]
        served = modes >= 0
        rows = np.flatnonzero(served)
        mean_time = float(np.mean(times[rows, modes[served]])) if len(rows) else 0.0
        emissions = float(distance[modes == 0].sum() * 0.192 + distance[modes == 1].sum() * 0.065)
        self.previous_cars = counts[0]
        return {
            "commute": mean_time,
            "emissions": emissions,
            "congestion": counts[0] / p.road_capacity * 100 if p.road_capacity else 0.0,
            "transit_utilization": counts[1] / p.transit_capacity * 100
            if p.transit_capacity
            else 0.0,
            "accessibility": len(rows) / p.population * 100,
            "unmet": float(p.population - len(rows)),
            "expenditure": float(costs[rows, modes[served]].sum()),
            "activity": float(100 * len(rows) / p.population * np.exp(-mean_time / 120)),
            **dict(zip(("car", "transit", "cycle", "walk"), map(float, counts))),
        }


def aggregate(samples: np.ndarray):
    mean = samples.mean(axis=0)
    return {
        "mean": mean.tolist(),
        "p05": np.percentile(samples, 5, axis=0).tolist(),
        "p95": np.percentile(samples, 95, axis=0).tolist(),
        "mcse": (samples.std(axis=0, ddof=1) / np.sqrt(len(samples))).tolist(),
    }


def simulate(config: Configuration, progress: Callable[[int, int], None] | None = None):
    """Paired baseline/intervention ensembles; baseline differs only in restriction."""
    results = {"baseline": [], "intervention": []}
    for run in range(config.runs):
        for label, restriction in (
            ("baseline", 0),
            ("intervention", config.parameters.restriction),
        ):
            city = CarlessCity(
                config.parameters.model_copy(update={"restriction": restriction}), config.seed, run
            )
            results[label].append([city.step() for _ in range(config.days + 1)])
        if progress:
            progress(run + 1, config.runs)
    summary = {}
    for label, runs in results.items():
        summary[label] = {
            metric: aggregate(np.array([[day[metric] for day in run] for run in runs]))
            for metric in METRICS
        }
    return {
        "model_version": MODEL_VERSION,
        "config": config.model_dump(),
        "metrics": METRICS,
        "series": summary,
        "final_samples": {label: [run[-1] for run in runs] for label, runs in results.items()},
        "assumptions": ASSUMPTIONS,
        "environment": {
            "numpy": np.__version__,
            "backend": "numpy-sequential",
            "sampling": "independent agent behavior; paired common random numbers",
        },
    }
