import type { DistrictSummary } from '@/lib/types';

export type QualityPreset = 'high' | 'balanced' | 'low';
export type LightingMood = 'night' | 'dusk' | 'day';
export type CameraPreset = 'overview' | 'isometric' | 'topdown' | 'street' | 'cinematic' | 'district';
export type VisualizationLayer =
  | 'standard'
  | 'traffic'
  | 'emissions'
  | 'accessibility'
  | 'transit'
  | 'activity'
  | 'unmet'
  | 'green';

export interface QualityConfig {
  label: string;
  dpr: [number, number];
  shadows: boolean;
  shadowSize: number;
  maxCars: number;
  maxBuses: number;
  maxPedestrians: number;
  antialias: boolean;
  showTrees: boolean;
}

export const QUALITY_CONFIGS: Record<QualityPreset, QualityConfig> = {
  high: {
    label: 'High',
    dpr: [1, 1.75],
    shadows: true,
    shadowSize: 1024,
    maxCars: 140,
    maxBuses: 16,
    maxPedestrians: 180,
    antialias: true,
    showTrees: true,
  },
  balanced: {
    label: 'Balanced',
    dpr: [1, 1.35],
    shadows: true,
    shadowSize: 512,
    maxCars: 90,
    maxBuses: 12,
    maxPedestrians: 110,
    antialias: true,
    showTrees: true,
  },
  low: {
    label: 'Low',
    dpr: [1, 1],
    shadows: false,
    shadowSize: 256,
    maxCars: 45,
    maxBuses: 8,
    maxPedestrians: 50,
    antialias: false,
    showTrees: true,
  },
};

export const CAMERA_VIEWS: Record<
  Exclude<CameraPreset, 'district'>,
  { position: [number, number, number]; target: [number, number, number] }
> = {
  overview: { position: [15.5, 13.5, 15.5], target: [0, 0.4, 0] },
  isometric: { position: [19, 12.5, 19], target: [0, 0.5, 0] },
  topdown: { position: [0.1, 24, 3.2], target: [0, 0, 0] },
  street: { position: [-6.8, 3.0, 7.6], target: [-0.4, 0.8, -0.8] },
  cinematic: { position: [16.5, 10.5, 14.5], target: [0, 0.8, 0] },
};

export const MOOD_PALETTES: Record<
  LightingMood,
  {
    bg: string;
    fog: string;
    ambient: number;
    hemiSky: string;
    hemiGround: string;
    keyColor: string;
    keyIntensity: number;
    rimColor: string;
    rimIntensity: number;
    baseColor: string;
    roadColor: string;
    waterColor: string;
    windowEmissive: number;
  }
> = {
  night: {
    bg: '#07090f',
    fog: '#07090f',
    ambient: 0.65,
    hemiSky: '#6d7ab8',
    hemiGround: '#1a1f2c',
    keyColor: '#cbd7ff',
    keyIntensity: 1.9,
    rimColor: '#b8a1ff',
    rimIntensity: 38,
    baseColor: '#131b2c',
    roadColor: '#232c3d',
    waterColor: '#2f6582',
    windowEmissive: 0.85,
  },
  dusk: {
    bg: '#10101e',
    fog: '#151426',
    ambient: 0.8,
    hemiSky: '#c7a4c4',
    hemiGround: '#242336',
    keyColor: '#ffd4a3',
    keyIntensity: 2.3,
    rimColor: '#91a7ff',
    rimIntensity: 32,
    baseColor: '#1b2034',
    roadColor: '#2a3044',
    waterColor: '#487996',
    windowEmissive: 0.72,
  },
  day: {
    bg: '#0d1524',
    fog: '#121d30',
    ambient: 1.15,
    hemiSky: '#dbe7ff',
    hemiGround: '#323c4e',
    keyColor: '#f5f8ff',
    keyIntensity: 2.6,
    rimColor: '#82d8f8',
    rimIntensity: 20,
    baseColor: '#243147',
    roadColor: '#364257',
    waterColor: '#58a3c4',
    windowEmissive: 0.25,
  },
};

export function loadQualityPreset(): QualityPreset {
  if (typeof window === 'undefined') return 'balanced';
  const stored = window.localStorage.getItem('butterfly-quality');
  if (stored === 'high' || stored === 'balanced' || stored === 'low') return stored;
  return 'balanced';
}

export function saveQualityPreset(preset: QualityPreset): void {
  if (typeof window !== 'undefined') window.localStorage.setItem('butterfly-quality', preset);
}

export function loadLightingMood(): LightingMood {
  if (typeof window === 'undefined') return 'night';
  const stored = window.localStorage.getItem('butterfly-mood');
  if (stored === 'night' || stored === 'dusk' || stored === 'day') return stored;
  return 'night';
}

export function saveLightingMood(mood: LightingMood): void {
  if (typeof window !== 'undefined') window.localStorage.setItem('butterfly-mood', mood);
}

function lerpHex(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const bl = Math.round(ab + (bb - ab) * clamped);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export function colorForLayer(
  layer: VisualizationLayer,
  districtStats: Partial<DistrictSummary> | undefined,
  fallbackColor: string,
  cityTrafficShare: number,
  cityActivity: number,
): string {
  if (layer === 'standard') return fallbackColor;
  if (layer === 'green') return lerpHex('#3d5a58', '#7de8c2', 0.45);
  if (layer === 'traffic') {
    const share = districtStats && districtStats.population
      ? districtStats.car! / districtStats.population
      : cityTrafficShare;
    return share < 0.35
      ? lerpHex('#7de8c2', '#f7ce83', share / 0.35)
      : lerpHex('#f7ce83', '#ff939f', (share - 0.35) / 0.45);
  }
  if (layer === 'emissions') {
    const perCapita = districtStats && districtStats.population
      ? districtStats.emissions! / districtStats.population
      : cityTrafficShare * 1.4;
    const t = Math.min(1, perCapita / 1.4);
    return t < 0.45
      ? lerpHex('#7de8c2', '#f7ce83', t / 0.45)
      : lerpHex('#f7ce83', '#ff939f', (t - 0.45) / 0.55);
  }
  if (layer === 'accessibility') {
    const pct = districtStats?.accessibility ?? 90;
    return lerpHex('#ff939f', '#7de8c2', Math.max(0, Math.min(1, (pct - 40) / 60)));
  }
  if (layer === 'transit') {
    const share = districtStats && districtStats.population
      ? districtStats.transit! / districtStats.population
      : 0.3;
    return lerpHex('#34425c', '#82d8f8', Math.min(1, share / 0.65));
  }
  if (layer === 'activity') {
    const score = districtStats?.activity ?? cityActivity;
    return lerpHex('#3e4663', '#b8a1ff', Math.min(1, Math.max(0, (score - 45) / 50)));
  }
  if (layer === 'unmet') {
    const unmetShare = districtStats && districtStats.population
      ? districtStats.unmet! / districtStats.population
      : 0;
    return lerpHex('#415269', '#ff939f', Math.min(1, unmetShare / 0.4));
  }
  return fallbackColor;
}
