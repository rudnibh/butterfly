'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  CircleHelp,
  Copy,
  Download,
  Ghost,
  GitBranch,
  GitFork,
  Layers,
  Map,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  SunMoon,
  Waypoints,
  X,
} from 'lucide-react';
import { Nav, Butterfly } from '@/components/brand';
import { Chart } from '@/components/chart';
import type { DistrictId } from '@/components/city/procedural';
import {
  loadLightingMood,
  loadQualityPreset,
  saveLightingMood,
  saveQualityPreset,
  type CameraPreset,
  type LightingMood,
  type QualityPreset,
  type VisualizationLayer,
} from '@/components/city/quality';
import { api, download } from '@/lib/api';
import {
  defaults,
  type Configuration,
  type DistrictSummary,
  type Experiment,
  type Parameters,
  type Result,
} from '@/lib/types';
import heroData from '@/data/hero-demos.json';
import {
  CAMERA_OPTIONS,
  CONTROLS,
  FALLBACK_LABELS,
  fmt,
  HEADLINE_METRICS,
  LAYER_OPTIONS,
  MOOD_OPTIONS,
} from './constants';
import { DistrictCard } from './district-card';
import { ForkModal } from './fork-modal';
import { LoadingStage } from './loading-stage';
import { Sparkline } from './metric-sparkline';

const City = dynamic(() => import('@/components/city'), { ssr: false });

