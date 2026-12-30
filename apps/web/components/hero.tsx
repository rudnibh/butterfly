'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  GitBranch,
  Layers,
  Route,
  Scan,
  Sparkles,
  Waves,
} from 'lucide-react';
import { Nav, Butterfly } from './brand';
import heroData from '@/data/hero-demos.json';

const City = dynamic(() => import('./city'), { ssr: false });

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

type HeroDemo = (typeof heroData.demos)[number];

const PLANNED_SCENARIOS = [
  { num: '02', name: 'The Remote Revolution', note: 'Planned · Phase 6' },
  { num: '03', name: 'The Green Metropolis', note: 'Planned · Phase 6' },
  { num: '04', name: 'Seven Days Offline', note: 'Planned · Phase 6' },
  { num: '05', name: 'The Four-Day University', note: 'Planned · Phase 6' },
  { num: '06', name: 'The Free Transit Experiment', note: 'Planned · Phase 6' },
];

export default function Hero() {
  const [selectedId, setSelectedId] = useState<string>('car-free');
  const active: HeroDemo =
    heroData.demos.find((d) => d.id === selectedId) ?? heroData.demos[0];

  const pop = active.config.parameters.population;
  const carShare = active.metrics.car.value / pop;
  const transitShare = active.metrics.transit.value / pop;
  const activeShare = (active.metrics.cycle.value + active.metrics.walk.value) / pop;
  const emissionDelta =
    active.metrics.emissions.baseline > 0
      ? ((active.metrics.emissions.value - active.metrics.emissions.baseline) /
          active.metrics.emissions.baseline) *
        100
      : 0;

  return (
    <>
      <Nav />
      <main className="landing">
        {/* HERO */}
        <section className="hero">
          <div className="orbital orbital-one" />
          <div className="orbital orbital-two" />
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="tiny-line" /> INTERACTIVE REALITY SIMULATOR
            </p>
            <h1>
              What if
              <br />
              everything
              <br />
              <em>changed?</em>
            </h1>
            <p className="hero-description">
              Change one decision. Simulate thousands of possible futures.
              <br />
              Discover the consequences you never saw coming.
            </p>
            <div className="hero-actions">
              <Link className="button primary" href={`/simulator?preset=${active.id}`}>
                Explore a Reality <ArrowUpRight size={18} />
              </Link>
              <a className="text-link" href="#the-decision">
                How It Works
              </a>
            </div>

            {/* Engine-backed interactive demonstration */}
            <div className="hero-demo-box" aria-label="Precomputed engine demonstration">
              <div className="hero-demo-label">
                <Sparkles size={13} aria-hidden="true" />
                <span>PRECOMPUTED ENGINE DEMONSTRATION · {heroData.model_version}</span>
              </div>
              <div className="hero-demo-tabs" role="tablist" aria-label="Hero city scenarios">
                {heroData.demos.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    role="tab"
                    aria-selected={demo.id === active.id}
                    className={demo.id === active.id ? 'demo-tab is-active' : 'demo-tab'}
                    onClick={() => setSelectedId(demo.id)}
                  >
                    {demo.label}
                  </button>
                ))}
              </div>
              <div className="hero-demo-metrics">
                <div>
                  <span>Emissions</span>
                  <strong>
                    {fmt(active.metrics.emissions.value)}
                    <small>kg/day</small>
                  </strong>
                  <em className={emissionDelta < 0 ? 'favorable' : ''}>
                    {emissionDelta === 0
                      ? 'baseline'
                      : `${emissionDelta > 0 ? '+' : ''}${fmt(emissionDelta)}%`}
                  </em>
                </div>
                <div>
                  <span>Avg commute</span>
                  <strong>
                    {fmt(active.metrics.commute.value)}
                    <small>min</small>
                  </strong>
                </div>
                <div>
                  <span>Unmet trips</span>
                  <strong className={active.metrics.unmet.value > 0 ? 'unfavorable' : 'favorable'}>
                    {fmt(active.metrics.unmet.value)}
                    <small>/ {pop}</small>
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="hero-world">
            <City
              traffic={carShare}
              transitShare={transitShare}
              activeShare={activeShare}
              activity={active.metrics.activity.value}
              districtSnapshot={active.districts}
              running
              heroMode
              layer={active.id === 'active-transit' ? 'green' : 'standard'}
            />
            <div className="world-caption">
              <span className="crosshair">+</span>
              <div>
                {active.label.toUpperCase()}
                <small>
                  {active.short} · seed {heroData.seed} · {heroData.runs} paired runs (day 30)
                </small>
              </div>
              <span className="world-coordinates">
                SYNTHETIC
                <br />
                5 DISTRICTS
                <br />
                ILLUSTRATIVE
              </span>
            </div>
          </div>

          <div className="hero-bottom">
            <span>A SMALL CHANGE IS ONLY THE BEGINNING</span>
            <span>SCROLL TO EXPLORE ↓</span>
          </div>
        </section>

        {/* SECTION 1 — THE DECISION */}
        <section id="the-decision" className="story">
          <p className="eyebrow">01 / THE DECISION</p>
          <h2>
            Every future begins
            <br />
            <span>with a decision.</span>
          </h2>
          <div className="decision-visual" aria-hidden="true">
            <div className="decision-origin">
              <Butterfly size={44} animate />
              <span>INITIAL STATE · DAY 00</span>
            </div>
            <svg viewBox="0 0 760 170" className="branch-svg">
              <path d="M60 85 C220 85, 240 28, 430 28 L700 28" stroke="#91a7ff" strokeWidth="1.6" fill="none" strokeDasharray="4 4" />
              <path d="M60 85 C220 85, 260 85, 700 85" stroke="#ff939f" strokeWidth="1.8" fill="none" />
              <path d="M60 85 C220 85, 240 142, 430 142 L700 142" stroke="#7de8c2" strokeWidth="2.2" fill="none" />
              <circle cx="60" cy="85" r="7" fill="#b8a1ff" />
              <circle cx="700" cy="28" r="5" fill="#91a7ff" />
              <circle cx="700" cy="85" r="5" fill="#ff939f" />
              <circle cx="700" cy="142" r="5" fill="#7de8c2" />
            </svg>
            <div className="branch-labels">
              <span className="b-base">Baseline · {fmt(heroData.demos[0].metrics.emissions.value)} kg/day</span>
              <span className="b-car">Restrict cars only · {fmt(heroData.demos[1].metrics.unmet.value)} unmet</span>
              <span className="b-active">Restrict + transit & active · {fmt(heroData.demos[2].metrics.unmet.value)} unmet</span>
            </div>
          </div>
          <div className="story-grid">
            <article>
              <GitBranch />
              <h3>One intervention</h3>
              <p>
                Restrict private cars, resize transit capacity, or expand cycling and pedestrian
                corridors — every coefficient stays visible and editable.
              </p>
            </article>
            <article>
              <Waves />
              <h3>Many possible outcomes</h3>
              <p>
                Independent seeded populations reveal empirical outcome ranges, never hiding
                variance behind a single deterministic line.
              </p>
            </article>
            <article>
              <Scan />
              <h3>Every number, explainable</h3>
              <p>
                Paired common random numbers isolate your policy change against an otherwise
                identical baseline city.
              </p>
            </article>
          </div>
        </section>

        {/* SECTION 2 — THE RIPPLE */}
        <section className="scenario-feature">
          <div>
            <p className="eyebrow">02 / THE RIPPLE</p>
            <h2>
              Change a street.
              <br />
              <em>Trace the cascade.</em>
            </h2>
            <p>
              In the Carless City model, yesterday&apos;s vehicle volume drives today&apos;s BPR
              congestion factor. Restricting cars shifts demand into transit, cycling, and walking
              — exposing hard capacity bottlenecks instead of hiding them.
            </p>
            <Link className="button subtle" href="/methodology">
              Inspect the equations <ArrowRight size={16} />
            </Link>
          </div>
          <div className="ripple-chain" aria-label="Model causal chain">
            <div className="ripple-step"><span>01</span><strong>Private car restriction</strong><em>− car availability</em></div>
            <div className="ripple-step"><span>02</span><strong>Lagged congestion (t − 1)</strong><em>BPR feedback loop</em></div>
            <div className="ripple-step"><span>03</span><strong>Mode reallocation</strong><em>softmax choice shift</em></div>
            <div className="ripple-step"><span>04</span><strong>Hard transit ceiling</strong><em>overflow → unmet trips</em></div>
            <div className="ripple-step"><span>05</span><strong>Emissions & activity</strong><em>computed daily output</em></div>
          </div>
        </section>

        {/* SECTION 3 — THE POSSIBILITIES */}
        <section className="story possibilities-section">
          <p className="eyebrow">03 / THE POSSIBILITIES</p>
          <h2>
            Three computed futures.
            <br />
            <span>Same city, same seed.</span>
          </h2>
          <p className="section-sub">
            All three realities below share seed {heroData.seed}, {pop} synthetic residents, and{' '}
            {heroData.runs} paired Monte Carlo runs at day {heroData.days}.
          </p>
          <div className="possibilities-grid">
            {heroData.demos.map((demo) => {
              const eDiff =
                demo.metrics.emissions.baseline > 0
                  ? ((demo.metrics.emissions.value - demo.metrics.emissions.baseline) /
                      demo.metrics.emissions.baseline) *
                    100
                  : 0;
              return (
                <Link
                  href={`/simulator?preset=${demo.id}`}
                  className={demo.id === active.id ? 'possibility-card is-highlighted' : 'possibility-card'}
                  key={demo.id}
                  onMouseEnter={() => setSelectedId(demo.id)}
                >
                  <div className="poss-top">
                    <span className="tag">{demo.short}</span>
                    <ArrowUpRight size={16} />
                  </div>
                  <h3>{demo.label}</h3>
                  <p>{demo.description}</p>
                  <dl className="poss-stats">
                    <div>
                      <dt>Emissions</dt>
                      <dd>{fmt(demo.metrics.emissions.value)} kg</dd>
                      <small className={eDiff < 0 ? 'favorable' : ''}>
                        {eDiff === 0 ? '0%' : `${fmt(eDiff)}%`}
                      </small>
                    </div>
                    <div>
                      <dt>Unmet</dt>
                      <dd className={demo.metrics.unmet.value > 0 ? 'unfavorable' : 'favorable'}>
                        {fmt(demo.metrics.unmet.value)}
                      </dd>
                      <small>trips/day</small>
                    </div>
                    <div>
                      <dt>Activity</dt>
                      <dd>{fmt(demo.metrics.activity.value)}</dd>
                      <small>index</small>
                    </div>
                  </dl>
                  <svg viewBox="0 0 180 38" className="mini-spark" aria-hidden="true">
                    <polyline
                      fill="none"
                      stroke={demo.id === 'active-transit' ? '#7de8c2' : demo.id === 'car-free' ? '#ff939f' : '#91a7ff'}
                      strokeWidth="2"
                      points={demo.emissionsSeries
                        .map((v, i) => `${(i / (demo.emissionsSeries.length - 1)) * 180},${34 - (v / 850) * 30}`)
                        .join(' ')}
                    />
                  </svg>
                </Link>
              );
            })}
          </div>
        </section>

        {/* SECTION 4 — THE SCIENCE */}
        <section className="scenario-feature science-section">
          <div>
            <p className="eyebrow">04 / THE SCIENCE</p>
            <h2>
              Transparent models.
              <br />
              <em>Honest uncertainty.</em>
            </h2>
            <p>
              Percentile bands show synthetic resident variability across runs — not forecast
              confidence. Real-world calibration is not claimed, and every equation is documented
              plainly.
            </p>
          </div>
          <div className="science-cards">
            <div>
              <Layers size={18} />
              <strong>Vectorized NumPy Agents</strong>
              <span>Independent SeedSequence streams per run, process, and day.</span>
            </div>
            <div>
              <Activity size={18} />
              <strong>Paired Common Random Numbers</strong>
              <span>Baseline and intervention share identical residents and noise.</span>
            </div>
          </div>
        </section>

        {/* SECTION 5 — EXPLORE SCENARIOS */}
        <section className="story">
          <p className="eyebrow">05 / SCENARIO LAB</p>
          <h2>
            Start with one world.
            <br />
            <span>Expand from there.</span>
          </h2>
          <div className="scenario-preview-grid">
            <Link href="/simulator" className="scenario-card landing-scenario-primary">
              <div>
                <span className="tag">01 · AVAILABLE NOW</span>
                <h3>The Carless City</h3>
                <p>
                  Model phased car restrictions, transit ceilings, cycling/walking access,
                  emissions, and 5 synthetic districts.
                </p>
                <span className="button primary">
                  Open workspace <ArrowUpRight size={16} />
                </span>
              </div>
              <div className="scenario-art">
                <Route strokeWidth={0.7} />
              </div>
            </Link>
            <div className="planned-list">
              {PLANNED_SCENARIOS.map((item) => (
                <div className="planned-row" key={item.num}>
                  <span className="planned-num">{item.num}</span>
                  <strong>{item.name}</strong>
                  <span className="planned-badge">{item.note}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="final-cta">
          <Butterfly size={48} />
          <h2>Which future will you create?</h2>
          <p>All simulations run locally on the Python engine. Zero external APIs required.</p>
          <Link className="button primary" href="/simulator">
            Launch Simulator <ArrowUpRight size={18} />
          </Link>
        </section>
      </main>
      <footer>
        <span className="brand">BUTTERFLY</span>
        <span>A laboratory for questions. Not a prediction of the world.</span>
        <Link href="/methodology">Model notes</Link>
      </footer>
    </>
  );
}
