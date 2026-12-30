'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, GitFork, Minus, Plus, RotateCcw, Trash2, Waypoints } from 'lucide-react';
import { Nav } from '@/components/brand';
import { api, download } from '@/lib/api';
import { fmt } from '@/components/simulation/constants';
import { ForkModal } from '@/components/simulation/fork-modal';
import type { Experiment } from '@/lib/types';

interface TreeNode extends Experiment {
  is_root: boolean;
  changed_parameters: Record<string, { from: number; to: number }>;
  summary: {
    emissions?: number;
    commute?: number;
    unmet?: number;
    accessibility?: number;
    activity?: number;
  } | null;
}

interface TreePayload {
  root_id: string;
  focus_id: string;
  nodes: TreeNode[];
  note: string;
}

const BRANCH_COLORS = ['#b8a1ff', '#7de8c2', '#82d8f8', '#f7ce83', '#ff939f', '#91a7ff'];

interface LayoutNode {
  node: TreeNode;
  depth: number;
  row: number;
  x: number;
  y: number;
  color: string;
}

function layoutTree(nodes: TreeNode[]): { items: LayoutNode[]; width: number; height: number } {
  const byParent = new Map<string | null, TreeNode[]>();
  const idSet = new Set(nodes.map((n) => n.id));
  nodes.forEach((n) => {
    const pid = n.parent_id && idSet.has(n.parent_id) ? n.parent_id : null;
    byParent.set(pid, [...(byParent.get(pid) ?? []), n]);
  });

  let rowCounter = 0;
  const items: LayoutNode[] = [];
  const visit = (node: TreeNode, depth: number, colorIdx: number) => {
    const children = byParent.get(node.id) ?? [];
    if (!children.length) {
      const row = rowCounter++;
      items.push({
        node,
        depth,
        row,
        x: 160 + depth * 280,
        y: 110 + row * 150,
        color: BRANCH_COLORS[colorIdx % BRANCH_COLORS.length],
      });
      return;
    }
    const startRow = rowCounter;
    children.forEach((c, idx) => visit(c, depth + 1, idx === 0 ? colorIdx : colorIdx + idx + 1));
    const endRow = rowCounter - 1;
    const midRow = (startRow + endRow) / 2;
    items.push({
      node,
      depth,
      row: midRow,
      x: 160 + depth * 280,
      y: 110 + midRow * 150,
      color: BRANCH_COLORS[colorIdx % BRANCH_COLORS.length],
    });
  };

  (byParent.get(null) ?? []).forEach((r, i) => visit(r, 0, i));
  const maxDepth = Math.max(...items.map((i) => i.depth), 0);
  const maxRow = Math.max(...items.map((i) => i.row), 0);
  return {
    items,
    width: Math.max(760, 320 + maxDepth * 280),
    height: Math.max(360, 220 + maxRow * 150),
  };
}

