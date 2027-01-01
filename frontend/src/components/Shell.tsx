import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import clsx from "clsx";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Bot,
  Building2,
  ChevronLeft,
  Cpu,
  FileText,
  Gauge,
  Landmark,
  ListChecks,
  LogOut,
  Menu,
  Network,
  Radio,
  ScanFace,
  ScrollText,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useAuth, useLive } from "../lib/auth";
import { FACE_TTL_SECONDS } from "../lib/face";
import { Copilot } from "./Copilot";

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

const PORTAL_META = {
  customer: { label: "Customer Portal", icon: <UserRound size={15} />, who: "Data principal" },
  bank: { label: "Principal Officer", icon: <Building2 size={15} />, who: "Reporting entity" },
  admin: { label: "FIU-IND Oversight", icon: <Landmark size={15} />, who: "Regulator" },
} as const;

export function navFor(portal: "customer" | "bank" | "admin"): NavItem[] {
  if (portal === "customer")
    return [
      { to: "/app/customer", label: "Overview", icon: <Gauge size={16} />, end: true },
      { to: "/app/customer/ckyc", label: "CKYC record", icon: <BadgeCheck size={16} /> },
      { to: "/app/customer/consents", label: "DPDP Consents", icon: <Shield size={16} /> },
      { to: "/app/customer/activity", label: "Activity & logs", icon: <Activity size={16} /> },
    ];
  if (portal === "bank")
    return [
      { to: "/app/bank", label: "Command centre", icon: <Gauge size={16} />, end: true },
      { to: "/app/bank/alerts", label: "AML alerts", icon: <AlertTriangle size={16} /> },
      { to: "/app/bank/live", label: "Live ingestion", icon: <Radio size={16} /> },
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
    { to: "/app/admin/access", label: "Access control", icon: <Network size={16} /> },
  ];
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
  const [copilot, setCopilot] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const navigate = useNavigate();
  const nav = navFor(portal);
  const meta = PORTAL_META[portal];

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const faceLeft = user?.fv ? Number(user.fv) * 1000 + FACE_TTL_SECONDS * 1000 - now : 0;
  const faceStale = faceLeft < 10 * 60 * 1000;

  useEffect(() => {
    if (!lastAlert) return;
    setPulse(true);
    const t = setTimeout(() => setPulse(false), 2600);
    return () => clearTimeout(t);
  }, [lastAlert]);

  const signOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div data-portal={portal} className="flex min-h-screen">
      {/* sidebar */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-[var(--line)] bg-[#080c13]/95 backdrop-blur-xl transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center gap-2.5 px-4 py-4">
          <div
            className="grid h-9 w-9 place-items-center rounded-xl border"
            style={{ borderColor: "var(--accent-line)", background: "var(--accent-soft)" }}
          >
            <ShieldCheck size={18} style={{ color: "var(--accent)" }} />
          </div>
          <div className="leading-tight">
            <div className="text-[13.5px] font-bold tracking-tight">KavachKYC</div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--muted)]">Blind KYC fabric</div>
          </div>
          <button className="ml-auto text-[var(--muted)] lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={17} />
          </button>
        </div>

        <div className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white/[0.03] px-2.5 py-2">
          <span style={{ color: "var(--accent)" }}>{meta.icon}</span>
          <div className="leading-tight">
            <div className="text-[11.5px] font-semibold">{meta.label}</div>
            <div className="text-[10px] text-[var(--muted)]">{meta.who}</div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => clsx("nav-item", isActive && "active")}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[var(--line)] p-3">
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
            <BadgeCheck size={14} className="text-[#4ade80]" />
            <div className="leading-tight">
              <div className="text-[10.5px] font-medium">Hash-chained audit</div>
              <div className="text-[9.5px] text-[var(--muted)]">SHA-256 · tamper-evident</div>
            </div>
          </div>
          <div className="flex items-center gap-2 px-1">
            <div
              className="grid h-7 w-7 place-items-center rounded-full text-[10px] font-bold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {user?.name?.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[11.5px] font-medium">{user?.name}</div>
              <div className="truncate text-[9.5px] text-[var(--muted)]">{user?.bank_name || user?.title || user?.email}</div>
            </div>
            <button onClick={signOut} className="rounded p-1 text-[var(--muted)] hover:text-[#fda4af]" title="Sign out">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      {/* main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[54px] items-center gap-3 border-b border-[var(--line)] bg-[#070a10]/85 px-4 backdrop-blur-xl">
          <button className="text-[var(--muted)] lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={19} />
          </button>
          <div className="flex items-center gap-2">
            <span className={clsx("live-dot", !connected && "opacity-30")} />
            <span className="text-[11px] font-medium text-[var(--muted)]">
              {connected ? "Live stream connected" : "Reconnecting…"}
            </span>
          </div>

          {pulse && lastAlert && (
            <div className="fade-up hidden items-center gap-2 rounded-full border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.12)] px-2.5 py-1 text-[11px] text-[#fda4af] sm:flex">
              <AlertTriangle size={11} /> New alert · {lastAlert.rule_code} · {lastAlert.customer_name}
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {portal !== "customer" && user?.fv && (
              <div
                className={clsx(
                  "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] sm:flex",
                  faceStale
                    ? "border-[rgba(251,191,36,0.4)] bg-[rgba(251,191,36,0.1)]"
                    : "border-[rgba(74,222,128,0.3)] bg-[rgba(74,222,128,0.08)]",
                )}
                style={{ color: faceStale ? "var(--medium)" : "var(--low)" }}
                title={`Face verified ${new Date(Number(user.fv) * 1000).toLocaleTimeString()} from ${user.fv_ip || "this device"} · re-verify before it expires`}
              >
                <ScanFace size={11} /> Face verified · <span className="mono">{user.fv_ip || "—"}</span>
                <span className="opacity-70">·</span>
                <span className="mono">{faceLeft > 0 ? `${Math.max(1, Math.round(faceLeft / 60000))}m` : "expired"}</span>
              </div>
            )}
            <div className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 py-1 text-[10.5px] text-[var(--muted)] md:flex">
              <Cpu size={11} /> AI model active
            </div>
            {portal !== "customer" && (
              <button
                onClick={() => setCopilot(true)}
                className="flex items-center gap-1.5 rounded-full border border-[var(--accent-line)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11.5px] font-medium"
                style={{ color: "var(--accent)" }}
              >
                <Sparkles size={12} /> Ask Kavach AI
              </button>
            )}
            <span className="hidden text-[11px] text-[var(--muted)] sm:block">{user?.email}</span>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {portal !== "customer" && <Copilot open={copilot} onClose={() => setCopilot(false)} />}
    </div>
  );
}
