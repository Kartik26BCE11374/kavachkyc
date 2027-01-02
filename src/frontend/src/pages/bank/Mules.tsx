import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Gauge,
  Network,
  Search,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Users,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { inr, inrCompact, rel, titleCase } from "../../lib/format";
import { Empty, Panel, Progress, ScoreRing, Spinner, Stat, StatBand, BandStat, Button, useToast } from "../../components/ui";

const BAND_TONE: Record<string, "critical" | "high" | "medium" | "low"> = {
  confirmed: "critical",
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
};

export function BankMules() {
  const { data, loading, reload } = useApi<any>("/api/bank/mules");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const toast = useToast();

  const accounts: any[] = data?.accounts ?? [];
  const shown = useMemo(() => {
    if (!query.trim()) return accounts;
    const needle = query.trim().toLowerCase();
    return accounts.filter((a) =>
      [a.name, a.account_masked, a.token, a.pan_masked].some((v) => String(v || "").toLowerCase().includes(needle))
    );
  }, [accounts, query]);

  if (loading && !data) return <Spinner label="Scoring accounts for mule behaviour…" />;
  if (!data) return null;

  const focus = accounts.find((a) => a.customer_id === selected) ?? accounts[0];
  const summary = data.summary;

  const hold = async (account: any) => {
    setBusy(account.customer_id);
    try {
      const alerts = await api<any>("/api/bank/alerts", { method: "GET" });
      const match = (alerts.alerts || []).find(
        (a: any) => a.customer_id === account.customer_id && ["open", "under_review"].includes(a.status)
      );
      if (!match) {
        toast.push("No open alert on this account — nothing to place on hold", "err");
        return;
      }
      await api(`/api/bank/alerts/${match.id}/action`, {
        body: { action: "hold", reason: `Mule detection review — score ${account.score}` },
      });
      toast.push(`${account.account_masked} placed on hold`, "ok");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Consortium intelligence</p>
          <h1 className="display mt-2 text-[25px] font-semibold leading-tight tracking-tight sm:text-[30px]">
            Mule account detection
          </h1>
          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-[var(--muted)]">
            Accounts that collect from many senders and forward the value onward. Scored on tokenised
            metadata only over the last {summary.window_days} days — no raw counterparty identity reaches this
            screen.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.02] px-2.5 py-1.5">
          <Search size={13} className="text-[var(--muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account or token"
            className="w-52 bg-transparent text-[12px] outline-none placeholder:text-[var(--faint)]"
          />
        </div>
      </div>

      <StatBand className="hidden sm:grid">
        <BandStat label="Accounts scored" value={summary.accounts} sub="held at this bank" />
        <BandStat label="Confirmed mules" value={summary.confirmed} sub="behaviour + flag" tone="critical" />
        <BandStat label="Suspects" value={summary.suspects} sub="signals, unconfirmed" tone="high" />
        <BandStat label="Registry-linked" value={summary.nur_linked} sub="touch a listed VPA" tone="medium" />
        <BandStat label="Value forwarded" value={inrCompact(summary.value_forwarded)} sub="from confirmed mules" tone="accent" />
      </StatBand>

      <div className="grid gap-3 sm:grid-cols-3 sm:gap-3 xl:hidden">
        <Stat label="Confirmed" value={summary.confirmed} tone="critical" icon={<ShieldAlert size={14} />} />
        <Stat label="Suspects" value={summary.suspects} tone="high" icon={<Users size={14} />} />
        <Stat label="Value forwarded" value={inrCompact(summary.value_forwarded)} tone="accent" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Panel title="Detection queue" subtitle="Worst score first" flush>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Verdict</th>
                  <th className="text-right">Score</th>
                  <th className="text-right">Senders</th>
                  <th className="text-right">Forwarded</th>
                  <th>Signals</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <Empty title="No account matches" hint="Try a masked account number or a token prefix." />
                    </td>
                  </tr>
                )}
                {shown.map((a) => (
                  <tr
                    key={a.customer_id}
                    className="row-hover cursor-pointer"
                    onClick={() => setSelected(a.customer_id)}
                    style={focus?.customer_id === a.customer_id ? { background: "rgba(255,255,255,0.03)" } : undefined}
                  >
                    <td>
                      <div className="text-[12px] font-medium">{a.name}</div>
                      <div className="mono text-[10px] text-[var(--muted)]">{a.account_masked}</div>
                    </td>
                    <td>
                      <span className={`pill pill-${BAND_TONE[a.band]}`}>{titleCase(a.band)}</span>
                    </td>
                    <td className="mono text-right text-[12px]">{a.score}</td>
                    <td className="mono text-right text-[11.5px] text-[var(--muted)]">{a.senders}</td>
                    <td className="mono text-right text-[11.5px]">{inrCompact(a.out_total)}</td>
                    <td className="max-w-[240px] truncate text-[11px] text-[var(--muted)]">
                      {a.signals[0] || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {focus ? (
          <Panel
            title={focus.name}
            subtitle={`${focus.account_masked} · ${titleCase(focus.kyc_status)} KYC · ${titleCase(focus.risk_band)} risk band`}
            action={<ScoreRing value={focus.score} size={52} />}
          >
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`pill pill-${BAND_TONE[focus.band]}`}>{titleCase(focus.band)}</span>
                {focus.is_dummy && <span className="pill">demo dataset</span>}
                {focus.vpas.map((v: string) => (
                  <span key={v} className="pill pill-high mono text-[10px]">{v}</span>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-2.5">
                  <div className="flex items-center gap-1 text-[9.5px] uppercase tracking-[0.12em] text-[var(--muted)]">
                    <ArrowDownLeft size={11} /> Credited
                  </div>
                  <div className="mono mt-1 text-[15px]">{inr(focus.in_total)}</div>
                  <div className="text-[10px] text-[var(--muted)]">{focus.credits} txn · {focus.senders} senders</div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-2.5">
                  <div className="flex items-center gap-1 text-[9.5px] uppercase tracking-[0.12em] text-[var(--muted)]">
                    <ArrowUpRight size={11} /> Forwarded
                  </div>
                  <div className="mono mt-1 text-[15px]">{inr(focus.out_total)}</div>
                  <div className="text-[10px] text-[var(--muted)]">{focus.debits} txn · {focus.receivers} beneficiaries</div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10.5px] text-[var(--muted)]">
                  <span>Pass-through ratio</span>
                  <span className="mono">{Math.round(focus.forward_ratio * 100)}%</span>
                </div>
                <Progress
                  value={Math.min(100, focus.forward_ratio * 100)}
                  tone={focus.forward_ratio >= 0.55 ? "var(--critical)" : "var(--accent)"}
                />
              </div>

              <div>
                <div className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                  Evidence
                </div>
                <ul className="space-y-1.5">
                  {focus.signals.length === 0 && (
                    <li className="text-[11.5px] text-[var(--muted)]">No mule signals in this window.</li>
                  )}
                  {focus.signals.map((s: string) => (
                    <li key={s} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-[var(--text-2)]">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ background: "var(--critical)" }} />
                      {s}
                    </li>
                  ))}
                </ul>
              </div>

              {focus.limit && (
                <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)]">
                    <span className="flex items-center gap-1"><Gauge size={11} /> Daily limit</span>
                    <span className="mono">{inr(focus.limit.daily_limit)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-[var(--muted)]">
                    <span>Used today</span>
                    <span className="mono">{inr(focus.limit.used_today)}</span>
                  </div>
                  <div className="mt-1.5">
                    <Progress
                      value={focus.limit.utilisation * 100}
                      tone={focus.limit.status === "breached" ? "var(--critical)" : "var(--accent)"}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                <span className="text-[10px] text-[var(--muted)]">
                  Last activity {focus.last_activity ? rel(focus.last_activity) : "—"}
                </span>
                <Button onClick={() => hold(focus)} disabled={busy === focus.customer_id}>
                  <Snowflake size={13} /> Hold account
                </Button>
              </div>
            </div>
          </Panel>
        ) : (
          <Panel title="Account detail">
            <Empty title="Pick an account" hint="Select a row to see the evidence behind its score." />
          </Panel>
        )}
      </div>

      <Panel title="Detection controls" subtitle="Fixed for this bank — every score above is reproducible from these">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Fan-in", `≥ ${data.controls.fan_in_min} distinct senders`, <Users key="u" size={13} />],
            ["Pass-through", `≥ ${Math.round(data.controls.pass_through_ratio * 100)}% of credits`, <Network key="n" size={13} />],
            ["Window", `${data.controls.window_days} days rolling`, <ShieldCheck key="s" size={13} />],
            ["Velocity", `${data.controls.velocity_day} txns on one day`, <Gauge key="g" size={13} />],
          ].map(([label, value, icon]) => (
            <div key={String(label)} className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-white/[0.02] px-3 py-2.5">
              <span className="text-[var(--accent)]">{icon as React.ReactNode}</span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium">{label}</div>
                <div className="mono truncate text-[10px] text-[var(--muted)]">{value}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