export default function TimelineExplorer({ experimentId }: { experimentId: string }) {
  const [tree, setTree] = useState<TreePayload | null>(null);
  const [selectedId, setSelectedId] = useState<string>(experimentId);
  const [forkTarget, setForkTarget] = useState<TreeNode | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<TreePayload>(`/experiments/${experimentId}/tree`);
      setTree(data);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [experimentId]);

  useEffect(() => {
    load();
  }, [load]);

  const layout = useMemo(() => layoutTree(tree?.nodes ?? []), [tree]);
  const posById = useMemo(
    () => new Map(layout.items.map((it) => [it.node.id, it])),
    [layout],
  );
  const selected = posById.get(selectedId)?.node ?? tree?.nodes[0] ?? null;

  async function removeBranch(node: TreeNode) {
    if (!confirm(`Delete branch “${node.name}”?`)) return;
    try {
      await api(`/experiments/${node.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function exportSvg() {
    if (!svgRef.current) return;
    download('butterfly-timeline.svg', svgRef.current.outerHTML, 'image/svg+xml');
  }

  return (
    <div className="studio-shell">
      <Nav active="library" />
      <main className="page-content timeline-page">
        <div className="compare-header">
          <div>
            <p className="eyebrow">BRANCHING TIMELINE EXPLORER</p>
            <h1>
              Alternate <em>futures.</em>
            </h1>
            <p className="page-intro" style={{ marginBottom: 14 }}>
              {tree?.note ??
                'Branches represent user-created counterfactual decisions, not objectively probable outcomes.'}
            </p>
          </div>
          <div className="timeline-toolbar">
            <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}>
              <Minus size={14} />
            </button>
            <button type="button" className="icon-button" aria-label="Reset zoom" onClick={() => setZoom(1)}>
              <RotateCcw size={14} />
            </button>
            <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2, z + 0.15))}>
              <Plus size={14} />
            </button>
            <button type="button" className="button subtle" onClick={exportSvg}>
              <Download size={14} /> Export SVG
            </button>
          </div>
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="timeline-canvas-card">
          <svg
            ref={svgRef}
            className="tree-svg"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            role="img"
            aria-label="Branching experiment timeline tree"
          >
            {/* Curved edges */}
            {layout.items.map((item) => {
              if (!item.node.parent_id) return null;
              const parent = posById.get(item.node.parent_id);
              if (!parent) return null;
              const mx = (parent.x + item.x) / 2;
              const d = `M ${parent.x + 86} ${parent.y} C ${mx} ${parent.y}, ${mx} ${item.y}, ${item.x - 86} ${item.y}`;
              return (
                <g key={`e-${item.node.id}`}>
                  <path d={d} stroke={item.color} strokeWidth="2" fill="none" opacity="0.72" />
                  <circle r="3" fill={item.color} className="branch-particle">
                    <animateMotion dur="3.4s" repeatCount="indefinite" path={d} />
                  </circle>
                  <text
                    x={mx}
                    y={(parent.y + item.y) / 2 - 8}
                    textAnchor="middle"
                    fill="#9ba6bc"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Day {item.node.fork_day ?? 0}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {layout.items.map((item) => {
              const active = item.node.id === selected?.id;
              return (
                <g
                  key={item.node.id}
                  transform={`translate(${item.x - 86}, ${item.y - 42})`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedId(item.node.id)}
                >
                  <rect
                    width="172"
                    height="84"
                    rx="8"
                    fill={active ? '#191f30' : '#0d111b'}
                    stroke={active ? item.color : '#ffffff26'}
                    strokeWidth={active ? 2 : 1}
                  />
                  <circle cx="14" cy="18" r="4" fill={item.color} />
                  <text x="26" y="21" fill="#9ba6bc" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                    {item.node.is_root ? 'ROOT' : `BRANCH · D${item.node.fork_day ?? 0}`}
                  </text>
                  <text x="12" y="42" fill="#f2f4fa" fontSize="12" fontFamily="Inter, sans-serif">
                    {item.node.name.length > 20 ? `${item.node.name.slice(0, 19)}…` : item.node.name}
                  </text>
                  <text x="12" y="64" fill="#7de8c2" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    {item.node.summary?.emissions !== undefined
                      ? `${fmt(item.node.summary.emissions)} kg · ${fmt(item.node.summary.unmet ?? 0)} unmet`
                      : item.node.status}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {selected && (
          <section className="tree-inspector">
            <div>
              <span className="tag">
                {selected.is_root ? 'ROOT EXPERIMENT' : `FORKED AT DAY ${selected.fork_day ?? 0}`}
              </span>
              <h2>{selected.name}</h2>
              <p className="meta-line">
                {selected.config.parameters.restriction}% restriction ·{' '}
                {selected.config.parameters.transit_capacity} transit seats · seed{' '}
                {selected.config.seed} · {selected.config.runs} runs
              </p>
              {Object.keys(selected.changed_parameters ?? {}).length > 0 && (
                <div className="param-chips">
                  {Object.entries(selected.changed_parameters).map(([k, v]) => (
                    <span className="branch-pill" key={k}>
                      {k}: {v.from} → {v.to}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="tree-inspector-actions">
              <Link className="button primary" href={`/simulator?id=${selected.id}`}>
                Open in Simulator
              </Link>
              {selected.parent_id && (
                <Link
                  className="button subtle"
                  href={`/compare?left=${selected.parent_id}&right=${selected.id}`}
                >
                  Compare vs parent
                </Link>
              )}
              <Link className="button subtle" href={`/causality/${selected.id}`}>
                <Waypoints size={14} /> Ripple graph
              </Link>
              <button
                type="button"
                className="button subtle"
                disabled={selected.status !== 'completed'}
                onClick={() => setForkTarget(selected)}
              >
                <GitFork size={14} /> Fork from here
              </button>
              {!selected.is_root && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Delete branch ${selected.name}`}
                  onClick={() => removeBranch(selected)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </section>
        )}

        {forkTarget && (
          <ForkModal
            parent={forkTarget}
            forkDay={Math.min(Math.floor(forkTarget.config.days / 2), forkTarget.config.days - 1)}
            maxDay={forkTarget.config.days}
            onClose={() => setForkTarget(null)}
            onForked={() => {
              setForkTarget(null);
              load();
            }}
          />
        )}
      </main>
    </div>
  );
}
