import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Copy, Info, Loader2, TriangleAlert, X } from "lucide-react";
import { Counter, useMagnetic, useScrollLock, useSpotlight } from "../lib/motion";
import { Spark } from "./viz/Spark";

/* ------------------------------------------------------------------ */
/* surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClass,
  flush,
  holo,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
  flush?: boolean;
  holo?: boolean;
}) {
  const spot = useSpotlight<HTMLElement>();
  return (
    <section
      ref={spot.ref}
      onPointerMove={spot.onPointerMove}
      onPointerLeave={spot.onPointerLeave}
      className={clsx("panel", holo && "panel-hover", className)}
    >
      {(title || action) && (
        <header className="panel-title">
          <div className="min-w-0">
            {title && <h2 className="display text-[13.5px] font-semibold tracking-tight text-[var(--text)]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--muted)]">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={clsx(flush ? "" : "p-4 sm:p-[18px]", bodyClass)}>{children}</div>
    </section>
  );
}

const TONE: Record<string, string> = {
  default: "var(--text)",
  critical: "var(--critical)",
  high: "var(--high)",
  medium: "var(--medium)",
  low: "var(--low)",
  accent: "var(--accent)",
};

export function Stat({
  label,
  value,
  sub,
  icon,
  tone = "default",
  live,
  trend,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "critical" | "high" | "medium" | "low" | "accent";
  live?: boolean;
  trend?: number[];
}) {
  const color = TONE[tone];
  return (
    <div className="kpi group">
      <span
        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-60"
        style={{ background: color }}
      />
      <div className="relative flex items-start justify-between gap-2">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.13em] text-[var(--muted)]">{label}</span>
        {icon ? (
          <span className="text-[var(--muted)] transition-colors duration-300 group-hover:text-[var(--accent)]">{icon}</span>
        ) : live ? (
          <span className="live-dot" />
        ) : null}
      </div>
      <div
        className="mono relative mt-2.5 text-[27px] font-semibold leading-none tracking-tight"
        style={{ color, textShadow: tone === "default" ? undefined : `0 0 26px ${color}55` }}
      >
        {typeof value === "number" ? <Counter value={value} /> : value}
      </div>
      {sub && <div className="relative mt-1.5 truncate text-[11px] leading-tight text-[var(--muted)]">{sub}</div>}
      {trend && trend.length > 1 && (
        <div className="relative mt-2 opacity-70">
          <Spark points={trend} tone={color} height={20} />
        </div>
      )}
    </div>
  );
}

/** One glass slab, hairline-divided cells — the alternative to a grid of identical cards. */
export function StatBand({ children, className }: { children: React.ReactNode; className?: string }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <div
      className={clsx("band", className)}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
    >
      {items.map((child, i) => (
        <div key={i} className="band-cell fade-up" style={{ animationDelay: `${i * 45}ms` }}>
          {child}
        </div>
      ))}
    </div>
  );
}

/** Band-shaped metric: same data as Stat, tuned for inside StatBand. */
export function BandStat({
  label,
  value,
  sub,
  tone = "default",
  icon,
  live,
  trend,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: keyof typeof TONE;
  icon?: React.ReactNode;
  live?: boolean;
  trend?: number[];
}) {
  const color = TONE[tone];
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="truncate text-[9.5px] font-semibold uppercase tracking-[0.13em] text-[var(--muted)]">{label}</span>
        {live && <span className="live-dot ml-0.5" />}
        {icon && <span className="ml-auto text-[var(--faint)]">{icon}</span>}
      </div>
      <div
        className="mono mt-2 text-[24px] font-semibold leading-none tracking-tight"
        style={{ color, textShadow: tone === "default" ? undefined : `0 0 24px ${color}50` }}
      >
        {typeof value === "number" ? <Counter value={value} /> : value}
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        {sub ? <span className="truncate text-[10.5px] leading-tight text-[var(--muted)]">{sub}</span> : <span />}
        {trend && trend.length > 1 && (
          <span className="w-14 shrink-0 opacity-60">
            <Spark points={trend} tone={color} height={16} fill={false} />
          </span>
        )}
      </div>
    </div>
  );
}

