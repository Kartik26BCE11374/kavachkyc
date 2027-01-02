import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import clsx from "clsx";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Building2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  Gauge,
  Landmark,
  ListChecks,
  LogOut,
  Menu,
  Radio,
  ScanFace,
  ScrollText,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserRound,
  UserSearch,
  X,
} from "lucide-react";
import { useAuth, useLive } from "../lib/auth";
import { FACE_TTL_SECONDS } from "../lib/face";
import { Copilot } from "./Copilot";
import { Scene } from "./Scene";
import { useMagnetic } from "../lib/motion";

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

const PORTAL_META = {
  customer: {
    label: "Customer Portal",
    icon: <UserRound size={15} />,
    who: "Data principal",
    scope: "Your masked KYC, your consent",
  },
  bank: {
    label: "Principal Officer",
    icon: <Building2 size={15} />,
    who: "Reporting entity",
    scope: "Your book only · tokenised metadata",
  },
  admin: {
    label: "FIU-IND Oversight",
    icon: <Landmark size={15} />,
    who: "Regulator",
    scope: "Consortium view · zero PII",
  },
} as const;

export function navFor(portal: "customer" | "bank" | "admin"): NavItem[] {
  if (portal === "customer")
    return [
      { to: "/app/customer", label: "Overview", icon: <Gauge size={16} />, end: true },
      { to: "/app/customer/ckyc", label: "CKYC record", icon: <BadgeCheck size={16} /> },
      { to: "/app/customer/consents", label: "DPDP consents", icon: <Shield size={16} /> },
      { to: "/app/customer/activity", label: "Activity & logs", icon: <Activity size={16} /> },
    ];
  if (portal === "bank")
    return [
      { to: "/app/bank", label: "Command centre", icon: <Gauge size={16} />, end: true },
      { to: "/app/bank/alerts", label: "AML alerts", icon: <AlertTriangle size={16} /> },
      { to: "/app/bank/live", label: "Live ingestion", icon: <Radio size={16} /> },
      { to: "/app/bank/mules", label: "Mule detection", icon: <UserSearch size={16} /> },
      { to: "/app/bank/registry", label: "Negative UPI registry", icon: <ListChecks size={16} /> },
      { to: "/app/bank/remittances", label: "Remittance screening", icon: <Landmark size={16} /> },
      { to: "/app/bank/thresholds", label: "Risk thresholds", icon: <Sliders size={16} /> },
      { to: "/app/bank/rfi", label: "FIU-IND RFI 12A", icon: <FileText size={16} /> },
      { to: "/app/bank/ai", label: "AI risk analyst", icon: <Cpu size={16} /> },
      { to: "/app/bank/logs", label: "Logs & audit", icon: <ScrollText size={16} /> },
    ];
  return [
    { to: "/app/admin", label: "Consortium overview", icon: <Gauge size={16} />, end: true },
    { to: "/app/admin/rfi", label: "RFI oversight", icon: <FileText size={16} /> },
    { to: "/app/admin/registry", label: "Registry oversight", icon: <ListChecks size={16} /> },
    { to: "/app/admin/ai", label: "AI intelligence", icon: <Cpu size={16} /> },
    { to: "/app/admin/logs", label: "Logs & audit", icon: <ScrollText size={16} /> },
    { to: "/app/admin/security", label: "Security posture", icon: <ShieldCheck size={16} /> },
  ];
}

/** Live waveform — three bars that react to the stream state instead of a flat dot. */
function StreamWave({ connected }: { connected: boolean }) {
  return (
    <span className="flex h-3 items-end gap-[2px]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={clsx("w-[2px] rounded-full transition-all", connected ? "bg-[var(--accent)]" : "bg-[var(--faint)]")}
          style={{
            height: connected ? `${[6, 12, 9][i]}px` : "4px",
            animation: connected ? `float-y ${1.1 + i * 0.22}s var(--ease-in-out) infinite` : undefined,
          }}
        />
      ))}
    </span>
  );
}

