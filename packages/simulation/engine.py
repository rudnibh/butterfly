"""Carless City agent-based reference simulation engine (carless-0.2.0)."""

from collections.abc import Callable
from typing import Annotated, Any

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

MODEL_VERSION = "carless-0.2.0"
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]

DISTRICTS = [
    {
        "id": "civic-core",
        "name": "Civic Core",
        "kind": "Civic & university",
        "description": "Central dense core with shorter average journeys and high transit access.",
    },
    {
        "id": "midtown",
        "name": "Midtown Commercial",
        "kind": "Commercial towers",
        "description": "Office and retail district sensitive to commute duration and trips served.",
    },
    {
        "id": "westside",
        "name": "Westside Commons",
        "kind": "Mixed & parks",
        "description": "Green residential commons positioned along primary cycling corridors.",
    },
    {
        "id": "harbor",
        "name": "Harbor Residential",
        "kind": "Waterfront residential",
        "description": "East-bank neighborhood connected to the core across the river bridge.",
    },
    {
        "id": "north-ridge",
        "name": "North Ridge",
        "kind": "Outer residential",
        "description": "Outer hillside district with longer trips and higher car dependence.",
    },
]

DISTRICT_METRICS = (
    "population",
    "car",
    "transit",
    "cycle",
    "walk",
    "unmet",
    "emissions",
    "commute",
    "accessibility",
    "activity",
)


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
        "name": "Home districts",
        "formula": "Residents assigned deterministically to 5 synthetic districts weighted by trip distance",
        "status": "Synthetic; no geographic road routing",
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

