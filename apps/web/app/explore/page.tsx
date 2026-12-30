import Link from 'next/link';
import { ArrowUpRight, Route } from 'lucide-react';
import { Nav } from '@/components/brand';

const UPCOMING = [
  { num: '02', name: 'The Remote Revolution', desc: 'Office occupancy, remote work efficiency, commuting drop, and residential energy demand.' },
  { num: '03', name: 'The Green Metropolis', desc: 'Canopy expansion, cooling trade-offs, water demand, and land-conversion constraints.' },
  { num: '04', name: 'Seven Days Offline', desc: 'Service resilience, outage duration, operational backlog accumulation, and recovery speed.' },
  { num: '05', name: 'The Four-Day University', desc: 'Lecture compression, classroom utilization, faculty load, and student commuting.' },
  { num: '06', name: 'The Free Transit Experiment', desc: 'Zero-fare ridership shift, fleet saturation, wait times, and operating subsidy.' },
];

export default function Explore() {
  return (
    <>
      <Nav active="explore" />
      <main className="page-content">
        <p className="eyebrow">CHOOSE YOUR STARTING POINT</p>
        <h1>
          Every world begins
          <br />
          with a <em>what if.</em>
        </h1>
        <p className="page-intro">
          A collection of synthetic systems to explore, question, and reshape. Start with our
          implemented agent-based transport model.
        </p>

        <article className="scenario-card">
          <div>
            <span className="tag">01 · AVAILABLE · CARLESS-0.2.0</span>
            <h2>The Carless City</h2>
            <p>
              Trade private cars for public space. Explore how transport access, limited transit
              capacity, lagged BPR congestion, and 5 synthetic districts reshape daily journeys.
            </p>
            <p className="meta-line">
              Seeded populations · Paired Monte Carlo runs · District inspection · Daily playback
            </p>
            <Link href="/simulator" className="button primary">
              Open experiment <ArrowUpRight size={18} />
            </Link>
          </div>
          <div className="scenario-art">
            <Route strokeWidth={0.6} />
          </div>
        </article>

        <h2 className="section-heading">Planned scenarios</h2>
        <div className="upcoming-grid">
          {UPCOMING.map((item) => (
            <article className="upcoming-card" key={item.num}>
              <span className="planned-badge">{item.num} · PLANNED</span>
              <h3>{item.name}</h3>
              <p>{item.desc}</p>
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
