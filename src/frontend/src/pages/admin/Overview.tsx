import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileWarning,
  Fingerprint,
  Gauge,
  Landmark,
  ListChecks,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi } from "../../lib/hooks";
import { inrCompact, rel, titleCase } from "../../lib/format";
import { BandStat, Panel, Progress, ScoreRing, Spinner, StatBand } from "../../components/ui";
import { LiveTicker } from "../../components/LiveTicker";

export function AdminOverview() {
  const { data, loading } = useApi<any>("/api/admin/overview");
  const { data: feed } = useApi<any>("/api/live/feed?limit=10");

  if (loading && !data) return <Spinner label="Aggregating consortium telemetry…" />;
  if (!data) return null;

  const { kpis, banks, trend, rule_distribution, rfis, consent_uptake, governance } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Financial Intelligence Unit · India</p>
          <h1 className="display mt-2 flex flex-wrap items-center gap-2.5 text-[25px] font-semibold leading-none tracking-tight sm:text-[30px]">
            <Landmark size={20} className="text-[var(--accent)]" /> Consortium oversight
          </h1>
          <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            Macro compliance across participating institutions. Every identifier below is a token —
            this portal has no path to a customer identity.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[rgba(74,222,128,0.3)] bg-[rgba(74,222,128,0.06)] px-3 py-2">
          <ShieldCheck size={15} className="text-[#4ade80]" />
          <div className="leading-tight">
            <div className="text-[11px] font-semibold">PII exposure: 0 fields</div>
            <div className="text-[9.5px] text-[var(--muted)]">token projection enforced</div>
          </div>
        </div>
      </div>

      <StatBand className="hidden 2xl:grid">
        <BandStat label="Institutions" value={kpis.participating_banks} sub="live on the fabric" icon={<Building2 size={13} />} />
        <BandStat label="Avg compliance" value={kpis.avg_compliance} sub="weighted score" tone="accent" icon={<Gauge size={13} />} />
        <BandStat label="Open RFIs" value={kpis.open_rfis} sub={`${kpis.overdue_rfis} overdue`} tone={kpis.overdue_rfis ? "critical" : "low"} icon={<FileWarning size={13} />} />
        <BandStat label="Flagged VPAs" value={kpis.flagged_vpas_active} sub={`${kpis.total_vpas_registered} registered`} tone="high" icon={<ListChecks size={13} />} />
        <BandStat label="Critical alerts" value={kpis.critical_alerts} sub={`${kpis.alerts_under_review} under review`} tone="critical" icon={<AlertTriangle size={13} />} />
        <BandStat label="Subjects" value={kpis.customers_onboarded} sub="tokenised identities" icon={<Fingerprint size={13} />} />
        <BandStat label="Txns screened" value={kpis.txns_screened.toLocaleString("en-IN")} sub={inrCompact(kpis.value_screened)} icon={<TrendingUp size={13} />} />
        <BandStat label="PII fields" value={kpis.pii_fields_exposed} sub={`${kpis.pii_check} raw columns`} tone="low" />
      </StatBand>

      <StatBand className="2xl:hidden">
        <BandStat label="Institutions" value={kpis.participating_banks} sub="live" icon={<Building2 size={13} />} />
        <BandStat label="Avg compliance" value={kpis.avg_compliance} sub="weighted" tone="accent" icon={<Gauge size={13} />} />
        <BandStat label="Open RFIs" value={kpis.open_rfis} sub={`${kpis.overdue_rfis} overdue`} tone={kpis.overdue_rfis ? "critical" : "low"} icon={<FileWarning size={13} />} />
        <BandStat label="Flagged VPAs" value={kpis.flagged_vpas_active} sub={`${kpis.total_vpas_registered} reg.`} tone="high" icon={<ListChecks size={13} />} />
      </StatBand>

      <StatBand className="2xl:hidden">
        <BandStat label="Critical alerts" value={kpis.critical_alerts} sub={`${kpis.alerts_under_review} in review`} tone="critical" icon={<AlertTriangle size={13} />} />
        <BandStat label="Subjects" value={kpis.customers_onboarded} sub="tokenised" icon={<Fingerprint size={13} />} />
        <BandStat label="Txns screened" value={kpis.txns_screened.toLocaleString("en-IN")} sub={inrCompact(kpis.value_screened)} icon={<TrendingUp size={13} />} />
        <BandStat label="PII fields" value={kpis.pii_fields_exposed} sub={`${kpis.pii_check} raw cols`} tone="low" />
      </StatBand>

      <LiveTicker initial={(feed?.events || []).filter((e: any) => e.kind === "txn.ingested")} />

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Panel title="Compliance scorecard" subtitle="KYC freshness · alert SLA · RFI responsiveness · registry participation · threshold hygiene">
          <div className="space-y-3">
            {banks.map((b: any) => (
              <div key={b.code} className="panel-flat p-3">
                <div className="flex items-center gap-3">
                  <ScoreRing value={b.score} size={54} label={b.grade} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] font-semibold">{b.name}</span>
                      <span className="pill pill-muted">{b.kind}</span>
                      <span className="pill pill-muted">{b.accounts} accounts</span>
                      {b.overdue_rfis > 0 && <span className="pill pill-critical">{b.overdue_rfis} overdue RFI</span>}
                    </div>
                    <div className="mt-2 grid grid-cols-5 gap-2">
                      {Object.entries(b.components).map(([k, v]: any) => (
                        <div key={k}>
                          <div className="mb-0.5 truncate text-[8.5px] uppercase tracking-wider text-[var(--muted)]">
                            {k.replace(/_/g, " ")}
                          </div>
                          <Progress value={v} tone={v >= 80 ? "var(--low)" : v >= 55 ? "var(--medium)" : "var(--critical)"} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="hidden shrink-0 text-right sm:block">
                    <div className="mono text-[11px]">{b.open_alerts} alerts</div>
                    <div className="mono text-[10px] text-[var(--muted)]">{b.stale_kyc} stale KYC</div>
                    <div className="mono text-[10px] text-[var(--muted)]">v{b.threshold_version}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Detection volume · 14 days" subtitle="Consortium-wide">
            <div className="h-[170px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#818cf8" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#818cf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={(d) => d.slice(5)} tickLine={false} axisLine={false} />
                  <YAxis
                    allowDecimals={false}
                    width={30}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, (max: number) => Math.ceil((max || 1) * 1.2)]}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="alerts"
                    stroke="var(--accent-2)"
                    fill="url(#g1)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    dot={false}
                    activeDot={{ r: 3.5, strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Governance" subtitle="Platform-level guarantees">
            <div className="space-y-2 text-[11px]">
              <div className="flex items-start gap-2">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#4ade80]" />
                <span className="text-[var(--muted)]">{governance.data_minimisation}</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#4ade80]" />
                <span className="text-[var(--muted)]">
                  Audit chain {governance.audit_chain.valid ? "verified" : "BROKEN"} across {governance.audit_chain.entries} entries.
                </span>
              </div>
              <Link to="/app/admin/security" className="inline-flex items-center gap-1 pt-1 text-[11px] font-medium text-[var(--accent)]">
                Open security posture →
              </Link>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Pattern distribution" subtitle="Live alerts by typology">
          <div className="space-y-2">
            {rule_distribution.slice(0, 6).map((r: any) => {
              const max = Math.max(...rule_distribution.map((x: any) => x.count), 1);
              return (
                <div key={r.rule}>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="truncate pr-2 text-[#c9d6e8]">{r.rule}</span>
                    <span className="mono text-[var(--muted)]">{r.count}</span>
                  </div>
                  <Progress value={(r.count / max) * 100} tone="var(--accent)" />
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="RFI ageing" subtitle="Section 12A queue across banks" flush>
          <div className="max-h-[220px] overflow-y-auto divide-y divide-[var(--line)]">
            {rfis.slice(0, 6).map((r: any) => (
              <div key={r.ref} className="flex items-center gap-2 px-3.5 py-2">
                <span className="mono text-[9.5px] text-[var(--muted)]">{r.ref.split("/").slice(-2).join("/")}</span>
                <span className="text-[10.5px]">{r.bank_code}</span>
                <span className={`pill ml-auto ${r.status === "overdue" ? "pill-critical" : r.status === "submitted" ? "pill-low" : "pill-info"}`}>
                  {titleCase(r.status)}
                </span>
                <span className="text-[9.5px] text-[var(--muted)]">{rel(r.due_at)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Consent uptake" subtitle="DPDP purposes across subjects">
          <div className="space-y-2">
            {Object.entries(consent_uptake).map(([purpose, v]: any) => {
              const total = v.granted + v.denied;
              return (
                <div key={purpose}>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="truncate pr-2 text-[#c9d6e8]">{purpose.replace(/_/g, " ")}</span>
                    <span className="mono text-[var(--muted)]">{v.granted}/{total}</span>
                  </div>
                  <Progress value={(v.granted / total) * 100} tone="var(--low)" />
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
