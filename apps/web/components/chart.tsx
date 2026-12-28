import type { Statistic } from '@/lib/types';
export function Chart({ actual, baseline, day }: { actual: Statistic; baseline: Statistic; day: number }) {
  const max = Math.max(...actual.p95, ...baseline.mean, 1);
  const width = 560, height = 110;
  const x = (i: number) => i / Math.max(actual.mean.length - 1, 1) * width;
  const y = (value: number) => height - value / max * (height - 10);
  const line = (values: number[]) => values.map((value, i) => `${x(i)},${y(value)}`).join(' ');
  const band = [...actual.p95.map((value, i) => `${x(i)},${y(value)}`), ...actual.p05.map((value, i) => `${x(i)},${y(value)}`).reverse()].join(' ');
  return <svg className="metric-chart" viewBox={`0 0 ${width} ${height + 5}`} role="img" aria-label="Computed daily mean and 5th–95th percentile outcome band; dashed line is baseline"><polygon points={band} fill="#b8a1ff" opacity="0.12"/><polyline points={line(baseline.mean)} fill="none" stroke="#768197" strokeWidth="2" strokeDasharray="5 5"/><polyline points={line(actual.mean)} fill="none" stroke="#b8a1ff" strokeWidth="2"/><line x1={x(day)} x2={x(day)} y1="0" y2={height} stroke="#f2f4fa" opacity="0.3"/><circle cx={x(day)} cy={y(actual.mean[day])} r="4" fill="#b8a1ff"/></svg>;
}
