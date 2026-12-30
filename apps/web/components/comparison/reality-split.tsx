'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  GitBranch,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Waypoints,
} from 'lucide-react';
import { Nav } from '@/components/brand';
import { CityMap } from '@/components/city/city-map';
import type { VisualizationLayer } from '@/components/city/quality';
import { api, apiList } from '@/lib/api';
import type { DistrictSummary, Experiment, Result } from '@/lib/types';
import { fmt, HEADLINE_METRICS, LAYER_OPTIONS } from '@/components/simulation/constants';

interface ComparePayload {
  left: Experiment;
  right: Experiment;
  days: number;
  divergence_day: number | null;
  parameter_diffs: Record<string, { left: number; right: number }>;
  deltas: Record<string, { delta: number[]; pct_delta: (number | null)[] }>;
}

function districtSnapshotAt(
  result: Result | null,
  day: number,
): Record<string, Partial<DistrictSummary>> | undefined {
  if (!result?.districts?.intervention) return undefined;
  const raw = result.districts.intervention as unknown as Record<string, Record<string, number[]>>;
  const out: Record<string, Partial<DistrictSummary>> = {};
  for (const [id, metrics] of Object.entries(raw)) {
    out[id] = Object.fromEntries(
      Object.entries(metrics).map(([k, arr]) => [k, arr[Math.min(day, arr.length - 1)] ?? 0]),
    ) as Partial<DistrictSummary>;
  }
  return out;
}

