'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Nav } from '@/components/brand';
import { api } from '@/lib/api';
import { fmt } from '@/components/simulation/constants';
import type { DependencyEdge, DependencyGraph, DependencyNode } from '@/lib/types';

interface NodeValue {
  current: number;
  previous: number;
  baseline: number;
  delta: number;
  pct_delta: number | null;
}

interface EnrichedGraph extends DependencyGraph {
  day: number | null;
  horizon?: number;
  values: Record<string, NodeValue>;
}

const COLUMNS: Record<string, string[]> = {
  col0: ['restriction', 'implementation_days', 'transit_capacity', 'cycling', 'walking', 'fuel_price', 'road_capacity'],
  col1: ['effective_restriction', 'congestion_factor'],
  col2: ['car', 'transit', 'cycle', 'walk'],
  col3: ['congestion', 'transit_utilization', 'unmet', 'accessibility', 'commute', 'emissions', 'expenditure', 'activity'],
};

const COL_LABELS = ['Parameters', 'Intermediates', 'Mode Choices', 'System Outcomes'];
const COL_X = [125, 405, 685, 995];

function edgeColor(sign: DependencyEdge['sign'], feedback: boolean): string {
  if (feedback) return '#b8a1ff';
  if (sign === 'positive') return '#7de8c2';
  if (sign === 'negative') return '#ff939f';
  return '#f7ce83';
}

