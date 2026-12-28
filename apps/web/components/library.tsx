'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { Nav } from './brand';
import { api } from '@/lib/api';
import type { Experiment } from '@/lib/types';
export default function Library() {
  const [items, setItems] = useState<Experiment[]>([]);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  useEffect(() => { api<Experiment[]>('/experiments').then(setItems).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  async function remove(item: Experiment) { if (!confirm(`Delete “${item.name}” and its results?`)) return; try { await api(`/experiments/${item.id}`, {method:'DELETE'}); setItems(items => items.filter(i => i.id !== item.id)); } catch(e) {setError((e as Error).message);} }
  return <><Nav active="library"/><main className="page-content"><p className="eyebrow">YOUR RECORD OF POSSIBLE FUTURES</p><h1>The experiment <em>library.</em></h1><p className="page-intro">Every run is saved automatically on your local server. This browser’s guest key gives you access. Keep the key to retain access; export JSON to preserve a portable copy.</p>{error && <p role="alert" className="error">{error}</p>}{loading ? <p>Loading experiments…</p> : items.length ? <div className="library-list">{items.map(item => <article className="experiment-row" key={item.id}><div><h2>{item.name}</h2><p>{new Date(item.created_at).toLocaleDateString()} · {item.config.parameters.restriction}% restriction · {item.config.runs} runs · {item.config.days} days</p></div><div><span className="tag">{item.status}</span><Link href={`/simulator?id=${item.id}`} className="button subtle">Open</Link><button className="icon-button" aria-label={`Delete experiment from ${item.created_at}`} disabled={['queued','running'].includes(item.status)} onClick={() => remove(item)}><Trash2 size={15}/></button></div></article>)}</div> : !error && <div className="empty-state"><p>No experiments yet. Your first question is the starting point.</p><Link className="button primary" href="/simulator">Create an experiment</Link></div>}</main></>;
}
