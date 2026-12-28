'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CircleHelp, Download, Layers, Map, Pause, Play, RotateCcw, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import { Nav, Butterfly } from './brand';
import { Chart } from './chart';
import { api, download } from '@/lib/api';
import { Configuration, defaults, Experiment, Parameters, Result } from '@/lib/types';
const City = dynamic(() => import('./city'), { ssr: false });
const controls: { key: keyof Parameters; label: string; min: number; max: number; step: number; unit: string; help: string }[] = [
  { key: 'restriction', label: 'Private car restriction', min: 0, max: 100, step: 5, unit: '%', help: 'Share of residents losing access to private cars, phased in over the implementation period.' },
  { key: 'transit_capacity', label: 'Public transit capacity', min: 0, max: 10000, step: 50, unit: 'seats/day', help: 'Maximum daily transit trips. Excess passengers become unmet demand.' },
  { key: 'cycling', label: 'Cycling infrastructure', min: 0, max: 100, step: 5, unit: '%', help: 'Share of residents with cycling access. Journeys longer than 12 km are excluded.' },
  { key: 'walking', label: 'Pedestrian infrastructure', min: 0, max: 100, step: 5, unit: '%', help: 'Share with safe walking access for trips up to 3 km.' },
];
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
export default function Studio() {
  const [config, setConfig] = useState<Configuration>(structuredClone(defaults));
  const [job, setJob] = useState<Experiment | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [map, setMap] = useState(false);
  const [layer, setLayer] = useState('standard');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState('emissions');
  const loading = useRef(false);
  const busy = pending || job?.status === 'running' || job?.status === 'queued';
  const horizon = result?.config.days ?? config.days;
  const load = useCallback(async (id: string) => {
    const record = await api<Experiment>(`/experiments/${id}`); setJob(record);
    if (record.status === 'completed') { const data = await api<Result>(`/experiments/${id}/results`); setResult(data); setConfig(data.config); setDay(data.config.days); }
    else if (record.status === 'failed') setError(record.error || 'Experiment failed.');
    return record;
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) { loading.current = true; load(id).catch(e => setError(e.message)).finally(() => { loading.current = false; }); }
  }, [load]);
  useEffect(() => {
    if (!job || !['running', 'queued'].includes(job.status)) return;
    const timer = setInterval(async () => {
      if (loading.current) return;
      loading.current = true;
      try { await load(job.id); } catch (e) { setError((e as Error).message); } finally { loading.current = false; }
    }, 700);
    return () => clearInterval(timer);
  }, [job, load]);
  useEffect(() => {
    if (!playing || !result) return;
    const timer = setInterval(() => setDay(d => { if (d >= horizon) { setPlaying(false); return d; } return d + 1; }), 800 / speed);
    return () => clearInterval(timer);
  }, [playing, horizon, speed, result]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input,select,textarea,button,a,[contenteditable]')) return;
      if (event.code === 'Space' && result) { event.preventDefault(); setPlaying(p => !p); }
      if (event.code === 'ArrowLeft') { event.preventDefault(); setDay(d => Math.max(0, d - 1)); }
      if (event.code === 'ArrowRight') { event.preventDefault(); setDay(d => Math.min(horizon, d + 1)); }
      if (event.key.toLowerCase() === 'm') setMap(m => !m);
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, [result, horizon]);
  const update = (key: keyof Parameters, value: number) => setConfig(c => ({ ...c, parameters: { ...c.parameters, [key]: value } }));
  async function run() {
    setPending(true); setError(''); setPlaying(false);
    try {
      const created = await api<Experiment>('/experiments', { method: 'POST', body: JSON.stringify({ config }) });
      setResult(null); setDay(0); setJob(created);
      window.history.replaceState(null, '', `/simulator?id=${created.id}`);
    } catch (e) { setError((e as Error).message); } finally { setPending(false); }
  }
  async function cancel() { if (!job) return; try { setJob(await api<Experiment>(`/experiments/${job.id}/cancel`, { method: 'POST' })); } catch (e) { setError((e as Error).message); } }
  function csv() {
    if (!result) return;
    const names = Object.keys(result.metrics);
    const rows = ['day,reality,metric,unit,mean,p05,p95,mcse'];
    for (let d = 0; d <= result.config.days; d++) for (const reality of ['baseline', 'intervention'] as const) for (const name of names) { const s = result.series[reality][name]; rows.push([d, reality, name, result.metrics[name].unit, s.mean[d], s.p05[d], s.p95[d], s.mcse[d]].join(',')); }
    download('butterfly-results.csv', rows.join('\n'), 'text/csv');
  }
  const values = result?.series.intervention;
  const dirty = !!result && JSON.stringify(config) !== JSON.stringify(result.config);
  return <div className="studio-shell"><Nav active="simulator"/><div className="workspace-heading"><div><Link href="/explore" className="eyebrow">EXPERIMENT LAB / TRANSPORT SYSTEMS</Link><h1>The Carless City <span>01</span></h1></div><div className="workspace-actions"><span className="status">{busy ? 'COMPUTING' : result ? 'SAVED LOCALLY' : 'READY TO EXPLORE'}</span><button className="button subtle" disabled={!result} onClick={csv}><Download size={15}/> Export CSV</button><button className="icon-button" title="Export reproducibility package" aria-label="Export reproducibility package" disabled={!result} onClick={() => download('butterfly-experiment.json', JSON.stringify(result, null, 2))}><Download size={17}/></button></div></div>
  {error && <div className="error" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
  <main className="workspace"><aside className="intervention-panel"><div className="panel-heading"><SlidersHorizontal size={16}/><h2>Intervention studio</h2><button className="icon-button" title="Reset defaults" aria-label="Reset defaults" disabled={busy} onClick={() => setConfig(structuredClone(defaults))}><RotateCcw size={15}/></button></div><p className="panel-intro">What if the streets belonged<br/>to people again?</p><fieldset disabled={busy} className="controls">{controls.map(c => <div className="control" key={c.key}><div className="control-label"><label htmlFor={c.key}>{c.label}</label><span title={c.help}><CircleHelp size={13}/></span></div><div className="control-value"><input aria-label={`${c.label} value`} type="number" min={c.min} max={c.max} step={c.step} value={config.parameters[c.key]} onChange={e => update(c.key, Number(e.target.value))}/><span>{c.unit}</span></div><input id={c.key} type="range" min={c.min} max={c.max} step={c.step} value={config.parameters[c.key]} onChange={e => update(c.key, Number(e.target.value))} aria-describedby={`${c.key}-note`}/><div className="range-labels"><span>{c.min}</span><span>{c.max}</span></div><p id={`${c.key}-note`} className="parameter-note">{c.key === 'restriction' ? 'Baseline: 0% restriction' : 'Held equal in paired baseline'} · Illustrative assumption</p></div>)}
  <details className="advanced"><summary>Advanced assumptions & execution</summary>{([{key:'population',label:'Residents',min:0,max:10000},{key:'road_capacity',label:'Road capacity (trips/day)',min:0,max:10000},{key:'implementation_days',label:'Implementation days',min:1,max:90},{key:'fuel_price',label:'Fuel price index',min:0.1,max:5}] as const).map(c => <label key={c.key}>{c.label}<input type="number" min={c.min} max={c.max} step={c.key === 'fuel_price' ? 0.1 : 1} value={config.parameters[c.key]} onChange={e => update(c.key, Number(e.target.value))}/></label>)}{(['seed','days','runs'] as const).map(k => <label key={k}>{k}<input type="number" value={config[k]} min={k === 'seed' ? 0 : k === 'runs' ? 2 : 1} max={k === 'seed' ? 4294967295 : k === 'runs' ? 200 : 90} onChange={e => setConfig(c => ({ ...c, [k]: Number(e.target.value) }))}/></label>)}</details></fieldset><div className="run-section"><div className="run-meta"><span>{config.runs} paired runs</span><span>{config.days} days</span><span>seed {config.seed}</span></div><button className="button primary run-button" disabled={busy} onClick={run}><Butterfly size={20}/>{busy ? `Sampling futures · ${job?.completed ?? 0}/${config.runs}` : 'Run simulation'}</button>{busy && <><progress value={job?.completed ?? 0} max={config.runs}/><button className="text-link" onClick={cancel}>Cancel experiment</button></>}<p className="parameter-note">{dirty ? 'Parameters changed. Run again to update outcomes.' : 'Hypothetical experiment · all coefficients illustrative'}</p></div></aside>
  <section className="world-panel" aria-label="City visualization"><div className="scene-toolbar"><span className="eyebrow">SYNTHETIC CITY / OVERVIEW</span><div><button className="icon-button" aria-label="Toggle 2D map" title="Toggle 2D map" aria-pressed={map} onClick={() => setMap(m => !m)}><Map size={17}/></button><button className="icon-button" aria-label="Toggle road emphasis" title="Toggle road emphasis" aria-pressed={layer === 'traffic'} onClick={() => setLayer(l => l === 'standard' ? 'traffic' : 'standard')}><Layers size={17}/></button></div></div><div className="city-canvas"><City traffic={values ? values.car.mean[day] / Math.max(result!.config.parameters.population, 1) : 0} activity={values?.activity.mean[day] ?? 0} running={playing} map={map} layer={layer}/></div><div className="scene-caption"><span className="crosshair">+</span><span>{result ? 'Representative traffic reflects computed car share' : 'Your city is ready. Introduce a change to begin.'}<small>Illustrative geometry · drag to orbit · scroll to zoom</small></span></div><div className="chart-panel"><div className="chart-heading"><label htmlFor="chart-metric">Outcome trajectory</label><select id="chart-metric" value={selectedMetric} onChange={e => setSelectedMetric(e.target.value)}>{['emissions','commute','unmet','accessibility','activity'].map(k => <option key={k} value={k}>{result?.metrics[k].label ?? ({emissions:'Transport emissions',commute:'Average commute',unmet:'Unmet trips',accessibility:'Trips served',activity:'Commercial activity'}[k])}</option>)}</select></div>{result ? <><Chart actual={result.series.intervention[selectedMetric]} baseline={result.series.baseline[selectedMetric]} day={day}/><div className="chart-legend"><span>━━ Intervention</span><span>┄┄ Baseline</span><span>Band: 5th–95th percentile</span></div><details className="data-table"><summary>View daily data</summary><div><table><thead><tr><th>Day</th><th>Baseline</th><th>Intervention</th><th>P05–P95</th></tr></thead><tbody>{result.series.intervention[selectedMetric].mean.map((v,i) => <tr key={i}><td>{i}</td><td>{fmt(result.series.baseline[selectedMetric].mean[i])}</td><td>{fmt(v)}</td><td>{fmt(result.series.intervention[selectedMetric].p05[i])}–{fmt(result.series.intervention[selectedMetric].p95[i])}</td></tr>)}</tbody></table></div></details></> : <div className="chart-empty"><span>No futures sampled yet</span><small>Your computed trajectory will appear here.</small></div>}</div></section>
  <aside className="outcomes-panel"><div className="panel-heading"><span className="live-dot"/><h2>Simulated outcomes</h2></div><p className="outcomes-subtitle">{result ? `DAY ${day} · ${result.config.runs} SAMPLED FUTURES` : 'AWAITING YOUR FIRST EXPERIMENT'}</p>{['commute','emissions','accessibility','unmet','activity'].map((key) => { const metric = result?.metrics[key]; const stat = values?.[key]; const val = stat?.mean[day]; const baseline = result?.series.baseline[key].mean[day]; const delta = val !== undefined && baseline !== undefined ? val - baseline : null; const favorable = delta !== null && metric && (metric.direction === 'lower' ? delta < 0 : delta > 0); return <button className="outcome" key={key} onClick={() => setSelectedMetric(key)}><span className="metric-label">{metric?.label ?? ({commute:'Average commute',emissions:'Transport emissions',accessibility:'Trips served',unmet:'Unmet trips',activity:'Commercial activity'}[key])}</span><span className="metric-value">{val === undefined ? '—' : key === 'commute' && values?.accessibility.mean[day] === 0 ? 'N/A' : fmt(val)}<small>{metric?.unit}</small></span>{delta !== null && <><span className={delta === 0 ? 'delta' : favorable ? 'delta favorable' : 'delta unfavorable'}>{delta > 0 ? '+' : ''}{fmt(delta)} vs baseline {baseline ? `(${fmt(delta / baseline * 100)}%)` : ''}</span><span className="metric-interval">Outcome range {fmt(stat!.p05[day])}–{fmt(stat!.p95[day])}</span></>}</button>; })}<div className="model-note"><CircleHelp size={16}/><p>{result ? 'Ranges describe variation in synthetic agent behavior, not forecast accuracy.' : 'Results come from the Python engine. No prefilled outcomes.'}<Link href="/methodology">Understand the model</Link></p></div></aside></main>
  <section className="timeline" aria-label="Timeline playback"><div className="playback"><button aria-label="Rewind" className="icon-button" disabled={!result} onClick={() => { setDay(0); setPlaying(false); }}><RotateCcw size={16}/></button><button aria-label="Previous day" className="icon-button" disabled={!result || day === 0} onClick={() => setDay(d => d - 1)}><SkipBack size={16}/></button><button className="play-button" disabled={!result} aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (day === horizon) setDay(0); setPlaying(p => !p); }}>{playing ? <Pause size={17}/> : <Play size={17}/>}</button><button aria-label="Next day" className="icon-button" disabled={!result || day === horizon} onClick={() => setDay(d => d + 1)}><SkipForward size={16}/></button><select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{[0.5,1,2,5,10,50].map(v => <option key={v} value={v}>{v}×</option>)}</select></div><div className="timeline-track"><div><span>DAY 0 · INITIAL CONDITIONS</span><span>DAY {horizon}</span></div><input aria-label="Simulation day" type="range" disabled={!result} min="0" max={horizon} value={day} onChange={e => { setPlaying(false); setDay(Number(e.target.value)); }}/></div><div className="day-display"><span>SIMULATED TIME</span><strong>Day {String(day).padStart(2,'0')}</strong></div></section></div>;
}