DEPENDENCIES: dict[str, Any] = {
    "model_version": MODEL_VERSION,
    "nodes": [
        {
            "id": "restriction",
            "label": "Private car restriction",
            "kind": "parameter",
            "unit": "%",
            "definition": "Target fraction of synthetic residents restricted from private car use.",
            "formula": "User-configured target in [0, 100]",
            "status": "User-defined",
        },
        {
            "id": "implementation_days",
            "label": "Implementation duration",
            "kind": "parameter",
            "unit": "days",
            "definition": "Days required to linearly phase in car restriction from 0% to target.",
            "formula": "phase(day) = min(day / implementation_days, 1)",
            "status": "User-defined",
        },
        {
            "id": "transit_capacity",
            "label": "Public transit capacity",
            "kind": "parameter",
            "unit": "seats / day",
            "definition": "Hard daily ceiling on public transit passengers.",
            "formula": "admitted_transit ≤ transit_capacity",
            "status": "User-defined",
        },
        {
            "id": "cycling",
            "label": "Cycling infrastructure",
            "kind": "parameter",
            "unit": "%",
            "definition": "Share of residents with safe cycling access for trips ≤ 12 km.",
            "formula": "cycle_access < cycling / 100 ∧ distance ≤ 12",
            "status": "User-defined",
        },
        {
            "id": "walking",
            "label": "Pedestrian infrastructure",
            "kind": "parameter",
            "unit": "%",
            "definition": "Share of residents with safe walking access for trips ≤ 3 km.",
            "formula": "walk_access < walking / 100 ∧ distance ≤ 3",
            "status": "User-defined",
        },
        {
            "id": "fuel_price",
            "label": "Fuel price index",
            "kind": "parameter",
            "unit": "ratio",
            "definition": "Multiplier on per-kilometer car travel cost.",
            "formula": "car_cost = distance × 0.25 × fuel_price",
            "status": "User-defined",
        },
        {
            "id": "road_capacity",
            "label": "Road capacity",
            "kind": "parameter",
            "unit": "trips / day",
            "definition": "Reference car volume before rapid BPR congestion growth.",
            "formula": "ratio = previous_cars / road_capacity",
            "status": "User-defined",
        },
        {
            "id": "effective_restriction",
            "label": "Effective restriction",
            "kind": "intermediate",
            "unit": "%",
            "definition": "Car restriction currently in force on a given simulation day.",
            "formula": "restriction × min(day / implementation_days, 1)",
            "status": "Illustrative assumption",
        },
        {
            "id": "congestion_factor",
            "label": "Congestion multiplier",
            "kind": "intermediate",
            "unit": "ratio",
            "definition": "BPR-style multiplier applied to free-flow car travel time using yesterday's cars.",
            "formula": "1 + 0.15 × (previous_cars / road_capacity)^4",
            "status": "Illustrative BPR-style assumption",
        },
        {
            "id": "car",
            "label": "Car trips",
            "kind": "outcome",
            "unit": "trips / day",
            "definition": "Synthetic residents choosing private car after availability filtering.",
            "formula": "count(mode == car)",
            "status": "Synthetic",
        },
        {
            "id": "transit",
            "label": "Transit trips",
            "kind": "outcome",
            "unit": "trips / day",
            "definition": "Residents admitted to public transit up to daily capacity.",
            "formula": "min(count(mode == transit), transit_capacity)",
            "status": "Synthetic",
        },
        {
            "id": "cycle",
            "label": "Cycling trips",
            "kind": "outcome",
            "unit": "trips / day",
            "definition": "Residents choosing cycling within 12 km.",
            "formula": "count(mode == cycle)",
            "status": "Synthetic",
        },
        {
            "id": "walk",
            "label": "Walking trips",
            "kind": "outcome",
            "unit": "trips / day",
            "definition": "Residents choosing walking within 3 km.",
            "formula": "count(mode == walk)",
            "status": "Synthetic",
        },
        {
            "id": "unmet",
            "label": "Unmet trips",
            "kind": "outcome",
            "unit": "trips / day",
            "definition": "Residents with no feasible mode or rejected by transit capacity.",
            "formula": "population − (car + transit + cycle + walk)",
            "status": "Synthetic",
        },
        {
            "id": "congestion",
            "label": "Road utilization",
            "kind": "outcome",
            "unit": "%",
            "definition": "Current-day car trips relative to road capacity.",
            "formula": "car / road_capacity × 100",
            "status": "Synthetic",
        },
        {
            "id": "transit_utilization",
            "label": "Transit utilization",
            "kind": "outcome",
            "unit": "%",
            "definition": "Admitted transit riders relative to available daily seats.",
            "formula": "transit / transit_capacity × 100",
            "status": "Synthetic",
        },
        {
            "id": "accessibility",
            "label": "Trips served",
            "kind": "outcome",
            "unit": "%",
            "definition": "Share of resident journeys completed across all modes.",
            "formula": "(population − unmet) / population × 100",
            "status": "Synthetic",
        },
        {
            "id": "commute",
            "label": "Average commute",
            "kind": "outcome",
            "unit": "min",
            "definition": "Mean one-way travel time across served trips only.",
            "formula": "mean(time[served])",
            "status": "Illustrative assumption",
        },
        {
            "id": "emissions",
            "label": "Transport emissions",
            "kind": "outcome",
            "unit": "kg / day",
            "definition": "Occupancy-adjusted daily tailpipe emissions proxy across motorized trips.",
            "formula": "car_pkm × 0.192 + transit_pkm × 0.065",
            "status": "Illustrative assumption",
        },
        {
            "id": "expenditure",
            "label": "Travel expenditure",
            "kind": "outcome",
            "unit": "credits / day",
            "definition": "Total monetary travel cost incurred by served residents.",
            "formula": "car_pkm × 0.25 × fuel_price + transit × 1.5",
            "status": "Illustrative assumption",
        },
        {
            "id": "activity",
            "label": "Commercial activity",
            "kind": "outcome",
            "unit": "index",
            "definition": "Bounded access-and-commute proxy; not a revenue forecast.",
            "formula": "100 × served_fraction × exp(−commute / 120)",
            "status": "Illustrative proxy",
        },
    ],
    "edges": [
        {
            "source": "restriction",
            "target": "effective_restriction",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Scales target restriction during rollout.",
        },
        {
            "source": "implementation_days",
            "target": "effective_restriction",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Longer rollout slows daily restriction intensity.",
        },
        {
            "source": "effective_restriction",
            "target": "car",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Removes car access from restricted residents before softmax choice.",
        },
        {
            "source": "fuel_price",
            "target": "car",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Higher fuel price reduces car utility (−0.3 × cost).",
        },
        {
            "source": "fuel_price",
            "target": "expenditure",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Increases per-km cost on remaining car trips.",
        },
        {
            "source": "road_capacity",
            "target": "congestion_factor",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "More capacity lowers the volume-to-capacity ratio.",
        },
        {
            "source": "road_capacity",
            "target": "congestion",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Higher denominator reduces reported road utilization.",
        },
        {
            "source": "car",
            "target": "congestion_factor",
            "sign": "positive",
            "lag_days": 1,
            "feedback": True,
            "mechanism": "Previous day's car volume feeds BPR congestion today.",
        },
        {
            "source": "congestion_factor",
            "target": "car",
            "sign": "negative",
            "lag_days": 0,
            "feedback": True,
            "mechanism": "Slower car travel lowers car utility (balancing loop).",
        },
        {
            "source": "congestion_factor",
            "target": "transit",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Worse car time shifts choice probability toward transit.",
        },
        {
            "source": "congestion_factor",
            "target": "cycle",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Worse car time shifts feasible trips toward cycling.",
        },
        {
            "source": "congestion_factor",
            "target": "walk",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Worse car time shifts short trips toward walking.",
        },
        {
            "source": "congestion_factor",
            "target": "commute",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Raises duration for all remaining car journeys.",
        },
        {
            "source": "cycling",
            "target": "cycle",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Expands fraction of residents eligible to cycle (≤ 12 km).",
        },
        {
            "source": "walking",
            "target": "walk",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Expands fraction of residents eligible to walk (≤ 3 km).",
        },
        {
            "source": "transit_capacity",
            "target": "transit",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Raises ceiling of admitted public transit riders.",
        },
        {
            "source": "transit_capacity",
            "target": "transit_utilization",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Larger seat pool lowers percentage seat occupancy.",
        },
        {
            "source": "car",
            "target": "transit",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Fixed daily trip pool creates mode substitution.",
        },
        {
            "source": "car",
            "target": "congestion",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "More car trips raise road utilization directly.",
        },
        {
            "source": "car",
            "target": "emissions",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Each car passenger-km adds 0.192 kg illustrative CO₂e.",
        },
        {
            "source": "car",
            "target": "expenditure",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Each car passenger-km adds distance × 0.25 × fuel_price.",
        },
        {
            "source": "transit",
            "target": "transit_utilization",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "More riders consume limited daily transit seats.",
        },
        {
            "source": "transit",
            "target": "emissions",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Each transit passenger-km adds 0.065 kg illustrative CO₂e.",
        },
        {
            "source": "transit",
            "target": "expenditure",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Each transit trip costs 1.5 credits.",
        },
        {
            "source": "transit",
            "target": "unmet",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Admitted riders reduce overflow/unmet demand.",
        },
        {
            "source": "car",
            "target": "unmet",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Served car trips reduce unmet journeys.",
        },
        {
            "source": "cycle",
            "target": "unmet",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Served cycling trips reduce unmet journeys.",
        },
        {
            "source": "walk",
            "target": "unmet",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Served walking trips reduce unmet journeys.",
        },
        {
            "source": "unmet",
            "target": "accessibility",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Trips served is the complement of unmet share.",
        },
        {
            "source": "car",
            "target": "commute",
            "sign": "mixed",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Composition shift alters average duration of served trips.",
        },
        {
            "source": "transit",
            "target": "commute",
            "sign": "mixed",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Transit adds an 8-min wait at 20 km/h.",
        },
        {
            "source": "cycle",
            "target": "commute",
            "sign": "mixed",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Cycling moves at 14 km/h on trips ≤ 12 km.",
        },
        {
            "source": "walk",
            "target": "commute",
            "sign": "mixed",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Walking moves at 4.5 km/h on trips ≤ 3 km.",
        },
        {
            "source": "accessibility",
            "target": "activity",
            "sign": "positive",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Higher served fraction lifts the activity proxy linearly.",
        },
        {
            "source": "commute",
            "target": "activity",
            "sign": "negative",
            "lag_days": 0,
            "feedback": False,
            "mechanism": "Longer commutes decay activity via exp(−commute / 120).",
        },
    ],
}


