'use client';
import { Butterfly } from '@/components/brand';

export function LoadingStage({
  status,
  completed,
  total,
  onCancel,
}: {
  status: string;
  completed: number;
  total: number;
  onCancel: () => void;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const stage =
    status === 'queued'
      ? 'Initializing simulation environment'
      : completed === 0
        ? 'Generating synthetic populations'
        : completed < total
          ? 'Executing paired Monte Carlo runs'
          : 'Aggregating outcomes and districts';

  return (
    <div className="loading-stage" role="status" aria-live="polite">
      <Butterfly size={54} animate />
      <span className="loading-eyebrow">
        {stage.toUpperCase()} · {pct}%
      </span>
      <strong>
        {completed} / {total} paired runs completed
      </strong>
      <div className="loading-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      <button type="button" className="text-link" onClick={onCancel}>
        Cancel experiment
      </button>
    </div>
  );
}
