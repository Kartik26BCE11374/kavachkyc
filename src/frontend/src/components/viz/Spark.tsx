import { useId } from "react";
import clsx from "clsx";

/** Tiny inline trend line — no axes, no chrome, pure signal. */
export function Spark({
  points,
  tone = "var(--accent)",
  height = 26,
  className,
  fill = true,
}: {
  points: number[];
  tone?: string;
  height?: number;
  className?: string;
  fill?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const data = points.length > 1 ? points : [0, 0];
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const w = 100;
  const step = w / (data.length - 1);
  const coords = data.map((v, i) => [i * step, height - 2 - ((v - min) / span) * (height - 4)] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${line} L${w},${height} L0,${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="none"
      className={clsx("overflow-visible", className)}
      style={{ height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone} stopOpacity="0.32" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={area} fill={`url(#spark-${id})`} />}
      <path
        d={line}
        fill="none"
        stroke={tone}
        strokeWidth="1.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="1.9" fill={tone} />
    </svg>
  );
}

/** Radial meter with a soft inner glow — used where a ring reads better than a bar. */
export function RadialMeter({
  value,
  size = 54,
  stroke = 4,
  tone = "var(--accent)",
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: string;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset .8s var(--ease-out)", filter: `drop-shadow(0 0 6px ${tone})` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="mono text-[11px] font-semibold">{Math.round(pct)}</span>
      </div>
      {label && <span className="absolute -bottom-3.5 text-[8.5px] uppercase tracking-wider text-[var(--muted)]">{label}</span>}
    </div>
  );
}
