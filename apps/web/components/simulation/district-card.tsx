'use client';
import { X } from 'lucide-react';
import { SHARED_LAYOUT, type DistrictId } from '@/components/city/procedural';
import type { DistrictSummary } from '@/lib/types';
import { fmt } from './constants';

export function DistrictCard({
  districtId,
  stats,
  hasEngineData,
  day,
  onClose,
  onFocus,
}: {
  districtId: DistrictId;
  stats?: Partial<DistrictSummary>;
  hasEngineData: boolean;
  day: number;
  onClose: () => void;
  onFocus: () => void;
}) {
  const geo = SHARED_LAYOUT.districts.find((d) => d.id === districtId);
  if (!geo) return null;

  return (
    <div className="district-card" role="dialog" aria-label={`${geo.name} details`}>
      <div className="district-card-head">
        <div>
          <span className="district-kind" style={{ color: geo.accent }}>
            {geo.kind.toUpperCase()}
          </span>
          <h3>{geo.name}</h3>
        </div>
        <button type="button" className="icon-button" aria-label="Close district panel" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      {hasEngineData && stats && stats.population !== undefined ? (
        <dl className="district-stats">
          <div>
            <dt>Residents</dt>
            <dd>{fmt(stats.population)}</dd>
          </div>
          <div>
            <dt>Emissions (day {day})</dt>
            <dd>{fmt(stats.emissions ?? 0)} kg</dd>
          </div>
          <div>
            <dt>Avg commute</dt>
            <dd>{stats.accessibility === 0 ? 'N/A' : `${fmt(stats.commute ?? 0)} min`}</dd>
          </div>
          <div>
            <dt>Trips served</dt>
            <dd>{fmt(stats.accessibility ?? 0)}%</dd>
          </div>
          <div>
            <dt>Car / Transit</dt>
            <dd>
              {fmt(stats.car ?? 0)} / {fmt(stats.transit ?? 0)}
            </dd>
          </div>
          <div>
            <dt>Unmet trips</dt>
            <dd className={(stats.unmet ?? 0) > 0 ? 'unfavorable' : 'favorable'}>
              {fmt(stats.unmet ?? 0)}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="district-empty">
          Run a simulation (or open a carless-0.2.0 result) to inspect computed district metrics.
        </p>
      )}
      <div className="district-card-actions">
        <button type="button" className="button subtle" onClick={onFocus}>
          Focus camera
        </button>
      </div>
    </div>
  );
}
