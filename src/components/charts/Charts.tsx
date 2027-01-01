import { useId } from 'react';
import { cn } from '../../lib/utils';

function smoothLine(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

function niceScale(rawMax: number, baseTicks = 4): { max: number; step: number } {
  const safe = Math.max(rawMax, 1);
  const candidates = [1, 2, 2.5, 5, 10];
  const stepFor = (ticks: number) => {
    const rough = (safe * 1.08) / ticks;
    const pow = 10 ** Math.floor(Math.log10(rough));
    let step = 10 * pow;
    for (const candidate of candidates) {
      if (candidate * pow >= rough) {
        step = candidate * pow;
        break;
      }
    }
    return step;
  };
  let ticks = Math.max(1, Math.round(baseTicks));
  let step = stepFor(ticks);
  // If the rounded ceiling leaves too much headroom, try one more interval for a tighter fit.
  if (step * ticks > safe * 1.35) {
    const finer = stepFor(ticks + 1);
    if (finer * (ticks + 1) <= safe * 1.45) {
      ticks += 1;
      step = finer;
    }
  }
  return { max: step * ticks, step };
}

export interface TrendSeries {
  name: string;
  color: string;
  values: number[];
  fill?: boolean;
  dashed?: boolean;
}

interface TrendChartProps {
  labels: string[];
  series: TrendSeries[];
  height?: number;
  className?: string;
  ariaLabel?: string;
  valueFormatter?: (value: number) => string;
  /** Lower bound of the y-axis domain. Defaults to 0. */
  yMin?: number;
}

export function TrendChart({
  labels,
  series,
  height = 250,
  className,
  ariaLabel = 'Trend chart',
  valueFormatter = (value) => `${value}`,
  yMin = 0,
}: TrendChartProps) {
  const uid = useId().replace(/:/g, '');
  const W = 720;
  const H = height;
  const margin = { top: 18, right: 18, bottom: 34, left: 42 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;
  const allValues = series.flatMap((entry) => entry.values);
  const dataMin = Math.min(...allValues, yMin);
  const domainMin = Math.min(yMin, dataMin);
  const rawMax = Math.max(...allValues, domainMin);
  const { max: span, step } = niceScale(Math.max(rawMax - domainMin, 1), 4);
  const max = domainMin + span;
  const tickCount = Math.max(1, Math.round(span / step));
  const count = Math.max(labels.length, ...series.map((entry) => entry.values.length));
  const xFor = (index: number) => {
    if (count <= 1) return margin.left + plotW / 2;
    return margin.left + (index / (count - 1)) * plotW;
  };
  const yFor = (value: number) => margin.top + (1 - (value - domainMin) / (max - domainMin)) * plotH;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn('h-auto w-full overflow-visible', className)}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        {series.map((entry, index) => (
          <linearGradient key={entry.name} id={`trend-${uid}-${index}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={entry.color} stopOpacity="0.2" />
            <stop offset="100%" stopColor={entry.color} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>

      {Array.from({ length: tickCount + 1 }, (_, index) => {
        const value = domainMin + step * index;
        const y = yFor(value);
        return (
          <g key={index}>
            <line
              x1={margin.left}
              x2={W - margin.right}
              y1={y}
              y2={y}
              stroke="rgba(15, 33, 28, 0.08)"
              strokeWidth="1"
              strokeDasharray={index === 0 ? undefined : '3 5'}
            />
            <text
              x={margin.left - 10}
              y={y + 3.5}
              textAnchor="end"
              fill="#8b9692"
              fontSize="10.5"
              fontWeight={600}
            >
              {valueFormatter(value)}
            </text>
          </g>
        );
      })}

      {labels.map((label, index) => (
        <text
          key={`${label}-${index}`}
          x={xFor(index)}
          y={H - 10}
          textAnchor="middle"
          fill="#7f8b86"
          fontSize="10.5"
          fontWeight={600}
        >
          {label}
        </text>
      ))}

      {series.map((entry, seriesIndex) => {
        const points = entry.values.map((value, index) => ({ x: xFor(index), y: yFor(value) }));
        const line = smoothLine(points);
        const area = `${line} L ${points[points.length - 1]?.x ?? margin.left} ${margin.top + plotH} L ${points[0]?.x ?? margin.left} ${margin.top + plotH} Z`;
        const last = points[points.length - 1];
        return (
          <g key={entry.name}>
            {entry.fill ? <path d={area} fill={`url(#trend-${uid}-${seriesIndex})`} /> : null}
            <path
              d={line}
              fill="none"
              stroke={entry.color}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={entry.dashed ? '5 6' : undefined}
            />
            {last ? (
              <>
                <circle cx={last.x} cy={last.y} r="6.5" fill={entry.color} fillOpacity="0.14" />
                <circle cx={last.x} cy={last.y} r="3.4" fill="#fffefb" stroke={entry.color} strokeWidth="2.2" />
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function Sparkline({
  values,
  color = '#0e6f5e',
  className,
  width = 108,
  height = 36,
}: {
  values: number[];
  color?: string;
  className?: string;
  width?: number;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  if (values.length < 2) return null;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => ({
    x: pad + (index / (values.length - 1)) * (width - pad * 2),
    y: pad + (1 - (value - min) / span) * (height - pad * 2),
  }));
  const line = smoothLine(points);
  const area = `${line} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={cn('shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${uid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="2.6" fill={color} />
    </svg>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel?: string;
  size?: number;
  thickness?: number;
  className?: string;
  ariaLabel?: string;
}

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 176,
  thickness = 15,
  className,
  ariaLabel,
}: DonutChartProps) {
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  let cumulative = 0;
  const visibleSegments = segments.filter((segment) => segment.value > 0);
  const gap = visibleSegments.length > 1 ? 3.2 : 0;

  return (
    <div className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 160 160"
        width={size}
        height={size}
        role="img"
        aria-label={ariaLabel ?? `${centerLabel ?? 'Total'}: ${centerValue}`}
        className="-rotate-90"
      >
        <circle cx="80" cy="80" r={radius} fill="none" stroke="rgba(15, 33, 28, 0.07)" strokeWidth={thickness} />
        {total > 0
          ? visibleSegments.map((segment) => {
              const fraction = segment.value / total;
              const length = Math.max(fraction * circumference - gap, 0);
              const dashOffset = -cumulative * circumference;
              cumulative += fraction;
              return (
                <circle
                  key={segment.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={thickness}
                  strokeLinecap="round"
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">{centerValue}</span>
        {centerLabel ? <span className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{centerLabel}</span> : null}
      </div>
    </div>
  );
}
