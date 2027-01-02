import { Suspense, lazy, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  Cpu,
  FileWarning,
  Gauge,
  Radio,
  ScanSearch,
  ShieldOff,
  Snowflake,
  TrendingUp,
  UserSearch,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { useLive } from "../../lib/auth";
import { inrCompact, rel, severityClass, statusClass, titleCase } from "../../lib/format";
import { BandStat, Button, Panel, Progress, Spinner, StatBand, useToast } from "../../components/ui";
import { LiveTicker } from "../../components/LiveTicker";
import { Reveal } from "../../lib/motion";

const NetworkField = lazy(() => import("../../components/viz/NetworkField"));

const SEV_COLORS: Record<string, string> = {
  critical: "#fb7185",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#34d399",
};

export function BankDashboard() {
  const { data, loading } = useApi<any>("/api/bank/dashboard");
  const { data: feed } = useApi<any>("/api/live/feed?limit=12");
  const { data: ai } = useApi<any>("/api/ai/scores");
  const { connected, lastAlert } = useLive();
  const [probe, setProbe] = useState("");
  const [screen, setScreen] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading command centre…" />;
  if (!data) return null;

  const { kpis, trend, by_rule, recent, enforcement, bank } = data;
  const mules = data.mules ?? { summary: {}, top: [] };
  const limits = data.account_limits ?? [];
  const nur = data.nur_watch ?? { entries: [], active: 0, exposure_value: 0, holds: 0 };

  const runScreen = async () => {
    if (!probe.includes("@")) {
      toast.push("Enter a full UPI VPA (name@handle)", "err");
      return;
    }
    setBusy(true);
    try {
      setScreen(await api<any>("/api/bank/nur/screen", { body: { vpa: probe } }));
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const holdMule = async (account: any) => {
    try {
      const alerts = await api<any>("/api/bank/alerts", { method: "GET" });
      const match = (alerts.alerts || []).find(
        (a: any) => a.customer_id === account.customer_id && ["open", "under_review"].includes(a.status)
      );
      if (!match) {
        toast.push("No open alert on this account yet", "err");
        return;
      }
      await api(`/api/bank/alerts/${match.id}/action`, {
        body: { action: "hold", reason: `Mule pattern review — score ${account.score}` },
      });
      toast.push(`${account.account_masked} placed on hold`, "ok");
    } catch (e: any) {
      toast.push(e.message, "err");
    }
  };
  const criticalTrend = (trend || []).map((t: any) => t.critical + t.high);
  const volumeTrend = (trend || []).map((t: any) => t.critical + t.high + t.medium + t.low);

  return (
    <div className="space-y-5">
      <Reveal>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="eyebrow">Principal Officer console</div>
            <h1 className="display mt-2 flex flex-wrap items-center gap-2.5 text-[26px] font-semibold leading-none tracking-tight sm:text-[32px]">
              {bank.name}
              <span className="pill pill-accent mono !text-[9.5px]">v{bank.threshold_version}</span>
            </h1>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-[var(--muted)]">
              <span className="mono">{kpis.txns_screened.toLocaleString("en-IN")}</span> tokenised transactions
              <span className="h-3 w-px bg-[var(--line-2)]" />
              <span className="mono">{inrCompact(kpis.value_screened)}</span> screened
              <span className="h-3 w-px bg-[var(--line-2)]" />
              <span className="mono">{kpis.customers_monitored}</span> relationships
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-white/[0.025] px-3 py-2">
              <span className={connected ? "live-dot" : "live-dot opacity-25"} />
              <div className="leading-tight">
                <div className="text-[11px] font-semibold">{connected ? "Ingestion live" : "Stream paused"}</div>
                <div className="text-[9.5px] text-[var(--faint)]">
                  {lastAlert ? `last alert ${rel(lastAlert.at)}` : "monitoring"}
                </div>
              </div>
            </div>
            <Link to="/app/bank/live" className="btn btn-primary">
              <Radio size={13} /> Live console
            </Link>
          </div>
        </div>
      </Reveal>

      <Reveal delay={60}>
        <StatBand className="hidden xl:grid">
          <BandStat label="Open alerts" value={kpis.open_alerts} sub={`avg score ${kpis.avg_score}`} tone="accent" trend={volumeTrend} />
          <BandStat label="Critical" value={kpis.critical} sub={`${kpis.high} high severity`} tone="critical" trend={criticalTrend} />
          <BandStat label="Held / blocked" value={kpis.held_or_blocked} sub="enforcement actions" tone="high" />
          <BandStat label="Cross-border" value={kpis.cross_border} sub="remittances screened" tone="default" />
          <BandStat
            label="Consent-suppressed"
            value={kpis.consent_suppressed}
            sub="excluded from cross-bank"
            tone={kpis.consent_suppressed ? "medium" : "low"}
          />
          <BandStat label="Open RFIs" value={kpis.open_rfis} sub="Section 12A" tone={kpis.open_rfis ? "medium" : "low"} />
        </StatBand>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:hidden">
          {[
            { label: "Open alerts", value: kpis.open_alerts, tone: "accent", icon: <AlertTriangle size={13} /> },
            { label: "Critical", value: kpis.critical, tone: "critical", icon: <ShieldOff size={13} /> },
            { label: "Held / blocked", value: kpis.held_or_blocked, tone: "high", icon: <Ban size={13} /> },
            { label: "Cross-border", value: kpis.cross_border, tone: "default", icon: <TrendingUp size={13} /> },
            { label: "Consent-suppressed", value: kpis.consent_suppressed, tone: "medium", icon: <Users size={13} /> },
            { label: "Open RFIs", value: kpis.open_rfis, tone: "medium", icon: <FileWarning size={13} /> },
          ].map((s) => (
            <div key={s.label} className="panel !rounded-2xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">{s.label}</span>
                <span className="text-[var(--faint)]">{s.icon}</span>
              </div>
              <div
                className="mono mt-1.5 text-[21px] font-semibold leading-none"
                style={{ color: s.tone === "default" ? "var(--text)" : `var(--${s.tone})` }}
              >
                {s.value}
              </div>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={90}>
        <LiveTicker initial={(feed?.events || []).filter((e: any) => e.kind === "txn.ingested")} />
      </Reveal>

      <div className="grid items-start gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Reveal delay={60}>
          <Panel
            title="Alert flow"
            subtitle="Detection volume by severity · last 7 days"
            action={<span className="pill pill-accent">{kpis.open_alerts} live</span>}
          >
            <div className="h-[190px] w-full sm:h-[258px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} barCategoryGap={22}>
                  <defs>
                    {Object.entries(SEV_COLORS).map(([k, v]) => (
                      <linearGradient key={k} id={`sev-${k}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={v} stopOpacity="0.95" />
                        <stop offset="100%" stopColor={v} stopOpacity="0.55" />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} dy={6} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={26} />
                  <Tooltip cursor={{ fill: "rgba(255,255,255,0.035)" }} animationDuration={220} />
                  <Bar dataKey="critical" stackId="a" fill="url(#sev-critical)" animationDuration={700} />
                  <Bar dataKey="high" stackId="a" fill="url(#sev-high)" animationDuration={780} />
                  <Bar dataKey="medium" stackId="a" fill="url(#sev-medium)" animationDuration={860} />
                  <Bar dataKey="low" stackId="a" fill="url(#sev-low)" radius={[4, 4, 0, 0]} animationDuration={940} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap gap-3.5 border-t border-[var(--line)] pt-3">
              {Object.entries(SEV_COLORS).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
                  <span className="h-1.5 w-4 rounded-full" style={{ background: v, boxShadow: `0 0 8px ${v}88` }} />
                  {titleCase(k)}
                </span>
              ))}
            </div>
          </Panel>
        </Reveal>

        <Reveal delay={120}>
          <Panel title="Detection mix" subtitle="Live alerts by typology">
            <div className="space-y-3">
              {by_rule.length === 0 && <p className="text-[12px] text-[var(--muted)]">No live alerts.</p>}
              {by_rule.slice(0, 6).map((r: any, i: number) => {
                const max = Math.max(...by_rule.map((x: any) => x.count));
                return (
                  <div key={r.rule}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11.5px]">
                      <span className="truncate text-[var(--text-2)]">{r.rule}</span>
                      <span className="mono shrink-0 text-[var(--muted)]">{r.count}</span>
                    </div>
                    <Progress value={(r.count / max) * 100} tone={i === 0 ? "var(--accent)" : "var(--accent-2)"} />
                  </div>
                );
              })}
            </div>
            <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
              <Suspense fallback={<div className="h-[92px] w-full shimmer" />}>
                <NetworkField className="h-[92px] w-full" nodes={26} packets={12} interactive={false} opacity={0.7} />
              </Suspense>
              <div className="flex items-center justify-between border-t border-[var(--line)] px-3 py-1.5 text-[9px] uppercase tracking-[0.12em] text-[var(--faint)]">
                <span>tokenised fabric</span>
                <span className="mono">{connected ? "synced" : "idle"}</span>
              </div>
            </div>
          </Panel>
        </Reveal>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Reveal delay={60} className="min-w-0">
          <Panel
            title="Priority queue"
            subtitle="Highest blended risk first"
            action={
              <Link to="/app/bank/alerts" className="group flex items-center gap-1 text-[11.5px] font-medium" style={{ color: "var(--accent)" }}>
                All alerts <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            }
            flush
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Rule</th>
                    <th>Severity</th>
                    <th className="text-right">Score</th>
                    <th>Status</th>
                    <th>Detected</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[12px] text-[var(--muted)]">
                        No live alerts.
                      </td>
                    </tr>
                  )}
                  {recent.map((a: any) => (
                    <tr key={a.id} className="row-hover">
                      <td>
                        <Link to={`/app/bank/alerts?focus=${a.id}`} className="flex items-center gap-2.5">
                          <span
                            className="grid h-7 w-7 place-items-center rounded-full border text-[9px] font-bold"
                            style={{ borderColor: "var(--line-2)", background: "rgba(255,255,255,0.03)" }}
                          >
                            {a.customer_name?.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="truncate text-[12px] font-medium">{a.customer_name}</span>
                        </Link>
                      </td>
                      <td className="mono text-[10px] text-[var(--muted)]">{a.rule_code}</td>
                      <td>
                        <span className={severityClass(a.severity)}>{a.severity}</span>
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="hidden h-1 w-10 overflow-hidden rounded-full bg-white/10 sm:block">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${a.score}%`,
                                background:
                                  a.severity === "critical"
                                    ? "var(--critical)"
                                    : a.severity === "high"
                                      ? "var(--high)"
                                      : "var(--medium)",
                              }}
                            />
                          </span>
                          <span className="mono text-[12px] font-semibold">{a.score}</span>
                        </div>
                      </td>
                      <td>
                        <span className={statusClass(a.status)}>{titleCase(a.status)}</span>
                      </td>
                      <td className="text-[10.5px] text-[var(--faint)]">{rel(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </Reveal>

        <div className="min-w-0 space-y-4">
          <Reveal delay={120}>
            <Panel
              title="AI watchlist"
              subtitle="Isolation-forest percentile blended with rule score"
              action={<Cpu size={14} style={{ color: "var(--accent)" }} />}
            >
              <div className="space-y-3">
                {(ai?.scores || []).slice(0, 4).map((s: any) => (
                  <div key={s.customer_id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="truncate text-[11.5px] text-[var(--text-2)]">{s.name}</span>
                      <span className="mono text-[11px] text-[var(--muted)]">{Math.round(s.composite)}</span>
                    </div>
                    <Progress
                      value={s.composite}
                      tone={s.composite >= 80 ? "var(--critical)" : s.composite >= 65 ? "var(--high)" : "var(--medium)"}
                    />
                  </div>
                ))}
                <Link
                  to="/app/bank/ai"
                  className="group inline-flex items-center gap-1 pt-1 text-[11.5px] font-medium"
                  style={{ color: "var(--accent)" }}
                >
                  Open analyst <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </Panel>
          </Reveal>

          <Reveal delay={160}>
            <Panel title="Enforcement log" subtitle="Most recent account actions" flush>
              <div className="relative">
                {enforcement.length === 0 && (
                  <p className="px-4 py-8 text-center text-[11.5px] text-[var(--muted)]">No holds or blocks yet.</p>
                )}
                {enforcement.map((e: any, i: number) => (
                  <div key={e.id} className="relative flex items-start gap-3 px-4 py-2.5">
                    {i !== enforcement.length - 1 && (
                      <span className="absolute left-[22px] top-8 h-[calc(100%-14px)] w-px bg-[var(--line)]" />
                    )}
                    <span className="relative z-10 mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-[rgba(251,146,60,0.4)] bg-[rgba(251,146,60,0.14)]">
                      <Ban size={9} style={{ color: "var(--high)" }} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-medium capitalize">
                        {e.action} · {e.target_masked}
                      </div>
                      <div className="truncate text-[10px] text-[var(--faint)]">
                        {e.reason} · {rel(e.created_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </Reveal>
        </div>
      </div>


      <Reveal delay={40}>
        <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
          <Panel
            title="Mule account detection"
            subtitle={`Fan-in and pass-through scored over the last ${mules.summary.window_days ?? 30} days`}
            action={
              <Link
                to="/app/bank/mules"
                className="group inline-flex items-center gap-1 text-[11px] font-medium"
                style={{ color: "var(--accent)" }}
              >
                Open console <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            }
          >
            <div className="mb-3 grid grid-cols-3 gap-2">
              {[
                ["Confirmed", mules.summary.confirmed ?? 0, "var(--critical)"],
                ["Suspects", mules.summary.suspects ?? 0, "var(--high)"],
                ["Registry-linked", mules.summary.nur_linked ?? 0, "var(--medium)"],
              ].map(([label, value, color]) => (
                <div key={String(label)} className="rounded-xl border border-[var(--line)] bg-white/[0.02] px-2.5 py-2">
                  <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">{label}</div>
                  <div className="mono mt-1 text-[17px] leading-none" style={{ color: String(color) }}>
                    {value as number}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-2.5">
              {(mules.top || []).slice(0, 3).map((a: any) => (
                <div key={a.customer_id} className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[var(--line-2)] bg-white/[0.03]">
                    <UserSearch size={12} style={{ color: a.confirmed ? "var(--critical)" : "var(--muted)" }} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[11.5px]">{a.name}</span>
                      <span className="mono shrink-0 text-[10px] text-[var(--muted)]">{a.score}</span>
                    </div>
                    <Progress
                      value={a.score}
                      tone={a.confirmed ? "var(--critical)" : a.band === "high" ? "var(--high)" : "var(--medium)"}
                    />
                    <div className="mt-1 truncate text-[9.5px] text-[var(--faint)]">
                      {a.account_masked} · {a.signals[0] || "no signals"}
                    </div>
                  </div>
                  <button
                    onClick={() => holdMule(a)}
                    title="Place the open alert on this account on hold"
                    className="rounded-lg border border-[var(--line-2)] p-1.5 text-[var(--muted)] transition hover:text-[var(--text)]"
                  >
                    <Snowflake size={11} />
                  </button>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="Account thresholds"
            subtitle="Per-account limits with today's spend against them"
            action={<Gauge size={14} style={{ color: "var(--accent)" }} />}
            flush
          >
            <div className="table-wrap max-h-[286px] overflow-y-auto">
              <table className="data">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th className="text-right">Daily limit</th>
                    <th className="text-right">Used</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {limits.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[11.5px] text-[var(--muted)]">
                        No limits published yet.
                      </td>
                    </tr>
                  )}
                  {limits.map((a: any) => (
                    <tr key={`${a.customer_id}-${a.account_masked}`} className="row-hover">
                      <td>
                        <div className="truncate text-[11.5px]">{a.name}</div>
                        <div className="mono text-[9.5px] text-[var(--faint)]">{a.account_masked}</div>
                      </td>
                      <td className="mono text-right text-[11px]">{inrCompact(a.daily_limit)}</td>
                      <td className="mono text-right text-[11px]">
                        <div>{inrCompact(a.used_today)}</div>
                        <div className="text-[9.5px] text-[var(--faint)]">{Math.round(a.utilisation * 100)}%</div>
                      </td>
                      <td>
                        <span
                          className={`pill pill-${a.status === "breached" ? "critical" : a.status === "near" ? "medium" : "low"}`}
                        >
                          {titleCase(a.status)}
                        </span>
                        {a.reason && <div className="mt-0.5 text-[9px] text-[var(--faint)]">{a.reason}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </Reveal>

      <Reveal delay={50}>
        <Panel
          title="Negative UPI watchlist"
          subtitle="Transaction monitoring and negative screening against the consortium registry"
          action={
            <span className="flex items-center gap-2">
              <span className="pill pill-critical">{nur.active} active</span>
              <span className="pill pill-high">{inrCompact(nur.exposure_value)} exposure</span>
              <span className="pill">{nur.holds} holds</span>
            </span>
          }
        >
          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <div className="table-wrap max-h-[260px] overflow-y-auto">
              <table className="data">
                <thead>
                  <tr>
                    <th>Listed VPA</th>
                    <th>Category</th>
                    <th className="text-right">Exposures</th>
                    <th className="text-right">Value</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {nur.entries.map((e: any) => (
                    <tr key={e.id} className="row-hover">
                      <td className="mono text-[11px]">{e.vpa_masked}</td>
                      <td className="text-[11px] text-[var(--muted)]">{e.category}</td>
                      <td className="mono text-right text-[11px]">{e.exposure}</td>
                      <td className="mono text-right text-[11px]">{inrCompact(e.exposure_value)}</td>
                      <td>
                        <span
                          className={`pill pill-${e.status === "active" ? "critical" : e.status === "blocked" ? "high" : "low"}`}
                        >
                          {titleCase(e.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                <ScanSearch size={11} /> Screen a counterparty
              </div>
              <div className="flex gap-2">
                <input
                  value={probe}
                  onChange={(e) => setProbe(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runScreen()}
                  placeholder="name@handle"
                  className="input mono flex-1 text-[11.5px]"
                />
                <Button onClick={runScreen} disabled={busy}>
                  {busy ? "…" : "Screen"}
                </Button>
              </div>
              {screen ? (
                <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="mono text-[11px]">{screen.vpa_masked}</span>
                    <span className={`pill pill-${screen.listed ? "critical" : "low"}`}>
                      {screen.listed ? "Listed" : "Clean"}
                    </span>
                  </div>
                  {screen.listed ? (
                    <>
                      <div className="mt-1 text-[10.5px] text-[var(--muted)]">
                        {screen.entry?.category} · {screen.entry?.status}
                      </div>
                      <div className="mt-1.5 text-[10.5px] text-[var(--text-2)]">
                        {screen.exposure.length} exposure(s) · {inrCompact(screen.exposure_value)}
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 text-[10.5px] text-[var(--muted)]">No registry entry for this VPA.</div>
                  )}
                </div>
              ) : (
                <p className="text-[10.5px] leading-relaxed text-[var(--faint)]">
                  Screening answers from the tokenised registry: a match returns category, status and this bank's
                  own exposure to that beneficiary.
                </p>
              )}
              <Link
                to="/app/bank/registry"
                className="group inline-flex items-center gap-1 text-[11px] font-medium"
                style={{ color: "var(--accent)" }}
              >
                Manage registry <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </Panel>
      </Reveal>

      <Reveal delay={60}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: <Building2 size={15} />, label: "Negative UPI registry", value: `${kpis.nur_active} active VPAs`, to: "/app/bank/registry" },
            { icon: <Activity size={15} />, label: "Consent-respecting engine", value: `${kpis.consent_suppressed} subjects excluded`, to: "/app/bank/thresholds" },
            { icon: <FileWarning size={15} />, label: "FIU-IND packages", value: `${kpis.open_rfis} open RFIs`, to: "/app/bank/rfi" },
          ].map((c) => (
            <Link key={c.label} to={c.to} className="panel panel-hover group flex items-center gap-3 !rounded-2xl px-4 py-3.5">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-colors duration-300"
                style={{ borderColor: "var(--line-2)", background: "rgba(255,255,255,0.03)", color: "var(--accent)" }}
              >
                {c.icon}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[11.5px] font-medium">{c.label}</div>
                <div className="truncate text-[10px] text-[var(--muted)]">{c.value}</div>
              </div>
              <ArrowRight
                size={13}
                className="ml-auto shrink-0 text-[var(--faint)] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
              />
            </Link>
          ))}
        </div>
      </Reveal>
    </div>
  );
}
