import { GENERATED_DEFAULTS, type Configuration, type Parameters } from './generated-types';

export type { Configuration, Parameters };

export type ExperimentStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export type Experiment = {
  id: string;
  name: string;
  scenario_id?: string;
  parent_id?: string | null;
  fork_day?: number | null;
  bookmarked?: boolean;
  created_at: string;
  updated_at?: string | null;
  config: Configuration;
  status: ExperimentStatus;
  completed: number;
  error: string | null;
};

export type Metric = { label: string; unit: string; direction: string };
export type Statistic = { mean: number[]; p05: number[]; p95: number[]; mcse: number[] };

export type Assumption = { name: string; formula: string; status: string };

export type DependencyNode = {
  id: string;
  label: string;
  kind: 'parameter' | 'intermediate' | 'outcome';
  unit: string;
  definition: string;
  formula: string;
  status: string;
};

export type DependencyEdge = {
  source: string;
  target: string;
  sign: 'positive' | 'negative' | 'mixed';
  lag_days: number;
  feedback: boolean;
  mechanism: string;
};

export type DependencyGraph = {
  model_version: string;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
};

export type DistrictSummary = {
  id: string;
  name: string;
  kind: string;
  population: number;
  car: number;
  transit: number;
  cycle: number;
  walk: number;
  unmet: number;
  emissions: number;
  commute: number;
  accessibility: number;
  activity: number;
};

export type Result = {
  model_version: string;
  config: Configuration;
  metrics: Record<string, Metric>;
  series: { baseline: Record<string, Statistic>; intervention: Record<string, Statistic> };
  final_samples: Record<string, Record<string, number>[]>;
  assumptions: Assumption[];
  districts?: { baseline: DistrictSummary[][]; intervention: DistrictSummary[][] };
  environment?: { numpy?: string; backend?: string; sampling?: string };
};

export const defaults: Configuration = GENERATED_DEFAULTS;