export function Shell({
  portal,
  children,
}: {
  portal: "customer" | "bank" | "admin";
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { connected, lastAlert } = useLive();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [copilot, setCopilot] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const navigate = useNavigate();
  const nav = navFor(portal);
  const meta = PORTAL_META[portal];
  const copilotMagnet = useMagnetic<HTMLButtonElement>(3);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const faceLeft = user?.fv ? Number(user.fv) * 1000 + FACE_TTL_SECONDS * 1000 - now : 0;
  const faceStale = faceLeft < 10 * 60 * 1000;

  useEffect(() => {
    if (!lastAlert) return;
    setPulse(true);
    const t = setTimeout(() => setPulse(false), 2800);
    return () => clearTimeout(t);
  }, [lastAlert]);

  const signOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div data-portal={portal} className="relative flex min-h-screen">
      <Scene />

      {/* ---------------- floating rail ---------------- */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-[var(--line)] bg-[#05080d]/92 backdrop-blur-2xl transition-[transform,width] duration-500 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:border-r-0 lg:bg-transparent lg:backdrop-blur-none",
          open ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:w-[84px]" : "lg:w-[264px]"
        )}
        style={{ transitionTimingFunction: "var(--ease-spring)" }}
      >
        <div
          className={clsx(
            "flex min-h-0 flex-1 flex-col lg:m-3 lg:rounded-[26px] lg:border lg:border-[var(--line)] lg:bg-[rgba(9,13,20,0.72)] lg:shadow-[var(--depth-2)] lg:backdrop-blur-2xl"
          )}
        >
          {/* brand */}
          <div className={clsx("flex items-center gap-2.5 px-4 py-4", collapsed && "lg:justify-center lg:px-2")}>
            <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft)] shadow-[0_0_26px_-8px_var(--accent-glow)]">
              <span className="ring-pulse absolute inset-0 rounded-xl border border-[var(--accent-line)]" />
              <ShieldCheck size={17} style={{ color: "var(--accent)" }} />
            </div>
            <div className={clsx("min-w-0 leading-tight", collapsed && "lg:hidden")}>
              <div className="display text-[14px] font-bold tracking-tight">KavachKYC</div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-[var(--faint)]">Blind KYC fabric</div>
            </div>
            <button
              className="ml-auto text-[var(--muted)] transition hover:text-[var(--text)] lg:hidden"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X size={17} />
            </button>
          </div>

          {/* portal identity */}
          <div className={clsx("mx-3 mb-3", collapsed && "lg:mx-2")}>
            <div
              className={clsx(
                "relative overflow-hidden rounded-2xl border px-3 py-2.5",
                collapsed && "lg:px-2 lg:py-2"
              )}
              style={{ borderColor: "var(--accent-line)", background: "var(--accent-soft)" }}
            >
              <div className="flex items-center gap-2">
                <span style={{ color: "var(--accent)" }}>{meta.icon}</span>
                <div className={clsx("min-w-0 leading-tight", collapsed && "lg:hidden")}>
                  <div className="truncate text-[11.5px] font-semibold">{meta.label}</div>
                  <div className="truncate text-[9.5px] text-[var(--muted)]">{meta.who}</div>
                </div>
              </div>
              <div
                className={clsx(
                  "mt-1.5 truncate text-[9.5px] leading-snug text-[var(--muted)]",
                  collapsed && "lg:hidden"
                )}
              >
                {meta.scope}
              </div>
            </div>
          </div>

          <nav className={clsx("flex-1 space-y-1 overflow-y-auto px-2.5 pb-3", collapsed && "lg:px-2")}>
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setOpen(false)}
                title={item.label}
                className={({ isActive }) => clsx("nav-item", isActive && "active", collapsed && "lg:justify-center lg:px-2")}
              >
                {item.icon}
                <span className={clsx("truncate", collapsed && "lg:hidden")}>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className={clsx("border-t border-[var(--line)] p-3", collapsed && "lg:px-2")}>
            <div
              className={clsx(
                "mb-2 flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.02] px-2.5 py-2",
                collapsed && "lg:hidden"
              )}
            >
              <BadgeCheck size={14} className="shrink-0 text-[var(--low)]" />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[10.5px] font-medium">Hash-chained audit</div>
                <div className="truncate text-[9px] text-[var(--faint)]">SHA-256 · tamper-evident</div>
              </div>
            </div>

            <div className={clsx("flex items-center gap-2 px-1", collapsed && "lg:justify-center lg:px-0")}>
              <div
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[10px] font-bold"
                style={{ borderColor: "var(--accent-line)", background: "var(--accent-soft)", color: "var(--accent)" }}
              >
                {user?.name?.slice(0, 2).toUpperCase()}
              </div>
              <div className={clsx("min-w-0 flex-1 leading-tight", collapsed && "lg:hidden")}>
                <div className="truncate text-[11.5px] font-medium">{user?.name}</div>
                <div className="truncate text-[9.5px] text-[var(--faint)]">
                  {user?.bank_name || user?.title || user?.email}
                </div>
              </div>
              <button
                onClick={signOut}
                className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-white/5 hover:text-[#fda4af]"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>

          {/* collapse handle (desktop only) */}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="absolute -right-3 top-1/2 hidden h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-[var(--line-2)] bg-[#0b1119] text-[var(--muted)] shadow-lg transition hover:text-[var(--accent)] lg:grid"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
          </button>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />
      )}

      {/* ---------------- main column ---------------- */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[rgba(4,7,11,0.72)] backdrop-blur-2xl">
          <div className="flex h-[58px] items-center gap-3 px-4 sm:px-6">
            <button
              className="rounded-lg p-1 text-[var(--muted)] transition hover:text-[var(--text)] lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>

            <div className="hidden items-center gap-2 sm:flex">
              <StreamWave connected={connected} />
              <span className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
                {connected ? "Live stream" : "Reconnecting"}
              </span>
            </div>

            {pulse && lastAlert && (
              <div className="fade-up hidden items-center gap-2 rounded-full border border-[rgba(251,113,133,0.36)] bg-[rgba(251,113,133,0.12)] px-2.5 py-1 text-[10.5px] text-[#fda4af] md:flex">
                <AlertTriangle size={11} />
                <span className="mono">{lastAlert.rule_code}</span>
                <span className="opacity-60">·</span>
                <span className="max-w-[140px] truncate">{lastAlert.customer_name}</span>
              </div>
            )}

            <div className="ml-auto flex items-center gap-2">
              {portal !== "customer" && user?.fv && (
                <div
                  className={clsx(
                    "hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] lg:flex",
                    faceStale
                      ? "border-[rgba(251,191,36,0.4)] bg-[rgba(251,191,36,0.09)]"
                      : "border-[rgba(52,211,153,0.28)] bg-[rgba(52,211,153,0.07)]"
                  )}
                  style={{ color: faceStale ? "var(--medium)" : "var(--low)" }}
                  title={`Face verified ${new Date(Number(user.fv) * 1000).toLocaleTimeString()} from ${user.fv_ip || "this device"} — re-verify before it expires`}
                >
                  <ScanFace size={11} />
                  <span className="mono">{user.fv_ip || "—"}</span>
                  <span className="opacity-50">·</span>
                  <span className="mono">{faceLeft > 0 ? `${Math.max(1, Math.round(faceLeft / 60000))}m` : "expired"}</span>
                </div>
              )}

              <div className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 py-1.5 text-[10px] text-[var(--muted)] xl:flex">
                <Cpu size={11} /> AI model active
              </div>

              {portal !== "customer" && (
                <button
                  ref={copilotMagnet.ref}
                  onPointerMove={copilotMagnet.onPointerMove}
                  onPointerLeave={copilotMagnet.onPointerLeave}
                  onClick={() => setCopilot(true)}
                  className="btn btn-primary btn-sm !rounded-full !px-3.5 !py-1.5 !text-[11.5px]"
                >
                  <Sparkles size={12} /> <span className="hidden sm:inline">Ask</span> Kavach AI
                </button>
              )}

              <span className="hidden max-w-[180px] truncate text-[11px] text-[var(--faint)] 2xl:block">{user?.email}</span>
            </div>
          </div>
          <div className="hairline opacity-60" />
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <div className="mx-auto w-full max-w-[1560px]">{children}</div>
        </main>
      </div>

      {portal !== "customer" && <Copilot open={copilot} onClose={() => setCopilot(false)} />}
    </div>
  );
}