export function SectionTitle({
  children,
  hint,
  eyebrow,
  actions,
}: {
  children: React.ReactNode;
  hint?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="display text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">{children}</h1>
        {hint && <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">{hint}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={clsx("hairline", className)} />;
}

/* ------------------------------------------------------------------ */
/* controls                                                            */
/* ------------------------------------------------------------------ */

export function Button({
  children,
  variant = "default",
  size,
  loading,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger" | "ghost";
  size?: "sm";
  loading?: boolean;
}) {
  const magnet = useMagnetic<HTMLButtonElement>(2.5);
  return (
    <button
      {...rest}
      ref={magnet.ref}
      onPointerMove={(e) => {
        magnet.onPointerMove(e);
        rest.onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        magnet.onPointerLeave();
        rest.onPointerLeave?.(e);
      }}
      disabled={rest.disabled || loading}
      className={clsx(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "danger" && "btn-danger",
        variant === "ghost" && "btn-ghost",
        size === "sm" && "btn-sm",
        className
      )}
    >
      {loading && <Loader2 size={13} className="spin" />}
      {children}
    </button>
  );
}

export function Toggle({
  on,
  onChange,
  locked,
  label,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  locked?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      className="switch"
      data-on={on}
      data-locked={!!locked}
      onClick={() => !locked && onChange(!on)}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-[var(--muted)]">{hint}</span>}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  width?: string;
}) {
  useScrollLock(open);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-md sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={clsx("panel fade-up my-auto w-full", width)} role="dialog" aria-modal="true">
        <div className="panel-title">
          <h2 className="display text-[14px] font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-[18px]">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-12 text-[12.5px] text-[var(--muted)]">
      <span className="relative grid h-6 w-6 place-items-center">
        <span className="absolute inset-0 rounded-full border border-[var(--accent-line)] opacity-40" />
        <span className="orbit absolute inset-0 rounded-full border-t border-[var(--accent)]" />
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
      </span>
      {label || "Loading…"}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-12 text-center">
      <div className="mb-1 grid h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-white/[0.02]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
      </div>
      <p className="text-[13px] font-medium text-[var(--text)]">{title}</p>
      {hint && <p className="max-w-sm text-[11.5px] leading-relaxed text-[var(--muted)]">{hint}</p>}
    </div>
  );
}

export function Progress({ value, tone = "var(--accent)" }: { value: number; tone?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
      <div
        className="relative h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${tone}, ${tone}bb)`, boxShadow: `0 0 12px ${tone}` }}
      >
        <span className="absolute inset-0 overflow-hidden rounded-full">
          <span className="shimmer absolute inset-0" />
        </span>
      </div>
    </div>
  );
}

export function ScoreRing({ value, size = 64, label }: { value: number; size?: number; label?: string }) {
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const color = value >= 80 ? "var(--low)" : value >= 60 ? "var(--medium)" : "var(--critical)";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" style={{ filter: `drop-shadow(0 0 5px ${color}66)` }}>
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.max(0, Math.min(100, value)) / 100)}
          style={{ transition: "stroke-dashoffset .9s var(--ease-out)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="mono text-[13px] font-semibold leading-none">{Math.round(value)}</span>
        {label && <span className="mt-0.5 text-[8px] uppercase tracking-wider text-[var(--muted)]">{label}</span>}
      </div>
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[10.5px] text-[var(--muted)] transition hover:border-[var(--accent-line)] hover:text-[var(--accent)]"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      title="Copy"
    >
      {done ? <Check size={11} /> : <Copy size={11} />}
      {label}
    </button>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="relative flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={clsx(
            "relative rounded-xl border px-3 py-1.5 text-[12px] font-medium transition-all duration-300",
            value === t.key
              ? "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[0_0_22px_-10px_var(--accent-glow)]"
              : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-2)] hover:text-[var(--text)]"
          )}
          aria-pressed={value === t.key}
        >
          {t.label}
          {t.count !== undefined && <span className="mono ml-1.5 opacity-70">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* toasts                                                              */
/* ------------------------------------------------------------------ */

type Toast = { id: number; message: string; tone: "ok" | "err" | "info" };
const ToastCtx = createContext<{ push: (message: string, tone?: Toast["tone"]) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "glass fade-up pointer-events-auto flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-[12.5px] shadow-2xl",
              t.tone === "ok" && "border-[rgba(52,211,153,0.4)]",
              t.tone === "err" && "border-[rgba(251,113,133,0.45)]"
            )}
            role="status"
          >
            <span
              className="mt-0.5 shrink-0"
              style={{ color: t.tone === "err" ? "var(--critical)" : t.tone === "ok" ? "var(--low)" : "var(--accent)" }}
            >
              {t.tone === "err" ? <TriangleAlert size={14} /> : t.tone === "ok" ? <Check size={14} /> : <Info size={14} />}
            </span>
            <span
              className={clsx(
                "leading-snug",
                t.tone === "err" ? "text-[#fda4af]" : t.tone === "ok" ? "text-[#a7f3d0]" : "text-[var(--text-2)]"
              )}
            >
              {t.message}
            </span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}
