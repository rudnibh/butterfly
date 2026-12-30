import type { Parameters } from '@/lib/types';
import type { CameraPreset, LightingMood, VisualizationLayer } from '@/components/city/quality';

export interface ControlSpec {
  key: keyof Parameters;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  help: string;
  influence: string;
}

export const CONTROLS: ControlSpec[] = [
  {
    key: 'restriction',
    label: 'Private car restriction',
    min: 0,
    max: 100,
    step: 5,
    unit: '%',
    help: 'Share of residents losing access to private cars, phased in over the implementation period.',
    influence: 'Directly lowers car availability and shifts demand to other modes.',
  },
  {
    key: 'transit_capacity',
    label: 'Public transit capacity',
    min: 0,
    max: 10000,
    step: 50,
    unit: 'seats/day',
    help: 'Maximum daily transit trips. Excess passengers become unmet demand.',
    influence: 'Raises admission ceiling; overflow becomes unmet trips.',
  },
  {
    key: 'cycling',
    label: 'Cycling infrastructure',
    min: 0,
    max: 100,
    step: 5,
    unit: '%',
    help: 'Share of residents with cycling access. Journeys longer than 12 km are excluded.',
    influence: 'Expands zero-emission trips for distances ≤ 12 km.',
  },
  {
    key: 'walking',
    label: 'Pedestrian infrastructure',
    min: 0,
    max: 100,
    step: 5,
    unit: '%',
    help: 'Share with safe walking access for trips up to 3 km.',
    influence: 'Expands zero-emission trips for distances ≤ 3 km.',
  },
];

export const LAYER_OPTIONS: { id: VisualizationLayer; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  { id: 'traffic', label: 'Traffic density' },
  { id: 'emissions', label: 'Emissions' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'transit', label: 'Public transit' },
  { id: 'activity', label: 'Activity' },
  { id: 'unmet', label: 'Unmet demand' },
  { id: 'green', label: 'Green corridors' },
];

export const CAMERA_OPTIONS: { id: Exclude<CameraPreset, 'district'>; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'isometric', label: 'Isometric' },
  { id: 'topdown', label: 'Top-down' },
  { id: 'street', label: 'Street' },
  { id: 'cinematic', label: 'Orbit' },
];

export const MOOD_OPTIONS: { id: LightingMood; label: string }[] = [
  { id: 'night', label: 'Night' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'day', label: 'Day' },
];

export const HEADLINE_METRICS = ['commute', 'emissions', 'accessibility', 'unmet', 'activity'] as const;

export const FALLBACK_LABELS: Record<string, string> = {
  emissions: 'Transport emissions',
  commute: 'Average commute',
  unmet: 'Unmet trips',
  accessibility: 'Trips served',
  activity: 'Commercial activity',
};

export const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
