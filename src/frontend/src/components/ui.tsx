import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Copy, Loader2, X } from "lucide-react";

/* ------------------------------------------------------------------ */
/* layout primitives                                                   */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClass,
  flush,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
  flush?: boolean;
}) {
  return (
    <section className={clsx("panel", className)}>
      {(title || action) && (
        <header className="panel-title">
          <div className="min-w-0">
            {title && <h2 className="text-[13.5px] font-semibold tracking-tight text-[var(--text)]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={clsx(flush ? "" : "p-4 sm:p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  icon,
  tone = "default",
  live,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "critical" | "high" | "medium" | "low" | "accent";
  live?: boolean;
}) {
  const toneColor: Record<string, string> = {
    default: "var(--text)",
    critical: "var(--critical)",
    high: "var(--high)",
    medium: "var(--medium)",
    low: "var(--low)",
    accent: "var(--accent)",
  };
  return (
    <div className="kpi fade-up">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--muted)]">{label}</span>
        {icon ? <span className="text-[var(--muted)] opacity-80">{icon}</span> : live ? <span className="live-dot" /> : null}
      </div>
      <div className="mono mt-2 text-[26px] font-semibold leading-none" style={{ color: toneColor[tone] }}>
        {value}
      </div>
      {sub && <div className="mt-1.5 text-[11.5px] leading-tight text-[var(--muted)]">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h1 className="text-[19px] font-semibold tracking-tight">{children}</h1>
      {hint && <span className="text-[11.5px] text-[var(--muted)]">{hint}</span>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={clsx("h-px w-full bg-[var(--line)]", className)} />;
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
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={clsx(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "danger" && "btn-danger",
        variant === "ghost" && "border-transparent bg-transparent",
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

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
      <div className={clsx("panel fade-up w-full", width)} role="dialog" aria-modal="true">
        <div className="panel-title">
          <h2 className="text-[13.5px] font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-[var(--muted)] hover:bg-white/10" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-[12.5px] text-[var(--muted)]">
      <Loader2 size={15} className="spin" /> {label || "Loading…"}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-10 text-center">
      <p className="text-[13px] font-medium text-[var(--text)]">{title}</p>
      {hint && <p className="max-w-sm text-[11.5px] text-[var(--muted)]">{hint}</p>}
    </div>
  );
}

export function Progress({ value, tone = "var(--accent)" }: { value: number; tone?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: tone }}
      />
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
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(255,255,255,0.09)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          style={{ transition: "stroke-dashoffset .6s ease" }}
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
      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[10.5px] text-[var(--muted)] transition hover:text-[var(--text)]"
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
    <div className="flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={clsx(
            "rounded-lg border px-3 py-1.5 text-[12px] font-medium transition",
            value === t.key
              ? "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]"
          )}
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
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "panel fade-up pointer-events-auto px-3.5 py-2.5 text-[12.5px] shadow-xl",
              t.tone === "ok" && "border-[rgba(74,222,128,0.35)]",
              t.tone === "err" && "border-[rgba(251,113,133,0.4)]"
            )}
          >
            <span className={clsx(t.tone === "err" ? "text-[#fda4af]" : t.tone === "ok" ? "text-[#86efac]" : "")}>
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
