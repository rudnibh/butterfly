import { Nav } from '@/components/brand';

const SECTIONS = [
  [
    'SYNTHETIC',
    'A population of individual choices',
    'Each synthetic resident requests one one-way journey per day. Distances are sampled from a clipped log-normal distribution (log-mean 1.5, log-standard-deviation 0.65; 0.2–30 km). Fixed individual mode preferences are normal with standard deviation 0.7. Available modes are selected with a numerically stable softmax.',
    'U = −0.08 × minutes − 0.3 × cost + individual preference',
  ],
  [
    'SYNTHETIC',
    'Five deterministic synthetic districts',
    'Residents are assigned to Civic Core, Midtown Commercial, Westside Commons, Harbor Residential, or North Ridge using a separate seeded stream (process 3) weighted by trip distance — outer districts skew toward longer commutes while central districts skew shorter. This preserves city-wide random draws and supports honest district-level metrics without claiming road-network routing.',
    'district ~ Categorical(w(distance_norm)) · SeedSequence([seed, run, 3, 0])',
  ],
  [
    'ILLUSTRATIVE ASSUMPTION',
    'Availability before preference',
    'Restriction gradually removes car access over the implementation period. Cycling requires access and a trip of at most 12 km; walking requires access and at most 3 km. Transit admits up to its daily capacity using a seeded random allocation. Rejected passengers are recorded as unmet trips. No demand disappears.',
    'car + transit + cycling + walking + unmet = population',
  ],
  [
    'ILLUSTRATIVE BPR-STYLE ASSUMPTION',
    'A delayed congestion feedback',
    'Car travel time uses the previous day’s car volume, avoiding a circular same-day equation. Speeds before congestion are 30 km/h for cars, 20 km/h for transit, 14 km/h cycling, and 4.5 km/h walking. Transit includes an 8-minute wait. Day zero starts with no inherited traffic. Zero road capacity makes cars unavailable.',
    'car time = distance / 30 × 60 × [1 + 0.15 × (previous car trips / road capacity)⁴]',
  ],
  [
    'ILLUSTRATIVE ASSUMPTION',
    'Emissions and costs',
    'Passenger-kilometers are multiplied by illustrative occupancy-adjusted emission factors. These exclude manufacturing and infrastructure. Car cost is 0.25 credits/km times the fuel price index; transit costs 1.5 credits/trip. Walking and cycling have zero modeled monetary cost.',
    'kg/day = car passenger-km × 0.192 + transit passenger-km × 0.065',
  ],
  [
    'ILLUSTRATIVE PROXY',
    'Access and commercial activity',
    'Commute time averages served trips only; it is undefined when no journeys are served. The engine stores zero for this case and the interface shows N/A when all runs have zero served trips. Always inspect unmet demand alongside commute time. Activity is a bounded illustrative access-and-time proxy, not a forecast of revenue or productivity.',
    'activity = 100 × served fraction × exp(−mean commute / 120)',
  ],
  [
    'METHODOLOGY',
    'Paired possible futures',
    'The baseline has zero car restriction. Every other setting is held equal, so differences isolate the restriction intervention under the selected infrastructure. Day zero is shared. Independent NumPy SeedSequence streams use seed, run index, process, and day. The baseline and intervention use common random numbers.',
    'stream = SeedSequence([root seed, run index, process, day])',
  ],
  [
    'UNCERTAINTY',
    'What the uncertainty means',
    'The band is the empirical 5th–95th percentile across runs. It reflects synthetic population and behavior variation, not parameter uncertainty or a confidence interval for the mean. Monte Carlo standard errors are included in exported data. More runs improve sampling precision, not real-world accuracy.',
    'MC standard error = sample standard deviation / √runs',
  ],
  [
    'LIMITATIONS',
    'Verification is not validation',
    'Automated tests check reproducibility, conservation, district sums, capacity limits, boundary behavior, paired baseline equivalence, checkpoint replay, and Alembic migrations. These verify the implementation. No real-world calibration or predictive validation has been performed. Geographic road routing, inter-day queues, and return trips are outside carless-0.2.0.',
    'Model version: carless-0.2.0 · Synthetic dataset version: 2',
  ],
];

export default function Methodology() {
  return (
    <>
      <Nav active="methodology" />
      <main className="page-content">
        <p className="eyebrow">TRANSPARENCY IS PART OF THE EXPERIMENT</p>
        <h1>
          A model, <em>with its limits.</em>
        </h1>
        <p className="page-intro">
          BUTTERFLY explores hypothetical systems. The Carless City model is a synthetic urban
          experiment, not a calibrated representation of a real place. Every coefficient below is
          labeled by assumption status.
        </p>
        {SECTIONS.map(([status, title, body, formula]) => (
          <section className="method-section" key={title}>
            <span className="tag">{status}</span>
            <h2>{title}</h2>
            <p>{body}</p>
            <div className="formula">{formula}</div>
          </section>
        ))}
      </main>
    </>
  );
}
