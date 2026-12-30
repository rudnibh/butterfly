'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GitFork, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { Experiment, Parameters } from '@/lib/types';

interface ForkModalProps {
  parent: Experiment;
  forkDay: number;
  maxDay: number;
  onClose: () => void;
  onForked?: (child: Experiment) => void;
}

export function ForkModal({ parent, forkDay, maxDay, onClose, onForked }: ForkModalProps) {
  const router = useRouter();
  const safeDay = Math.min(Math.max(0, forkDay), Math.max(0, maxDay - 1));
  const [day, setDay] = useState(safeDay);
  const [name, setName] = useState(`${parent.name.slice(0, 72)} · Branch D${safeDay}`);
  const [params, setParams] = useState<Parameters>(structuredClone(parent.config.parameters));
  const [submitting, setSubmitting] = useState(false);
  const [fracturing, setFracturing] = useState(false);
  const [error, setError] = useState('');

  const changes = (Object.keys(params) as (keyof Parameters)[]).filter(
    (k) => params[k] !== parent.config.parameters[k],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFracturing(true);
    setError('');
    try {
      const child = await api<Experiment>(`/experiments/${parent.id}/fork`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim() || `${parent.name.slice(0, 72)} · Branch`,
          fork_day: day,
          parameters: params,
        }),
      });
      onForked?.(child);
      setTimeout(() => {
        router.push(`/compare?left=${parent.id}&right=${child.id}`);
      }, 320);
    } catch (err) {
      setFracturing(false);
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Fork timeline">
      {fracturing && <div className="fracture-line" aria-hidden="true" />}
      <form className="modal-card fork-modal" onSubmit={submit}>
        <div className="panel-heading">
          <GitFork size={16} />
          <h2>Fork timeline · Reality Split</h2>
          <button type="button" className="icon-button" aria-label="Close fork modal" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <p className="fork-intro">
          Days 0–{day} stay identical to <strong>{parent.name}</strong>. Adjust parameters below to
          compute an alternative future starting at day {day + 1}.
        </p>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="fork-row">
          <label>
            Branch name
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Fork day (0–{Math.max(0, maxDay - 1)})
            <input
              type="number"
              min={0}
              max={Math.max(0, maxDay - 1)}
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="fork-params">
          {(
            [
              { key: 'restriction', label: 'Car restriction (%)', min: 0, max: 100, step: 5 },
              { key: 'transit_capacity', label: 'Transit capacity (seats)', min: 0, max: 10000, step: 50 },
              { key: 'cycling', label: 'Cycling access (%)', min: 0, max: 100, step: 5 },
              { key: 'walking', label: 'Walking access (%)', min: 0, max: 100, step: 5 },
              { key: 'fuel_price', label: 'Fuel price index', min: 0.1, max: 5, step: 0.1 },
              { key: 'road_capacity', label: 'Road capacity (trips)', min: 0, max: 10000, step: 50 },
            ] as const
          ).map((spec) => {
            const changed = params[spec.key] !== parent.config.parameters[spec.key];
            return (
              <label key={spec.key} className={changed ? 'fork-param is-changed' : 'fork-param'}>
                <span>
                  {spec.label}
                  {changed && <small>was {parent.config.parameters[spec.key]}</small>}
                </span>
                <input
                  type="number"
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  value={params[spec.key]}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, [spec.key]: Number(e.target.value) }))
                  }
                />
              </label>
            );
          })}
        </div>

        <div className="fork-footer">
          <span className="fork-meta">
            {changes.length
              ? `${changes.length} parameter${changes.length > 1 ? 's' : ''} modified (${changes.join(', ')})`
              : 'No changes yet — branch will verify exact parent parity'}
          </span>
          <div className="fork-actions">
            <button type="button" className="button subtle" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={submitting}>
              <GitFork size={15} /> {submitting ? 'Splitting reality…' : 'Create branch & compare'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
