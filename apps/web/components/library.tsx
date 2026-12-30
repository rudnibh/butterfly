'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Copy, GitBranch, Pencil, RotateCw, Search, Trash2, Check, X, Waypoints } from 'lucide-react';
import { Nav } from './brand';
import { api, apiList } from '@/lib/api';
import type { Experiment, ExperimentStatus } from '@/lib/types';

const PAGE_SIZE = 20;

export default function Library() {
  const [items, setItems] = useState<Experiment[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | ExperimentStatus>('');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (onlyBookmarked) params.set('bookmarked', 'true');
      const { items: page, total: count } = await apiList<Experiment>(`/experiments?${params}`);
      setTotal(count);
      setItems((prev) => (append ? [...prev, ...page] : page));
    },
    [query, statusFilter, onlyBookmarked],
  );

  useEffect(() => {
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      fetchPage(0, false)
        .catch((e) => setError((e as Error).message))
        .finally(() => setLoading(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [fetchPage]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      await fetchPage(items.length, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  async function remove(item: Experiment) {
    if (!confirm(`Delete “${item.name}” and its results?`)) return;
    try {
      await api(`/experiments/${item.id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleBookmark(item: Experiment) {
    try {
      const updated = await api<Experiment>(`/experiments/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ bookmarked: !item.bookmarked }),
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function saveRename(item: Experiment) {
    const cleaned = draftName.trim();
    if (!cleaned) return;
    try {
      const updated = await api<Experiment>(`/experiments/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: cleaned }),
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      setEditingId(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function duplicate(item: Experiment) {
    try {
      const copy = await api<Experiment>(`/experiments/${item.id}/duplicate`, { method: 'POST' });
      setItems((prev) => [copy, ...prev]);
      setTotal((prev) => prev + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function retry(item: Experiment) {
    try {
      const restarted = await api<Experiment>(`/experiments/${item.id}/retry`, { method: 'POST' });
      setItems((prev) => prev.map((i) => (i.id === item.id ? restarted : i)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <Nav active="library" />
      <main className="page-content">
        <p className="eyebrow">YOUR RECORD OF POSSIBLE FUTURES</p>
        <h1>
          The experiment <em>library.</em>
        </h1>
        <p className="page-intro">
          Every run is saved automatically on your local server. This browser’s guest key gives you access. Keep the key
          to retain access; export JSON to preserve a portable copy.
        </p>

        <div className="library-toolbar" role="search">
          <label className="search-field">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search experiments by name…"
              aria-label="Search experiments"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | ExperimentStatus)}
          >
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="running">Running</option>
            <option value="queued">Queued</option>
            <option value="cancelled">Cancelled</option>
            <option value="failed">Failed</option>
          </select>
          <button
            type="button"
            className="button subtle filter-toggle"
            aria-pressed={onlyBookmarked}
            onClick={() => setOnlyBookmarked((b) => !b)}
          >
            <Bookmark size={14} fill={onlyBookmarked ? 'currentColor' : 'none'} /> Bookmarked
          </button>
          <span className="library-count">{total} saved</span>
        </div>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        {loading ? (
          <p className="page-intro">Loading experiments…</p>
        ) : items.length ? (
          <>
            <div className="library-list">
              {items.map((item) => (
                <article className="experiment-row" key={item.id}>
                  <div className="experiment-main">
                    {editingId === item.id ? (
                      <form
                        className="rename-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveRename(item);
                        }}
                      >
                        <input
                          aria-label="Experiment name"
                          value={draftName}
                          maxLength={100}
                          autoFocus
                          onChange={(e) => setDraftName(e.target.value)}
                        />
                        <button className="icon-button" type="submit" aria-label="Save name">
                          <Check size={14} />
                        </button>
                        <button
                          className="icon-button"
                          type="button"
                          aria-label="Cancel rename"
                          onClick={() => setEditingId(null)}
                        >
                          <X size={14} />
                        </button>
                      </form>
                    ) : (
                      <h2>
                        {item.name}
                        {item.parent_id && (
                          <span className="branch-pill">BRANCH · DAY {item.fork_day ?? 0}</span>
                        )}
                      </h2>
                    )}
                    <p>
                      {new Date(item.created_at).toLocaleDateString()} · {item.config.parameters.restriction}%
                      restriction · {item.config.runs} runs · {item.config.days} days · seed {item.config.seed}
                    </p>
                  </div>
                  <div className="experiment-actions">
                    <span className={`tag status-${item.status}`}>{item.status}</span>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={item.bookmarked ? 'Remove bookmark' : 'Bookmark experiment'}
                      aria-pressed={Boolean(item.bookmarked)}
                      onClick={() => toggleBookmark(item)}
                    >
                      <Bookmark size={14} fill={item.bookmarked ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Rename ${item.name}`}
                      onClick={() => {
                        setEditingId(item.id);
                        setDraftName(item.name);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      title="Duplicate and rerun"
                      aria-label={`Duplicate ${item.name}`}
                      onClick={() => duplicate(item)}
                    >
                      <Copy size={14} />
                    </button>
                    {(item.status === 'failed' || item.status === 'cancelled') && (
                      <button
                        className="icon-button"
                        type="button"
                        title="Retry experiment"
                        aria-label={`Retry ${item.name}`}
                        onClick={() => retry(item)}
                      >
                        <RotateCw size={14} />
                      </button>
                    )}
                    <Link href={`/simulator?id=${item.id}`} className="button subtle">
                      Open
                    </Link>
                    {item.status === 'completed' && (
                      <>
                        <Link
                          href={`/timeline/${item.id}`}
                          className="icon-button"
                          title="Branch timeline"
                          aria-label={`Timeline tree for ${item.name}`}
                        >
                          <GitBranch size={14} />
                        </Link>
                        <Link
                          href={`/causality/${item.id}`}
                          className="icon-button"
                          title="Ripple causal graph"
                          aria-label={`Causal graph for ${item.name}`}
                        >
                          <Waypoints size={14} />
                        </Link>
                      </>
                    )}
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Delete experiment from ${item.created_at}`}
                      disabled={['queued', 'running'].includes(item.status)}
                      onClick={() => remove(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {items.length < total && (
              <div className="library-more">
                <button className="button subtle" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? 'Loading…' : `Load more (${total - items.length} remaining)`}
                </button>
              </div>
            )}
          </>
        ) : (
          !error && (
            <div className="empty-state">
              <p>
                {query || statusFilter || onlyBookmarked
                  ? 'No experiments match the current filter.'
                  : 'No experiments yet. Your first question is the starting point.'}
              </p>
              <Link className="button primary" href="/simulator">
                Create an experiment
              </Link>
            </div>
          )
        )}
      </main>
    </>
  );
}