export default function Studio() {
  const router = useRouter();
  const [config, setConfig] = useState<Configuration>(structuredClone(defaults));
  const [job, setJob] = useState<Experiment | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [map, setMap] = useState(false);
  const [layer, setLayer] = useState<VisualizationLayer>('standard');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [resetNonce, setResetNonce] = useState(0);
  const [mood, setMood] = useState<LightingMood>('night');
  const [quality, setQuality] = useState<QualityPreset>('balanced');
  const [fps, setFps] = useState<number | null>(null);
  const [ghostMode, setGhostMode] = useState(false);
  const [ghostOpacity, setGhostOpacity] = useState(0.35);
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobileSheet, setMobileSheet] = useState<'none' | 'controls' | 'outcomes'>('none');
  const [expandedMetric, setExpandedMetric] = useState<string | null>(null);
  const [forkOpen, setForkOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState('emissions');
  const loading = useRef(false);

  const busy = pending || job?.status === 'running' || job?.status === 'queued';
  const horizon = result?.config.days ?? config.days;

  useEffect(() => {
    setQuality(loadQualityPreset());
    setMood(loadLightingMood());
  }, []);

  const load = useCallback(async (id: string) => {
    const record = await api<Experiment>(`/experiments/${id}`);
    setJob(record);
    if (record.status === 'completed') {
      const data = await api<Result>(`/experiments/${id}/results`);
      setResult(data);
      setConfig(data.config);
      setDay(data.config.days);
    } else if (record.status === 'failed') {
      setError(record.error || 'Experiment failed.');
    }
    return record;
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const presetId = params.get('preset');
    if (id) {
      loading.current = true;
      load(id)
        .catch((e) => setError((e as Error).message))
        .finally(() => {
          loading.current = false;
        });
    } else if (presetId) {
      const match = heroData.demos.find((d) => d.id === presetId);
      if (match) setConfig(structuredClone(match.config));
    }
  }, [load]);

  useEffect(() => {
    if (!job || !['running', 'queued'].includes(job.status)) return;
    const timer = setInterval(async () => {
      if (loading.current) return;
      loading.current = true;
      try {
        await load(job.id);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        loading.current = false;
      }
    }, 650);
    return () => clearInterval(timer);
  }, [job, load]);

  useEffect(() => {
    if (!playing || !result) return;
    const timer = setInterval(() => {
      setDay((d) => {
        if (d >= horizon) {
          setPlaying(false);
          return d;
        }
        return d + 1;
      });
    }, 800 / speed);
    return () => clearInterval(timer);
  }, [playing, horizon, speed, result]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input,select,textarea,button,a,[contenteditable]')) return;
      if (event.code === 'Space' && result) {
        event.preventDefault();
        setPlaying((p) => !p);
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        setDay((d) => Math.max(0, d - 1));
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        setDay((d) => Math.min(horizon, d + 1));
      } else if (event.key.toLowerCase() === 'm') {
        setMap((m) => !m);
      } else if (event.key.toLowerCase() === 'r') {
        setCameraPreset('overview');
        setResetNonce((n) => n + 1);
      } else if (event.key.toLowerCase() === 'f' && result && job?.status === 'completed') {
        setPlaying(false);
        setForkOpen(true);
      } else if (event.key.toLowerCase() === 'c' && job?.id) {
        router.push(`/compare?left=${job.id}`);
      } else if (event.key.toLowerCase() === 'g' && job?.id) {
        router.push(`/causality/${job.id}`);
      } else if (event.key === 'Escape') {
        setExpandedMetric(null);
        setSelectedDistrict(null);
        setMobileSheet('none');
        setEditingName(false);
        setForkOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [result, horizon, job, router]);

  const update = (key: keyof Parameters, value: number) =>
    setConfig((c) => ({ ...c, parameters: { ...c.parameters, [key]: value } }));

  async function run() {
    setPending(true);
    setError('');
    setPlaying(false);
    setMobileSheet('none');
    try {
      const created = await api<Experiment>('/experiments', {
        method: 'POST',
        body: JSON.stringify({ name: job?.name || 'The Carless City', config }),
      });
      setResult(null);
      setDay(0);
      setJob(created);
      window.history.replaceState(null, '', `/simulator?id=${created.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function cancel() {
    if (!job) return;
    try {
      setJob(await api<Experiment>(`/experiments/${job.id}/cancel`, { method: 'POST' }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function retry() {
    if (!job) return;
    setError('');
    try {
      const restarted = await api<Experiment>(`/experiments/${job.id}/retry`, { method: 'POST' });
      setResult(null);
      setDay(0);
      setJob(restarted);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function duplicate() {
    if (!job) return;
    setError('');
    try {
      const copy = await api<Experiment>(`/experiments/${job.id}/duplicate`, { method: 'POST' });
      setResult(null);
      setDay(0);
      setJob(copy);
      window.history.replaceState(null, '', `/simulator?id=${copy.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function saveRename() {
    if (!job) return;
    const cleaned = draftName.trim();
    if (!cleaned) return;
    try {
      setJob(
        await api<Experiment>(`/experiments/${job.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: cleaned }),
        }),
      );
      setEditingName(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function csv() {
    if (!result) return;
    const names = Object.keys(result.metrics);
    const rows = ['day,reality,metric,unit,mean,p05,p95,mcse'];
    for (let d = 0; d <= result.config.days; d++) {
      for (const reality of ['baseline', 'intervention'] as const) {
        for (const name of names) {
          const s = result.series[reality][name];
          rows.push(
            [d, reality, name, result.metrics[name].unit, s.mean[d], s.p05[d], s.p95[d], s.mcse[d]].join(','),
          );
        }
      }
    }
    download('butterfly-results.csv', rows.join('\n'), 'text/csv');
  }

  const values = result?.series.intervention;
  const dirty = !!result && JSON.stringify(config) !== JSON.stringify(result.config);

  const districtSnapshot = useMemo<Record<string, Partial<DistrictSummary>> | undefined>(() => {
    if (!result?.districts?.intervention) return undefined;
    const raw = result.districts.intervention as unknown as Record<string, Record<string, number[]>>;
    const snap: Record<string, Partial<DistrictSummary>> = {};
    for (const [id, metrics] of Object.entries(raw)) {
      snap[id] = Object.fromEntries(
        Object.entries(metrics).map(([k, arr]) => [k, arr[day] ?? 0]),
      ) as Partial<DistrictSummary>;
    }
    return snap;
  }, [result, day]);

  const pop = Math.max(result?.config.parameters.population ?? 1, 1);
  const carShare = values ? values.car.mean[day] / pop : 0;
  const transitShare = values ? values.transit.mean[day] / pop : 0;
  const activeShare = values ? (values.cycle.mean[day] + values.walk.mean[day]) / pop : 0;
  const baselineCarShare = result ? result.series.baseline.car.mean[day] / pop : null;

  const workspaceClass = [
    'workspace',
    !leftOpen ? 'is-left-collapsed' : '',
    !rightOpen ? 'is-right-collapsed' : '',
    mobileSheet === 'controls' ? 'sheet-controls-open' : '',
    mobileSheet === 'outcomes' ? 'sheet-outcomes-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="studio-shell">
      <Nav active="simulator" />

      <div className="workspace-heading">
        <div>
          <Link href="/explore" className="eyebrow">
            EXPERIMENT LAB / TRANSPORT SYSTEMS
          </Link>
          <div className="title-row">
            {editingName && job ? (
              <form
                className="rename-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRename();
                }}
              >
                <input
                  aria-label="Experiment name"
                  value={draftName}
                  maxLength={100}
                  autoFocus
                  onChange={(e) => setDraftName(e.target.value)}
                />
                <button type="submit" className="icon-button" aria-label="Save experiment name">
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Cancel rename"
                  onClick={() => setEditingName(false)}
                >
                  <X size={14} />
                </button>
              </form>
            ) : (
              <h1>
                {job?.name ?? 'The Carless City'} <span>01</span>
                {job && (
                  <button
                    type="button"
                    className="icon-button inline-edit"
                    aria-label="Rename experiment"
                    onClick={() => {
                      setDraftName(job.name);
                      setEditingName(true);
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                )}
              </h1>
            )}
          </div>
        </div>

        <div className="workspace-actions">
          <span className={`status status-${job?.status ?? 'ready'}`}>
            {busy ? 'COMPUTING' : job?.status === 'failed' ? 'FAILED' : job?.status === 'cancelled' ? 'CANCELLED' : result ? 'SAVED LOCALLY' : 'READY TO EXPLORE'}
          </span>
          {(job?.status === 'failed' || job?.status === 'cancelled') && (
            <button type="button" className="button subtle" onClick={retry}>
              <RotateCw size={15} /> Retry
            </button>
          )}
          {job && !busy && (
            <button
              type="button"
              className="icon-button"
              title="Duplicate and rerun"
              aria-label="Duplicate and rerun"
              onClick={duplicate}
            >
              <Copy size={15} />
            </button>
          )}
          {job && result && (
            <>
              <Link
                href={`/timeline/${job.id}`}
                className="icon-button"
                title="Branch timeline tree"
                aria-label="Open timeline tree"
              >
                <GitBranch size={15} />
              </Link>
              <Link
                href={`/causality/${job.id}`}
                className="icon-button"
                title="Ripple causal graph (G)"
                aria-label="Open causal graph"
              >
                <Waypoints size={15} />
              </Link>
              <button
                type="button"
                className="button subtle"
                onClick={() => {
                  setPlaying(false);
                  setForkOpen(true);
                }}
              >
                <GitFork size={15} /> Fork timeline
              </button>
            </>
          )}
          <button type="button" className="button subtle" disabled={!result} onClick={csv}>
            <Download size={15} /> Export CSV
          </button>
          <button
            type="button"
            className="icon-button"
            title="Export reproducibility package"
            aria-label="Export reproducibility package"
            disabled={!result}
            onClick={() => download('butterfly-experiment.json', JSON.stringify(result, null, 2))}
          >
            <Download size={17} />
          </button>
        </div>
      </div>

      {/* Mobile drawer triggers */}
      <div className="mobile-panel-bar">
        <button
          type="button"
          className={mobileSheet === 'controls' ? 'button primary' : 'button subtle'}
          onClick={() => setMobileSheet((s) => (s === 'controls' ? 'none' : 'controls'))}
        >
          <SlidersHorizontal size={15} /> Controls
        </button>
        <button
          type="button"
          className={mobileSheet === 'outcomes' ? 'button primary' : 'button subtle'}
          onClick={() => setMobileSheet((s) => (s === 'outcomes' ? 'none' : 'outcomes'))}
        >
          <Maximize2 size={15} /> Outcomes
        </button>
      </div>

      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            Dismiss
          </button>
        </div>
      )}

      <main className={workspaceClass}>
        {/* LEFT — INTERVENTION STUDIO */}
        <aside className="intervention-panel" aria-label="Intervention studio">
          <div className="panel-heading">
            <SlidersHorizontal size={16} />
            <h2>Intervention studio</h2>
            <button
              type="button"
              className="icon-button"
              title="Reset defaults"
              aria-label="Reset defaults"
              disabled={busy}
              onClick={() => setConfig(structuredClone(defaults))}
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              className="icon-button desktop-only"
              title="Collapse controls"
              aria-label="Collapse controls"
              onClick={() => setLeftOpen(false)}
            >
              <PanelLeftClose size={15} />
            </button>
            <button
              type="button"
              className="icon-button mobile-only"
              aria-label="Close controls drawer"
              onClick={() => setMobileSheet('none')}
            >
              <X size={15} />
            </button>
          </div>
          <p className="panel-intro">What if the streets belonged to people again?</p>

          <fieldset disabled={busy} className="controls">
            {CONTROLS.map((c) => {
              const val = config.parameters[c.key];
              const pct = ((val - c.min) / (c.max - c.min)) * 100;
              const baseVal = defaults.parameters[c.key];
              const diff = val - baseVal;
              return (
                <div className="control" key={c.key}>
                  <div className="control-label">
                    <label htmlFor={c.key}>{c.label}</label>
                    <span title={`${c.help} ${c.influence}`}>
                      <CircleHelp size={13} />
                    </span>
                  </div>
                  <div className="control-value">
                    <input
                      aria-label={`${c.label} value`}
                      type="number"
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      value={val}
                      onChange={(e) => update(c.key, Number(e.target.value))}
                    />
                    <span>{c.unit}</span>
                    {diff !== 0 && (
                      <em className="param-delta">
                        {diff > 0 ? `+${diff}` : diff}
                      </em>
                    )}
                  </div>
                  <input
                    id={c.key}
                    type="range"
                    min={c.min}
                    max={c.max}
                    step={c.step}
                    value={val}
                    style={{
                      background: `linear-gradient(to right, #b8a1ff 0%, #91a7ff ${pct}%, #ffffff1a ${pct}%)`,
                    }}
                    onChange={(e) => update(c.key, Number(e.target.value))}
                    aria-describedby={`${c.key}-note`}
                  />
                  <div className="range-labels">
                    <span>{c.min}</span>
                    <span>default {baseVal}</span>
                    <span>{c.max}</span>
                  </div>
                  <p id={`${c.key}-note`} className="parameter-note">
                    {c.key === 'restriction'
                      ? 'Baseline: 0% restriction'
                      : 'Held equal in paired baseline'}{' '}
                    · Illustrative assumption
                  </p>
                </div>
              );
            })}

            <details className="advanced">
              <summary>Advanced assumptions & execution</summary>
              {(
                [
                  { key: 'population', label: 'Residents', min: 0, max: 10000 },
                  { key: 'road_capacity', label: 'Road capacity (trips/day)', min: 0, max: 10000 },
                  { key: 'implementation_days', label: 'Implementation days', min: 1, max: 90 },
                  { key: 'fuel_price', label: 'Fuel price index', min: 0.1, max: 5 },
                ] as const
              ).map((c) => (
                <label key={c.key}>
                  {c.label}
                  <input
                    type="number"
                    min={c.min}
                    max={c.max}
                    step={c.key === 'fuel_price' ? 0.1 : 1}
                    value={config.parameters[c.key]}
                    onChange={(e) => update(c.key, Number(e.target.value))}
                  />
                </label>
              ))}
              {(['seed', 'days', 'runs'] as const).map((k) => (
                <label key={k}>
                  {k}
                  <input
                    type="number"
                    value={config[k]}
                    min={k === 'seed' ? 0 : k === 'runs' ? 2 : 1}
                    max={k === 'seed' ? 4294967295 : k === 'runs' ? 200 : 90}
                    onChange={(e) => setConfig((c) => ({ ...c, [k]: Number(e.target.value) }))}
                  />
                </label>
              ))}
            </details>
          </fieldset>

          <div className="run-section">
            <div className="run-meta">
              <span>{config.runs} paired runs</span>
              <span>{config.days} days</span>
              <span>seed {config.seed}</span>
            </div>
            <button type="button" className="button primary run-button" disabled={busy} onClick={run}>
              <Butterfly size={20} animate={busy} />
              {busy ? `Sampling futures · ${job?.completed ?? 0}/${config.runs}` : 'Run simulation'}
            </button>
            {busy && (
              <>
                <progress value={job?.completed ?? 0} max={config.runs} />
                <button type="button" className="text-link" onClick={cancel}>
                  Cancel experiment
                </button>
              </>
            )}
            <p className="parameter-note">
              {dirty
                ? 'Parameters changed. Run again to update outcomes.'
                : 'Hypothetical experiment · all coefficients illustrative'}
            </p>
          </div>
        </aside>

        {/* CENTER — INTERACTIVE 3D WORLD */}
        <section className="world-panel" aria-label="City visualization">
          <div className="scene-toolbar">
            <div className="scene-toolbar-left">
              {!leftOpen && (
                <button
                  type="button"
                  className="icon-button desktop-only"
                  aria-label="Expand controls"
                  onClick={() => setLeftOpen(true)}
                >
                  <PanelLeftOpen size={15} />
                </button>
              )}
              <span className="eyebrow">
                SYNTHETIC CITY / {cameraPreset.toUpperCase()}
                {fps !== null && !map ? ` · ${fps} FPS` : ''}
              </span>
            </div>
            <div className="scene-controls">
              <select
                aria-label="Visualization layer"
                value={layer}
                onChange={(e) => setLayer(e.target.value as VisualizationLayer)}
              >
                {LAYER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Camera preset"
                value={cameraPreset === 'district' ? 'overview' : cameraPreset}
                onChange={(e) => setCameraPreset(e.target.value as CameraPreset)}
              >
                {CAMERA_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="icon-button"
                aria-label="Cycle lighting mood"
                title={`Lighting: ${mood}`}
                onClick={() => {
                  const idx = MOOD_OPTIONS.findIndex((m) => m.id === mood);
                  const next = MOOD_OPTIONS[(idx + 1) % MOOD_OPTIONS.length].id;
                  setMood(next);
                  saveLightingMood(next);
                }}
              >
                <SunMoon size={15} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Toggle Ghost City baseline traffic"
                title="Ghost City baseline traffic overlay"
                aria-pressed={ghostMode}
                disabled={!result}
                onClick={() => setGhostMode((g) => !g)}
              >
                <Ghost size={15} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Toggle 2D map"
                title="Toggle 2D map (M)"
                aria-pressed={map}
                onClick={() => setMap((m) => !m)}
              >
                <Map size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Toggle road emphasis"
                title="Toggle traffic emphasis"
                aria-pressed={layer === 'traffic'}
                onClick={() => setLayer((l) => (l === 'standard' ? 'traffic' : 'standard'))}
              >
                <Layers size={16} />
              </button>
              <select
                aria-label="Graphics quality"
                value={quality}
                onChange={(e) => {
                  const next = e.target.value as QualityPreset;
                  setQuality(next);
                  saveQualityPreset(next);
                }}
              >
                <option value="high">High</option>
                <option value="balanced">Balanced</option>
                <option value="low">Low</option>
              </select>
              {!rightOpen && (
                <button
                  type="button"
                  className="icon-button desktop-only"
                  aria-label="Expand outcomes"
                  onClick={() => setRightOpen(true)}
                >
                  <PanelRightOpen size={15} />
                </button>
              )}
            </div>
          </div>

          {ghostMode && result && (
            <div className="ghost-bar">
              <span>Ghost City: coral markers show baseline (0% restriction) car volume</span>
              <input
                aria-label="Ghost City opacity"
                type="range"
                min="0.1"
                max="0.85"
                step="0.05"
                value={ghostOpacity}
                onChange={(e) => setGhostOpacity(Number(e.target.value))}
              />
            </div>
          )}

          <div className="city-canvas">
            <City
              traffic={carShare}
              transitShare={transitShare}
              activeShare={activeShare}
              activity={values?.activity.mean[day] ?? 0}
              ghostTraffic={ghostMode ? baselineCarShare : null}
              ghostOpacity={ghostOpacity}
              running={playing}
              map={map}
              layer={layer}
              mood={mood}
              quality={quality}
              cameraPreset={cameraPreset}
              resetNonce={resetNonce}
              selectedDistrict={selectedDistrict}
              onSelectDistrict={(id) => setSelectedDistrict(id)}
              districtSnapshot={districtSnapshot}
              onFpsSample={setFps}
            />
            {busy && (
              <LoadingStage
                status={job?.status ?? 'queued'}
                completed={job?.completed ?? 0}
                total={config.runs}
                onCancel={cancel}
              />
            )}
            {selectedDistrict && (
              <DistrictCard
                districtId={selectedDistrict}
                stats={districtSnapshot?.[selectedDistrict]}
                hasEngineData={Boolean(districtSnapshot)}
                day={day}
                onClose={() => setSelectedDistrict(null)}
                onFocus={() => setCameraPreset('district')}
              />
            )}
          </div>

          <div className="scene-caption">
            <span className="crosshair">+</span>
            <span>
              {result
                ? 'Click any district to inspect computed metrics · representative traffic reflects car/transit/active shares'
                : 'Your city is ready. Introduce a change and run a simulation.'}
              <small>
                Illustrative geometry · drag to orbit · scroll to zoom · R reset · M 2D map
              </small>
            </span>
          </div>

          <div className="chart-panel">
            <div className="chart-heading">
              <label htmlFor="chart-metric">Outcome trajectory</label>
              <div className="chart-heading-actions">
                <select
                  id="chart-metric"
                  value={selectedMetric}
                  onChange={(e) => setSelectedMetric(e.target.value)}
                >
                  {HEADLINE_METRICS.map((k) => (
                    <option key={k} value={k}>
                      {result?.metrics[k].label ?? FALLBACK_LABELS[k]}
                    </option>
                  ))}
                </select>
                {result && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Expand trajectory chart"
                    onClick={() => setExpandedMetric(selectedMetric)}
                  >
                    <Maximize2 size={14} />
                  </button>
                )}
              </div>
            </div>
            {result ? (
              <>
                <Chart
                  actual={result.series.intervention[selectedMetric]}
                  baseline={result.series.baseline[selectedMetric]}
                  day={day}
                />
                <div className="chart-legend">
                  <span>━━ Intervention</span>
                  <span>┄┄ Baseline</span>
                  <span>Band: 5th–95th percentile</span>
                </div>
                <details className="data-table">
                  <summary>View daily data</summary>
                  <div>
                    <table>
                      <thead>
                        <tr>
                          <th>Day</th>
                          <th>Baseline</th>
                          <th>Intervention</th>
                          <th>P05–P95</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.series.intervention[selectedMetric].mean.map((v, i) => (
                          <tr key={i}>
                            <td>{i}</td>
                            <td>{fmt(result.series.baseline[selectedMetric].mean[i])}</td>
                            <td>{fmt(v)}</td>
                            <td>
                              {fmt(result.series.intervention[selectedMetric].p05[i])}–
                              {fmt(result.series.intervention[selectedMetric].p95[i])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <div className="chart-empty">
                <span>No futures sampled yet</span>
                <small>Your computed trajectory will appear here.</small>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT — LIVE OUTCOMES */}
        <aside className="outcomes-panel" aria-label="Simulated outcomes">
          <div className="panel-heading">
            <span className="live-dot" />
            <h2>Simulated outcomes</h2>
            <button
              type="button"
              className="icon-button desktop-only"
              title="Collapse outcomes"
              aria-label="Collapse outcomes"
              onClick={() => setRightOpen(false)}
            >
              <PanelRightClose size={15} />
            </button>
            <button
              type="button"
              className="icon-button mobile-only"
              aria-label="Close outcomes drawer"
              onClick={() => setMobileSheet('none')}
            >
              <X size={15} />
            </button>
          </div>
          <p className="outcomes-subtitle">
            {result ? `DAY ${day} · ${result.config.runs} SAMPLED FUTURES` : 'AWAITING YOUR FIRST EXPERIMENT'}
          </p>
          {HEADLINE_METRICS.map((key) => {
            const metric = result?.metrics[key];
            const stat = values?.[key];
            const val = stat?.mean[day];
            const baseline = result?.series.baseline[key].mean[day];
            const delta = val !== undefined && baseline !== undefined ? val - baseline : null;
            const favorable =
              delta !== null && metric && (metric.direction === 'lower' ? delta < 0 : delta > 0);
            const activeMetric = selectedMetric === key;

            return (
              <button
                type="button"
                className={activeMetric ? 'outcome is-selected' : 'outcome'}
                key={key}
                onClick={() => {
                  setSelectedMetric(key);
                  setMobileSheet('none');
                }}
              >
                <div className="outcome-top">
                  <span className="metric-label">{metric?.label ?? FALLBACK_LABELS[key]}</span>
                  {stat && (
                    <Sparkline
                      values={stat.mean}
                      day={day}
                      color={delta === 0 || delta === null ? '#91a7ff' : favorable ? '#7de8c2' : '#ff939f'}
                    />
                  )}
                </div>
                <span className="metric-value">
                  {val === undefined
                    ? '—'
                    : key === 'commute' && values?.accessibility.mean[day] === 0
                      ? 'N/A'
                      : fmt(val)}
                  <small>{metric?.unit}</small>
                </span>
                {delta !== null && (
                  <>
                    <span className={delta === 0 ? 'delta' : favorable ? 'delta favorable' : 'delta unfavorable'}>
                      {delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : '— '}
                      {fmt(delta)} vs baseline {baseline ? `(${fmt((delta / baseline) * 100)}%)` : ''}
                    </span>
                    <span className="metric-interval">
                      Outcome range {fmt(stat!.p05[day])}–{fmt(stat!.p95[day])}
                    </span>
                  </>
                )}
              </button>
            );
          })}
          <div className="model-note">
            <CircleHelp size={16} />
            <p>
              {result
                ? 'Ranges describe empirical variation across synthetic runs, not forecast accuracy.'
                : 'Results come from the Python engine. No prefilled outcomes.'}
              <Link href="/methodology">Understand the model</Link>
            </p>
          </div>
        </aside>
      </main>

      {/* EXPANDED METRIC MODAL */}
      {expandedMetric && result && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Expanded metric chart">
          <div className="modal-card">
            <div className="panel-heading">
              <h2>
                {result.metrics[expandedMetric]?.label} ({result.metrics[expandedMetric]?.unit})
              </h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close expanded chart"
                onClick={() => setExpandedMetric(null)}
              >
                <X size={16} />
              </button>
            </div>
            <Chart
              actual={result.series.intervention[expandedMetric]}
              baseline={result.series.baseline[expandedMetric]}
              day={day}
            />
            <div className="chart-legend">
              <span>━━ Intervention mean</span>
              <span>┄┄ Baseline mean</span>
              <span>Shaded: empirical 5th–95th percentile (MCSE at day {day}: ±{fmt(result.series.intervention[expandedMetric].mcse[day])})</span>
            </div>
            <div className="modal-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Baseline</th>
                    <th>Intervention</th>
                    <th>P05</th>
                    <th>P95</th>
                    <th>MCSE</th>
                  </tr>
                </thead>
                <tbody>
                  {result.series.intervention[expandedMetric].mean.map((v, i) => (
                    <tr key={i}>
                      <td>{i}</td>
                      <td>{fmt(result.series.baseline[expandedMetric].mean[i])}</td>
                      <td>{fmt(v)}</td>
                      <td>{fmt(result.series.intervention[expandedMetric].p05[i])}</td>
                      <td>{fmt(result.series.intervention[expandedMetric].p95[i])}</td>
                      <td>{fmt(result.series.intervention[expandedMetric].mcse[i])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* FORK MODAL */}
      {forkOpen && job && result && (
        <ForkModal
          parent={job}
          forkDay={Math.min(day, Math.max(0, result.config.days - 1))}
          maxDay={result.config.days}
          onClose={() => setForkOpen(false)}
        />
      )}

      {/* BOTTOM TIMELINE */}
      <section className="timeline" aria-label="Timeline playback">
        <div className="playback">
          <button
            type="button"
            aria-label="Rewind"
            className="icon-button"
            disabled={!result}
            onClick={() => {
              setDay(0);
              setPlaying(false);
            }}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            aria-label="Previous day"
            className="icon-button"
            disabled={!result || day === 0}
            onClick={() => setDay((d) => d - 1)}
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="play-button"
            disabled={!result}
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => {
              if (day === horizon) setDay(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            type="button"
            aria-label="Next day"
            className="icon-button"
            disabled={!result || day === horizon}
            onClick={() => setDay((d) => d + 1)}
          >
            <SkipForward size={16} />
          </button>
          <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 2, 5, 10, 50].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
        <div className="timeline-track">
          <div>
            <span>DAY 0 · INITIAL CONDITIONS</span>
            <span>
              ROLLOUT END: DAY {Math.min(config.parameters.implementation_days, horizon)} · DAY {horizon}
            </span>
          </div>
          <input
            aria-label="Simulation day"
            type="range"
            disabled={!result}
            min="0"
            max={horizon}
            value={day}
            onChange={(e) => {
              setPlaying(false);
              setDay(Number(e.target.value));
            }}
          />
        </div>
        <div className="day-display">
          <span>SIMULATED TIME</span>
          <strong>Day {String(day).padStart(2, '0')}</strong>
        </div>
      </section>
    </div>
  );
}