class CarlessCity:
    """Vectorized agents. Stateless per-day random streams make replay scheduling-independent."""

    model_version = MODEL_VERSION

    def __init__(self, parameters: Parameters, seed: int, run: int):
        self.parameters = parameters
        self.seed = seed
        self.run = run
        self.day = 0
        self.previous_cars = 0
        self._last_metrics: dict[str, float] = dict.fromkeys(METRICS, 0.0)
        self._last_districts: dict[str, dict[str, float]] = {}
        self.initialize()

    @classmethod
    def validate_parameters(cls, raw: dict[str, Any]) -> Parameters:
        return Parameters(**raw)

    def initialize(self) -> None:
        self.create_agents()

    def apply_intervention(self, overrides: dict[str, Any]) -> None:
        self.parameters = Parameters(**{**self.parameters.model_dump(), **overrides})

    def calculate_metrics(self) -> dict[str, float]:
        return dict(self._last_metrics)

    @classmethod
    def get_dependencies(cls) -> dict[str, Any]:
        return DEPENDENCIES

    @classmethod
    def describe_assumptions(cls) -> list[dict[str, str]]:
        return ASSUMPTIONS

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
        # Separate stream keeps city-wide draws unchanged from carless-0.1.0.
        if n == 0:
            self.district = np.empty(0, dtype=np.int64)
            return
        d_norm = np.clip((self.distance - 0.2) / 14.0, 0.0, 1.0)
        weights = np.column_stack(
            (
                1.2 - 0.9 * d_norm,  # civic-core: shorter trips
                1.0 - 0.4 * d_norm,  # midtown: short-medium trips
                0.9 - 0.1 * np.abs(d_norm - 0.4),  # westside: medium trips
                0.5 + 0.7 * d_norm,  # harbor: medium-long trips
                0.3 + 1.3 * d_norm,  # north-ridge: longer outer trips
            )
        )
        probs = weights / weights.sum(axis=1, keepdims=True)
        draws = self.rng(3).random(n)
        self.district = np.minimum((draws[:, None] > probs.cumsum(axis=1)).sum(axis=1), 4)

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
        if state["model_version"] not in (MODEL_VERSION, "carless-0.1.0"):
            raise ValueError("Unsupported checkpoint version")
        city = cls(Parameters(**state["parameters"]), state["seed"], state["run"])
        city.day, city.previous_cars = state["day"], state["previous_cars"]
        return city

    def _compute_districts(
        self, modes: np.ndarray, times: np.ndarray
    ) -> dict[str, dict[str, float]]:
        out: dict[str, dict[str, float]] = {}
        for idx, meta in enumerate(DISTRICTS):
            mask = self.district == idx
            pop = int(mask.sum())
            if pop == 0:
                out[meta["id"]] = dict.fromkeys(DISTRICT_METRICS, 0.0)
                continue
            d_modes = modes[mask]
            d_dist = self.distance[mask]
            d_times = times[mask]
            served = d_modes >= 0
            served_rows = np.flatnonzero(served)
            mean_time = (
                float(np.mean(d_times[served_rows, d_modes[served]])) if len(served_rows) else 0.0
            )
            emissions = float(
                d_dist[d_modes == 0].sum() * 0.192 + d_dist[d_modes == 1].sum() * 0.065
            )
            served_count = len(served_rows)
            out[meta["id"]] = {
                "population": float(pop),
                "car": float(np.sum(d_modes == 0)),
                "transit": float(np.sum(d_modes == 1)),
                "cycle": float(np.sum(d_modes == 2)),
                "walk": float(np.sum(d_modes == 3)),
                "unmet": float(pop - served_count),
                "emissions": emissions,
                "commute": mean_time,
                "accessibility": served_count / pop * 100,
                "activity": float(100 * (served_count / pop) * np.exp(-mean_time / 120)),
            }
        return out

    def step_with_districts(self) -> tuple[dict[str, float], dict[str, dict[str, float]]]:
        p = self.parameters
        day = self.day
        self.day += 1
        if p.population == 0:
            self._last_metrics = dict.fromkeys(METRICS, 0.0)
            self._last_districts = {
                meta["id"]: dict.fromkeys(DISTRICT_METRICS, 0.0) for meta in DISTRICTS
            }
            return dict(self._last_metrics), dict(self._last_districts)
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
        self._last_metrics = {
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
        self._last_districts = self._compute_districts(modes, times)
        return dict(self._last_metrics), dict(self._last_districts)

    def step(self):
        metrics, _ = self.step_with_districts()
        return metrics


def aggregate(samples: np.ndarray):
    mean = samples.mean(axis=0)
    return {
        "mean": mean.tolist(),
        "p05": np.percentile(samples, 5, axis=0).tolist(),
        "p95": np.percentile(samples, 95, axis=0).tolist(),
        "mcse": (samples.std(axis=0, ddof=1) / np.sqrt(len(samples))).tolist(),
    }


def simulate(
    config: Configuration,
    progress: Callable[[int, int], None] | None = None,
    *,
    capture_checkpoints: bool = False,
):
    """Paired baseline/intervention ensembles; baseline differs only in restriction."""
    results: dict[str, list[list[dict[str, float]]]] = {"baseline": [], "intervention": []}
    district_runs: dict[str, list[list[dict[str, dict[str, float]]]]] = {
        "baseline": [],
        "intervention": [],
    }
    checkpoint_days: dict[str, list[list[int]]] | None = (
        {"baseline": [], "intervention": []} if capture_checkpoints else None
    )

    for run in range(config.runs):
        for label, restriction in (
            ("baseline", 0),
            ("intervention", config.parameters.restriction),
        ):
            city = CarlessCity(
                config.parameters.model_copy(update={"restriction": restriction}), config.seed, run
            )
            run_metrics = []
            run_districts = []
            run_prev_cars = []
            for _ in range(config.days + 1):
                if checkpoint_days is not None:
                    # Capture state immediately AFTER step d completes (previous_cars for day d+1).
                    m, d = city.step_with_districts()
                    run_prev_cars.append(int(city.previous_cars))
                else:
                    m, d = city.step_with_districts()
                run_metrics.append(m)
                run_districts.append(d)
            results[label].append(run_metrics)
            district_runs[label].append(run_districts)
            if checkpoint_days is not None:
                checkpoint_days[label].append(run_prev_cars)
        if progress:
            progress(run + 1, config.runs)

    summary = {}
    district_summary: dict[str, dict[str, dict[str, list[float]]]] = {}
    for label, runs in results.items():
        summary[label] = {
            metric: aggregate(np.array([[day[metric] for day in run] for run in runs]))
            for metric in METRICS
        }
        d_runs = district_runs[label]
        district_summary[label] = {
            meta["id"]: {
                metric: np.array(
                    [[day[meta["id"]][metric] for day in run] for run in d_runs]
                )
                .mean(axis=0)
                .tolist()
                for metric in DISTRICT_METRICS
            }
            for meta in DISTRICTS
        }

    payload: dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "config": config.model_dump(),
        "metrics": METRICS,
        "series": summary,
        "final_samples": {label: [run[-1] for run in runs] for label, runs in results.items()},
        "districts": {
            "definitions": DISTRICTS,
            "baseline": district_summary["baseline"],
            "intervention": district_summary["intervention"],
        },
        "assumptions": ASSUMPTIONS,
        "environment": {
            "numpy": np.__version__,
            "backend": "numpy-sequential",
            "sampling": "independent agent behavior; paired common random numbers",
        },
    }
    if checkpoint_days is not None:
        return payload, {
            "model_version": MODEL_VERSION,
            "seed": config.seed,
            "runs": config.runs,
            "days": config.days,
            "parameters": config.parameters.model_dump(),
            "schedule": [{"from_day": 0, "parameters": config.parameters.model_dump()}],
            "previous_cars": checkpoint_days,
        }
    return payload