export default function RippleExplorer({ experimentId }: { experimentId: string }) {
  const [graph, setGraph] = useState<EnrichedGraph | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string>('restriction');
  const [showFeedback, setShowFeedback] = useState(true);
  const [directOnly, setDirectOnly] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(
    async (targetDay: number | null) => {
      try {
        const q = targetDay === null ? '' : `?day=${targetDay}`;
        const data = await api<EnrichedGraph>(`/experiments/${experimentId}/dependencies${q}`);
        setGraph(data);
        if (targetDay === null && data.day !== null) setDay(data.day);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [experimentId],
  );

  useEffect(() => {
    load(day);
  }, [day, load]);

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; col: number }>();
    Object.values(COLUMNS).forEach((ids, colIdx) => {
      const gap = Math.min(82, 580 / Math.max(ids.length, 1));
      const totalH = (ids.length - 1) * gap;
      const startY = 340 - totalH / 2;
      ids.forEach((id, rowIdx) => {
        map.set(id, { x: COL_X[colIdx], y: startY + rowIdx * gap, col: colIdx });
      });
    });
    return map;
  }, []);

  const nodeMap = useMemo<Map<string, DependencyNode>>(
    () => new Map((graph?.nodes ?? []).map((n) => [n.id, n])),
    [graph],
  );

  const visibleEdges = useMemo(() => {
    if (!graph) return [];
    return graph.edges.filter((e) => {
      if (!showFeedback && e.feedback) return false;
      if (directOnly && e.source !== selectedId && e.target !== selectedId) return false;
      return true;
    });
  }, [graph, showFeedback, directOnly, selectedId]);

  const selectedNode = nodeMap.get(selectedId) ?? null;
  const selectedVal = graph?.values?.[selectedId];
  const upstream = (graph?.edges ?? []).filter((e) => e.target === selectedId);
  const downstream = (graph?.edges ?? []).filter((e) => e.source === selectedId);

  return (
    <div className="studio-shell">
      <Nav active="library" />
      <main className="ripple-page">
        <div className="compare-header">
          <div>
            <Link href={`/simulator?id=${experimentId}`} className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ArrowLeft size={12} /> BACK TO SIMULATOR
            </Link>
            <h1>
              Ripple Mode · <em>Causal Graph</em>
            </h1>
            <p className="page-intro" style={{ marginBottom: 12 }}>
              Every edge corresponds to an explicit equation inside{' '}
              <code>{graph?.model_version ?? 'carless-0.2.0'}</code>. Click any variable to inspect
              its formula, lagged feedback, and measured delta.
            </p>
          </div>
          <div className="ripple-controls">
            <label className="check-pill">
              <input
                type="checkbox"
                checked={showFeedback}
                onChange={(e) => setShowFeedback(e.target.checked)}
              />
              Feedback loops
            </label>
            <label className="check-pill">
              <input
                type="checkbox"
                checked={directOnly}
                onChange={(e) => setDirectOnly(e.target.checked)}
              />
              Direct only
            </label>
            <button type="button" className="button subtle" onClick={() => setPulseKey((k) => k + 1)}>
              <RefreshCw size={14} /> Replay ripple
            </button>
          </div>
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="ripple-layout">
          <div className="ripple-canvas-wrap">
            <svg
              key={pulseKey}
              className="ripple-svg"
              viewBox="0 0 1130 680"
              role="img"
              aria-label="Model causal dependency graph"
            >
              {/* Column headings */}
              {COL_LABELS.map((label, i) => (
                <text
                  key={label}
                  x={COL_X[i]}
                  y={30}
                  textAnchor="middle"
                  fill="#768197"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                  letterSpacing="1.2"
                >
                  {label.toUpperCase()}
                </text>
              ))}

              {/* Edges */}
              {visibleEdges.map((edge, idx) => {
                const src = positions.get(edge.source);
                const dst = positions.get(edge.target);
                if (!src || !dst) return null;
                const focused = edge.source === selectedId || edge.target === selectedId;
                const color = edgeColor(edge.sign, edge.feedback);
                const d =
                  edge.feedback && edge.lag_days > 0
                    ? `M ${src.x} ${src.y - 22} C ${src.x - 10} ${src.y - 120}, ${dst.x + 10} ${dst.y - 120}, ${dst.x} ${dst.y - 22}`
                    : `M ${src.x + 88} ${src.y} C ${(src.x + dst.x) / 2} ${src.y}, ${(src.x + dst.x) / 2} ${dst.y}, ${dst.x - 88} ${dst.y}`;
                return (
                  <g key={`${edge.source}-${edge.target}-${idx}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={focused ? 2.4 : 1.25}
                      strokeDasharray={edge.feedback ? '6 4' : undefined}
                      opacity={focused ? 0.92 : 0.28}
                    />
                    {focused && (
                      <circle r="3" fill={color} className="branch-particle">
                        <animateMotion
                          begin={`${edge.lag_days * 0.6}s`}
                          dur="2.4s"
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {(graph?.nodes ?? []).map((node) => {
                const pos = positions.get(node.id);
                if (!pos) return null;
                const active = node.id === selectedId;
                const connected = visibleEdges.some(
                  (e) =>
                    (e.source === selectedId && e.target === node.id) ||
                    (e.target === selectedId && e.source === node.id),
                );
                const val = graph?.values?.[node.id];
                const stroke = active
                  ? '#b8a1ff'
                  : connected
                    ? '#82d8f8'
                    : node.kind === 'parameter'
                      ? '#91a7ff55'
                      : '#ffffff24';
                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x - 88}, ${pos.y - 24})`}
                    style={{ cursor: 'pointer', opacity: active || connected || !directOnly ? 1 : 0.45 }}
                    onClick={() => setSelectedId(node.id)}
                  >
                    <rect
                      width="176"
                      height="48"
                      rx="6"
                      fill={active ? '#1a2136' : '#0d111b'}
                      stroke={stroke}
                      strokeWidth={active ? 2 : 1}
                    />
                    <text x="10" y="19" fill="#f2f4fa" fontSize="10.8" fontFamily="Inter, sans-serif">
                      {node.label.length > 25 ? `${node.label.slice(0, 24)}…` : node.label}
                    </text>
                    <text x="10" y="36" fill={val && Math.abs(val.delta) > 1e-4 ? '#7de8c2' : '#8b96b0'} fontSize="10" fontFamily="IBM Plex Mono, monospace">
                      {val ? `${fmt(val.current)} ${node.unit.split(' ')[0]}` : node.kind}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="ripple-legend">
              <span style={{ color: '#7de8c2' }}>━━ Positive (+)</span>
              <span style={{ color: '#ff939f' }}>━━ Negative (−)</span>
              <span style={{ color: '#f7ce83' }}>━━ Mixed (±)</span>
              <span style={{ color: '#b8a1ff' }}>┄┄ Feedback loop (t − 1 lag)</span>
            </div>

            {graph?.horizon !== undefined && day !== null && (
              <div className="ripple-day-bar">
                <span>INSPECTED DAY: {day}</span>
                <input
                  aria-label="Inspect causal graph day"
                  type="range"
                  min={0}
                  max={graph.horizon}
                  value={day}
                  onChange={(e) => setDay(Number(e.target.value))}
                />
                <span>DAY {graph.horizon}</span>
              </div>
            )}
          </div>

          <aside className="ripple-inspector" aria-label="Variable inspector">
            {selectedNode ? (
              <>
                <span className="tag">{selectedNode.status.toUpperCase()}</span>
                <h2>{selectedNode.label}</h2>
                <p>{selectedNode.definition}</p>
                <div className="formula">{selectedNode.formula}</div>

                {selectedVal && (
                  <dl className="district-stats" style={{ marginTop: 16 }}>
                    <div>
                      <dt>Current (D{graph?.day ?? 0})</dt>
                      <dd>{fmt(selectedVal.current)}</dd>
                    </div>
                    <div>
                      <dt>Baseline</dt>
                      <dd>{fmt(selectedVal.baseline)}</dd>
                    </div>
                    <div>
                      <dt>Previous day</dt>
                      <dd>{fmt(selectedVal.previous)}</dd>
                    </div>
                    <div>
                      <dt>Delta vs base</dt>
                      <dd className={selectedVal.delta < 0 ? 'unfavorable' : selectedVal.delta > 0 ? 'favorable' : ''}>
                        {selectedVal.delta > 0 ? '+' : ''}
                        {fmt(selectedVal.delta)}
                        {selectedVal.pct_delta !== null ? ` (${fmt(selectedVal.pct_delta)}%)` : ''}
                      </dd>
                    </div>
                  </dl>
                )}

                <div className="dep-list">
                  <h3>Upstream ({upstream.length})</h3>
                  {upstream.length ? (
                    upstream.map((e) => (
                      <button key={`u-${e.source}`} type="button" onClick={() => setSelectedId(e.source)}>
                        <strong>{nodeMap.get(e.source)?.label ?? e.source}</strong>
                        <small>
                          {e.mechanism}
                          {e.lag_days > 0 ? ` (lag ${e.lag_days}d)` : ''}
                        </small>
                      </button>
                    ))
                  ) : (
                    <span className="dep-empty">Exogenous input parameter</span>
                  )}
                </div>

                <div className="dep-list">
                  <h3>Downstream ({downstream.length})</h3>
                  {downstream.length ? (
                    downstream.map((e) => (
                      <button key={`d-${e.target}`} type="button" onClick={() => setSelectedId(e.target)}>
                        <strong>{nodeMap.get(e.target)?.label ?? e.target}</strong>
                        <small>
                          {e.mechanism}
                          {e.lag_days > 0 ? ` (lag ${e.lag_days}d)` : ''}
                        </small>
                      </button>
                    ))
                  ) : (
                    <span className="dep-empty">Terminal output metric</span>
                  )}
                </div>
              </>
            ) : (
              <p>Select a node to inspect.</p>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
