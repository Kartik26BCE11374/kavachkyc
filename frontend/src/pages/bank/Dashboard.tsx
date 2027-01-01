import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  Cpu,
  FileWarning,
  Radio,
  ShieldOff,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "../../lib/hooks";
import { useLive } from "../../lib/auth";
import { inrCompact, rel, severityClass, statusClass, titleCase } from "../../lib/format";
import { Panel, Progress, Spinner, Stat } from "../../components/ui";
import { LiveTicker } from "../../components/LiveTicker";

const SEV_COLORS: Record<string, string> = {
  critical: "#fb7185",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#4ade80",
};

export function BankDashboard() {
  const { data, loading } = useApi<any>("/api/bank/dashboard");
  const { data: feed } = useApi<any>("/api/live/feed?limit=12");
  const { data: ai } = useApi<any>("/api/ai/scores");
  const { connected, lastAlert } = useLive();

  if (loading && !data) return <Spinner label="Loading command centre…" />;
  if (!data) return null;

  const { kpis, trend, by_rule, recent, enforcement, bank } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Principal Officer console</p>
          <h1 className="mt-1 flex items-center gap-2 text-[24px] font-semibold tracking-tight">
            {bank.name}
            <span className="pill pill-muted">v{bank.threshold_version}</span>
          </h1>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">
            {kpis.txns_screened.toLocaleString("en-IN")} tokenised transactions ·{" "}
            {inrCompact(kpis.value_screened)} screened · {kpis.customers_monitored} relationships
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.03] px-3 py-2">
            <span className={connected ? "live-dot" : "live-dot opacity-30"} />
            <div className="leading-tight">
              <div className="text-[11px] font-semibold">{connected ? "Live ingestion" : "Stream paused"}</div>
              <div className="text-[10px] text-[var(--muted)]">
                {lastAlert ? `last alert ${rel(lastAlert.at)}` : "monitoring"}
              </div>
            </div>
          </div>
          <Link to="/app/bank/live" className="btn btn-primary">
            <Radio size={13} /> Live console
          </Link>
        </div>
      </div>

      <LiveTicker initial={(feed?.events || []).filter((e: any) => e.kind === "txn.ingested")} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Open alerts" value={kpis.open_alerts} sub={`avg score ${kpis.avg_score}`} icon={<AlertTriangle size={14} />} tone="accent" />
        <Stat label="Critical" value={kpis.critical} sub={`${kpis.high} high severity`} tone="critical" icon={<ShieldOff size={14} />} />
        <Stat label="Held / blocked" value={kpis.held_or_blocked} sub="enforcement actions" tone="high" icon={<Ban size={14} />} />
        <Stat label="Cross-border" value={kpis.cross_border} sub="remittances screened" icon={<TrendingUp size={14} />} />
        <Stat
          label="Consent-suppressed"
          value={kpis.consent_suppressed}
          sub="excluded from cross-bank"
          tone={kpis.consent_suppressed ? "medium" : "low"}
          icon={<Users size={14} />}
        />
        <Stat label="Open RFIs" value={kpis.open_rfis} sub="Section 12A" tone={kpis.open_rfis ? "medium" : "low"} icon={<FileWarning size={14} />} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Alert flow · last 7 days"
          subtitle="Detection volume by severity"
          action={<span className="pill pill-muted">{kpis.open_alerts} live</span>}
        >
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} barCategoryGap={18}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={22} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Bar dataKey="critical" stackId="a" fill={SEV_COLORS.critical} radius={[0, 0, 0, 0]} />
                <Bar dataKey="high" stackId="a" fill={SEV_COLORS.high} />
                <Bar dataKey="medium" stackId="a" fill={SEV_COLORS.medium} />
                <Bar dataKey="low" stackId="a" fill={SEV_COLORS.low} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[10.5px] text-[var(--muted)]">
            {Object.entries(SEV_COLORS).map(([k, v]) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: v }} /> {titleCase(k)}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Detection mix" subtitle="Live alerts by rule">
          <div className="space-y-3">
            {by_rule.length === 0 && <p className="text-[12px] text-[var(--muted)]">No live alerts.</p>}
            {by_rule.slice(0, 6).map((r: any) => {
              const max = Math.max(...by_rule.map((x: any) => x.count));
              return (
                <div key={r.rule}>
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="truncate pr-2 text-[#c9d6e8]">{r.rule}</span>
                    <span className="mono text-[var(--muted)]">{r.count}</span>
                  </div>
                  <Progress value={(r.count / max) * 100} tone="var(--accent)" />
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Priority queue"
          subtitle="Highest blended risk first"
          action={
            <Link to="/app/bank/alerts" className="text-[11.5px] font-medium text-[var(--accent)]">
              All alerts <ArrowRight size={11} className="inline" />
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
                    <td colSpan={6} className="py-8 text-center text-[12px] text-[var(--muted)]">
                      No live alerts.
                    </td>
                  </tr>
                )}
                {recent.map((a: any) => (
                  <tr key={a.id} className="row-hover">
                    <td>
                      <Link to={`/app/bank/alerts?focus=${a.id}`} className="flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-white/5 text-[9px] font-bold">
                          {a.customer_name?.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="text-[12px] font-medium">{a.customer_name}</span>
                      </Link>
                    </td>
                    <td className="mono text-[10.5px] text-[var(--muted)]">{a.rule_code}</td>
                    <td>
                      <span className={severityClass(a.severity)}>{a.severity}</span>
                    </td>
                    <td className="mono text-right text-[12px] font-semibold">{a.score}</td>
                    <td>
                      <span className={statusClass(a.status)}>{titleCase(a.status)}</span>
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">{rel(a.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel
            title="AI watchlist"
            subtitle="Isolation-forest percentile blended with rule score"
            action={<Cpu size={14} className="text-[var(--muted)]" />}
          >
            <div className="space-y-2.5">
              {(ai?.scores || []).slice(0, 4).map((s: any) => (
                <div key={s.customer_id} className="flex items-center gap-2.5">
                  <span className="w-[92px] truncate text-[11.5px]">{s.name}</span>
                  <div className="flex-1">
                    <Progress
                      value={s.composite}
                      tone={s.composite >= 80 ? "var(--critical)" : s.composite >= 65 ? "var(--high)" : "var(--medium)"}
                    />
                  </div>
                  <span className="mono w-8 text-right text-[11px] text-[var(--muted)]">{Math.round(s.composite)}</span>
                </div>
              ))}
              <Link to="/app/bank/ai" className="inline-flex items-center gap-1 pt-1 text-[11.5px] font-medium text-[var(--accent)]">
                Open analyst <ArrowRight size={11} />
              </Link>
            </div>
          </Panel>

          <Panel title="Enforcement log" subtitle="Most recent account actions" flush>
            <div className="divide-y divide-[var(--line)]">
              {enforcement.length === 0 && (
                <p className="px-4 py-6 text-center text-[11.5px] text-[var(--muted)]">No holds or blocks yet.</p>
              )}
              {enforcement.map((e: any) => (
                <div key={e.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  <Ban size={12} className="mt-0.5 text-[#fb923c]" />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium capitalize">{e.action} · {e.target_masked}</div>
                    <div className="truncate text-[10px] text-[var(--muted)]">
                      {e.reason} · {rel(e.created_at)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: <Building2 size={14} />, label: "Negative UPI registry", value: `${kpis.nur_active} active VPAs`, to: "/app/bank/registry" },
          { icon: <Activity size={14} />, label: "Consent-respecting engine", value: `${kpis.consent_suppressed} subjects excluded`, to: "/app/bank/thresholds" },
          { icon: <FileWarning size={14} />, label: "FIU-IND packages", value: `${kpis.open_rfis} open RFIs`, to: "/app/bank/rfi" },
        ].map((c) => (
          <Link key={c.label} to={c.to} className="panel flex items-center gap-3 px-4 py-3 transition hover:border-[var(--accent-line)]">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-[var(--accent)]">{c.icon}</span>
            <div>
              <div className="text-[11.5px] font-medium">{c.label}</div>
              <div className="text-[10.5px] text-[var(--muted)]">{c.value}</div>
            </div>
            <ArrowRight size={13} className="ml-auto text-[var(--muted)]" />
          </Link>
        ))}
      </div>
    </div>
  );
}