def _parameters_at_day(schedule: list[dict[str, Any]], day: int) -> Parameters:
    chosen = schedule[0]["parameters"]
    for segment in schedule:
        if day >= int(segment["from_day"]):
            chosen = segment["parameters"]
    return Parameters(**chosen)


def simulate_fork(
    parent_config: Configuration,
    parent_checkpoints: dict[str, Any],
    fork_day: int,
    new_parameters: Parameters,
    progress: Callable[[int, int], None] | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Branch a paired ensemble at fork_day, preserving exact multi-level pre-fork history."""
    if fork_day < 0 or fork_day >= parent_config.days:
        raise ValueError(f"fork_day must be between 0 and {parent_config.days - 1}")
    if parent_checkpoints.get("model_version") not in (MODEL_VERSION, "carless-0.1.0"):
        raise ValueError("Unsupported checkpoint version for fork")

    # Child inherits seed, runs, days, and population from parent for exact pre-fork identity.
    if new_parameters.population != parent_config.parameters.population:
        raise ValueError("Forked branch must keep the same resident population as its parent.")

    parent_schedule: list[dict[str, Any]] = parent_checkpoints.get("schedule") or [
        {"from_day": 0, "parameters": parent_config.parameters.model_dump()}
    ]
    child_schedule = [
        seg for seg in parent_schedule if int(seg["from_day"]) <= fork_day
    ] + [{"from_day": fork_day + 1, "parameters": new_parameters.model_dump()}]

    child_config = Configuration(
        parameters=new_parameters,
        seed=parent_config.seed,
        days=parent_config.days,
        runs=parent_config.runs,
    )
    results: dict[str, list[list[dict[str, float]]]] = {"baseline": [], "intervention": []}
    district_runs: dict[str, list[list[dict[str, dict[str, float]]]]] = {
        "baseline": [],
        "intervention": [],
    }
    checkpoint_days: dict[str, list[list[int]]] = {"baseline": [], "intervention": []}

    parent_prev = parent_checkpoints["previous_cars"]
    for run in range(parent_config.runs):
        for label, is_baseline in (("baseline", True), ("intervention", False)):
            day0_params = _parameters_at_day(parent_schedule, 0)
            if is_baseline:
                day0_params = day0_params.model_copy(update={"restriction": 0})
            city = CarlessCity(day0_params, parent_config.seed, run)
            run_metrics = []
            run_districts = []
            run_prev_cars = []
            for d in range(parent_config.days + 1):
                active_params = _parameters_at_day(child_schedule, d)
                if is_baseline:
                    active_params = active_params.model_copy(update={"restriction": 0})
                city.parameters = active_params
                m, dist = city.step_with_districts()
                if d == fork_day:
                    expected_prev = int(parent_prev[label][run][fork_day])
                    if city.previous_cars != expected_prev:
                        raise ValueError(
                            f"Checkpoint mismatch at run {run}, day {fork_day} ({label}): "
                            f"{city.previous_cars} != {expected_prev}"
                        )
                run_metrics.append(m)
                run_districts.append(dist)
                run_prev_cars.append(int(city.previous_cars))

            results[label].append(run_metrics)
            district_runs[label].append(run_districts)
            checkpoint_days[label].append(run_prev_cars)
        if progress:
            progress(run + 1, parent_config.runs)

    summary = {}
    district_summary: dict[str, dict[str, dict[str, list[float]]]] = {}
    for label, runs in results.items():
        summary[label] = {
            metric: aggregate(np.array([[day[metric] for day in run] for run in runs]))
            for metric in METRICS
        }
        d_runs = district_runs[label]
        district_summary[label] = {
            meta["id"]: {
                metric: np.array([[day[meta["id"]][metric] for day in run] for run in d_runs])
                .mean(axis=0)
                .tolist()
                for metric in DISTRICT_METRICS
            }
            for meta in DISTRICTS
        }

    changed = {
        k: {"from": getattr(parent_config.parameters, k), "to": getattr(new_parameters, k)}
        for k in Parameters.model_fields
        if getattr(parent_config.parameters, k) != getattr(new_parameters, k)
    }

    payload: dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "config": child_config.model_dump(),
        "metrics": METRICS,
        "series": summary,
        "final_samples": {label: [run[-1] for run in runs] for label, runs in results.items()},
        "districts": {
            "definitions": DISTRICTS,
            "baseline": district_summary["baseline"],
            "intervention": district_summary["intervention"],
        },
        "fork": {
            "fork_day": fork_day,
            "schedule": child_schedule,
            "changed_parameters": changed,
        },
        "assumptions": ASSUMPTIONS,
        "environment": {
            "numpy": np.__version__,
            "backend": "numpy-sequential",
            "sampling": "branched paired ensemble; exact multi-level pre-fork history preserved",
        },
    }
    return payload, {
        "model_version": MODEL_VERSION,
        "seed": child_config.seed,
        "runs": child_config.runs,
        "days": child_config.days,
        "parameters": child_config.parameters.model_dump(),
        "schedule": child_schedule,
        "previous_cars": checkpoint_days,
    }
