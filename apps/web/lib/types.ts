export type Parameters = { restriction: number; transit_capacity: number; cycling: number; walking: number; fuel_price: number; population: number; road_capacity: number; implementation_days: number };
export type Configuration = { parameters: Parameters; seed: number; days: number; runs: number };
export type Experiment = { id: string; name: string; created_at: string; config: Configuration; status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'; completed: number; error: string | null };
export type Metric = { label: string; unit: string; direction: string };
export type Statistic = { mean: number[]; p05: number[]; p95: number[]; mcse: number[] };
export type Result = { model_version: string; config: Configuration; metrics: Record<string, Metric>; series: { baseline: Record<string, Statistic>; intervention: Record<string, Statistic> }; final_samples: Record<string, Record<string, number>[]>; assumptions: { name: string; formula: string; status: string }[] };
export const defaults: Configuration = { parameters: { restriction: 60, transit_capacity: 450, cycling: 50, walking: 50, fuel_price: 1, population: 1000, road_capacity: 600, implementation_days: 14 }, seed: 42, days: 30, runs: 20 };