export default function RealitySplit() {
  const [list, setList] = useState<Experiment[]>([]);
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [leftResult, setLeftResult] = useState<Result | null>(null);
  const [rightResult, setRightResult] = useState<Result | null>(null);
  const [compareData, setCompareData] = useState<ComparePayload | null>(null);
  const [metric, setMetric] = useState<string>('emissions');
  const [layer, setLayer] = useState<VisualizationLayer>('emissions');
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState<'none' | 'left' | 'right'>('none');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const l = params.get('left') || '';
    const r = params.get('right') || '';
    apiList<Experiment>('/experiments?limit=50')
      .then(({ items }) => {
        setList(items);
        const completed = items.filter((i) => i.status === 'completed');
        setLeftId(l || completed[0]?.id || items[0]?.id || '');
        setRightId(r || completed[1]?.id || completed[0]?.id || '');
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const loadComparison = useCallback(async (l: string, r: string) => {
    if (!l || !r) return;
    setLoading(true);
    setError('');
    try {
      const [le, re] = await Promise.all([
        api<Experiment>(`/experiments/${l}`),
        api<Experiment>(`/experiments/${r}`),
      ]);
      if (le.status !== 'completed' || re.status !== 'completed') {
        setCompareData(null);
        // Poll gently until newly forked child finishes.
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(() => {
          loadComparison(l, r);
        }, 700);
        return;
      }
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      const [lr, rr, cmp] = await Promise.all([
        api<Result>(`/experiments/${l}/results`),
        api<Result>(`/experiments/${r}/results`),
        api<ComparePayload>('/analysis/compare', {
          method: 'POST',
          body: JSON.stringify({ left_id: l, right_id: r }),
        }),
      ]);
      setLeftResult(lr);
      setRightResult(rr);
      setCompareData(cmp);
      setDay(cmp.days);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (leftId && rightId) loadComparison(leftId, rightId);
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [leftId, rightId, loadComparison]);

  const horizon = compareData?.days ?? 0;

  useEffect(() => {
    if (!playing || !compareData) return;
    const timer = setInterval(() => {
      setDay((d) => {
        if (d >= horizon) {
          setPlaying(false);
          return d;
        }
        return d + 1;
      });
    }, 600);
    return () => clearInterval(timer);
  }, [playing, horizon, compareData]);

  const leftSnap = useMemo(() => districtSnapshotAt(leftResult, day), [leftResult, day]);
  const rightSnap = useMemo(() => districtSnapshotAt(rightResult, day), [rightResult, day]);

  function swap() {
    setLeftId(rightId);
    setRightId(leftId);
  }

  const lSeries = leftResult?.series.intervention[metric]?.mean.slice(0, horizon + 1) ?? [];
  const rSeries = rightResult?.series.intervention[metric]?.mean.slice(0, horizon + 1) ?? [];
  const chartMax = Math.max(...lSeries, ...rSeries, 1);
  const cw = 640;
  const ch = 120;
  const cx = (i: number) => (i / Math.max(horizon, 1)) * cw;
  const cy = (v: number) => ch - 8 - (v / chartMax) * (ch - 18);

  return (
    <div className="studio-shell">
      <Nav active="compare" />
      <main className="compare-page">
        <div className="compare-header">
          <div>
            <p className="eyebrow">REALITY SPLIT / SYNCHRONIZED COMPARISON</p>
            <h1>Compare two futures.</h1>
          </div>
          <div className="compare-pickers">
            <select aria-label="Left reality" value={leftId} onChange={(e) => setLeftId(e.target.value)}>
              {list.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.status})
                </option>
              ))}
            </select>
            <button type="button" className="icon-button" aria-label="Swap realities" onClick={swap}>
              <ArrowLeftRight size={15} />
            </button>
            <select aria-label="Right reality" value={rightId} onChange={(e) => setRightId(e.target.value)}>
              {list.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.status})
                </option>
              ))}
            </select>
            <select
              aria-label="Comparison map layer"
              value={layer}
              onChange={(e) => setLayer(e.target.value as VisualizationLayer)}
            >
              {LAYER_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {compareData && (
          <div className="compare-meta-bar">
            <span>
              {compareData.divergence_day !== null
                ? `Divergence begins at Day ${compareData.divergence_day}`
                : 'Identical across all timesteps'}
            </span>
            <div className="param-chips">
              {Object.entries(compareData.parameter_diffs).map(([k, v]) => (
                <span key={k} className="branch-pill">
                  {k}: {v.left} → {v.right}
                </span>
              ))}
            </div>
            <div className="compare-links">
              <Link className="button subtle" href={`/timeline/${compareData.left.id}`}>
                <GitBranch size={14} /> Branch tree
              </Link>
              <Link className="button subtle" href={`/causality/${compareData.right.id}`}>
                <Waypoints size={14} /> Ripple graph
              </Link>
            </div>
          </div>
        )}

        {!compareData && (
          <div className="empty-state">
            <p>{loading ? 'Waiting for both realities to finish computing…' : 'Select two completed experiments to compare.'}</p>
          </div>
        )}

        {compareData && (
          <>
            <div className={`split-worlds expanded-${expanded}`}>
              <section className="world-card world-left">
                <div className="world-card-head">
                  <div>
                    <span className="tag">REALITY A · LEFT</span>
                    <h2>{compareData.left.name}</h2>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={expanded === 'left' ? 'Restore split view' : 'Expand left world'}
                    onClick={() => setExpanded((e) => (e === 'left' ? 'none' : 'left'))}
                  >
                    {expanded === 'left' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>
                <div className="split-map-wrap">
                  <CityMap
                    layer={layer}
                    districtSnapshot={leftSnap}
                    traffic={
                      leftResult
                        ? leftResult.series.intervention.car.mean[day] /
                          Math.max(leftResult.config.parameters.population, 1)
                        : 0
                    }
                    activity={leftResult?.series.intervention.activity.mean[day] ?? 0}
                  />
                </div>
              </section>

              <div className="split-divider" aria-hidden="true" />

              <section className="world-card world-right">
                <div className="world-card-head">
                  <div>
                    <span className="tag tag-mint">REALITY B · RIGHT</span>
                    <h2>{compareData.right.name}</h2>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={expanded === 'right' ? 'Restore split view' : 'Expand right world'}
                    onClick={() => setExpanded((e) => (e === 'right' ? 'none' : 'right'))}
                  >
                    {expanded === 'right' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>
                <div className="split-map-wrap">
                  <CityMap
                    layer={layer}
                    districtSnapshot={rightSnap}
                    traffic={
                      rightResult
                        ? rightResult.series.intervention.car.mean[day] /
                          Math.max(rightResult.config.parameters.population, 1)
                        : 0
                    }
                    activity={rightResult?.series.intervention.activity.mean[day] ?? 0}
                  />
                </div>
              </section>
            </div>

            {/* Synchronized divergence chart & diff table */}
            <div className="compare-analytics">
              <div className="compare-chart-card">
                <div className="chart-heading">
                  <label htmlFor="cmp-metric">Aligned trajectory</label>
                  <select id="cmp-metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
                    {HEADLINE_METRICS.map((k) => (
                      <option key={k} value={k}>
                        {leftResult?.metrics[k]?.label ?? k}
                      </option>
                    ))}
                  </select>
                </div>
                <svg className="compare-svg" viewBox={`0 0 ${cw} ${ch}`} role="img" aria-label="Reality A and B overlaid trajectory">
                  {compareData.divergence_day !== null && compareData.divergence_day > 0 && (
                    <line
                      x1={cx(compareData.divergence_day)}
                      x2={cx(compareData.divergence_day)}
                      y1="0"
                      y2={ch}
                      stroke="#f7ce83"
                      strokeDasharray="4 4"
                      opacity="0.7"
                    />
                  )}
                  <polyline
                    fill="none"
                    stroke="#b8a1ff"
                    strokeWidth="2.2"
                    points={lSeries.map((v, i) => `${cx(i)},${cy(v)}`).join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#7de8c2"
                    strokeWidth="2.2"
                    points={rSeries.map((v, i) => `${cx(i)},${cy(v)}`).join(' ')}
                  />
                  <line x1={cx(day)} x2={cx(day)} y1="0" y2={ch} stroke="#f2f4fa" opacity="0.4" />
                </svg>
                <div className="chart-legend">
                  <span style={{ color: '#b8a1ff' }}>━━ Reality A ({compareData.left.name})</span>
                  <span style={{ color: '#7de8c2' }}>━━ Reality B ({compareData.right.name})</span>
                  {compareData.divergence_day !== null && (
                    <span style={{ color: '#f7ce83' }}>┆ Divergence: Day {compareData.divergence_day}</span>
                  )}
                </div>
              </div>

              <div className="compare-table-card">
                <h3>Differences at Day {day}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Reality A</th>
                      <th>Reality B</th>
                      <th>Δ (B − A)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {HEADLINE_METRICS.map((k) => {
                      const lv = leftResult?.series.intervention[k]?.mean[day] ?? 0;
                      const rv = rightResult?.series.intervention[k]?.mean[day] ?? 0;
                      const d = compareData.deltas[k]?.delta[day] ?? rv - lv;
                      const pct = compareData.deltas[k]?.pct_delta[day];
                      const dir = leftResult?.metrics[k]?.direction;
                      const good = dir === 'lower' ? d < 0 : dir === 'higher' ? d > 0 : false;
                      return (
                        <tr key={k}>
                          <td style={{ textAlign: 'left' }}>{leftResult?.metrics[k]?.label ?? k}</td>
                          <td>{fmt(lv)}</td>
                          <td>{fmt(rv)}</td>
                          <td className={d === 0 ? '' : good ? 'favorable' : 'unfavorable'}>
                            {d > 0 ? '+' : ''}
                            {fmt(d)}
                            {pct !== null && pct !== undefined ? ` (${fmt(pct)}%)` : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Synchronized timeline */}
            <section className="timeline" aria-label="Synchronized comparison timeline">
              <div className="playback">
                <button
                  type="button"
                  aria-label="Rewind"
                  className="icon-button"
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
                  disabled={day === 0}
                  onClick={() => setDay((d) => d - 1)}
                >
                  <SkipBack size={16} />
                </button>
                <button
                  type="button"
                  className="play-button"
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
                  disabled={day === horizon}
                  onClick={() => setDay((d) => d + 1)}
                >
                  <SkipForward size={16} />
                </button>
              </div>
              <div className="timeline-track">
                <div>
                  <span>DAY 0</span>
                  <span>
                    {compareData.divergence_day !== null
                      ? `FORK DIVERGENCE: DAY ${compareData.divergence_day}`
                      : `DAY ${horizon}`}
                  </span>
                </div>
                <input
                  aria-label="Synchronized simulation day"
                  type="range"
                  min={0}
                  max={horizon}
                  value={day}
                  onChange={(e) => {
                    setPlaying(false);
                    setDay(Number(e.target.value));
                  }}
                />
              </div>
              <div className="day-display">
                <span>SYNC DAY</span>
                <strong>Day {String(day).padStart(2, '0')}</strong>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
