'use client';

export function Sparkline({
  values,
  day,
  color = '#b8a1ff',
}: {
  values: number[];
  day: number;
  color?: string;
}) {
  if (!values.length) return null;
  const max = Math.max(...values, 1e-6);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1e-6);
  const w = 120;
  const h = 24;
  const x = (i: number) => (i / Math.max(values.length - 1, 1)) * w;
  const y = (v: number) => h - 3 - ((v - min) / span) * (h - 6);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const cx = x(Math.min(day, values.length - 1));
  const cy = y(values[Math.min(day, values.length - 1)]);

  return (
    <svg className="metric-sparkline" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="1.6" opacity="0.7" points={pts} />
      <circle cx={cx} cy={cy} r="2.6" fill={color} />
    </svg>
  );
}
