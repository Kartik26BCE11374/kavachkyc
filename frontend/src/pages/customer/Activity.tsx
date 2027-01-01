import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, History, Radio } from "lucide-react";
import { useApi } from "../../lib/hooks";
import { useLive, type LiveEvent } from "../../lib/auth";
import { dt, inr, rel } from "../../lib/format";
import { Empty, Panel, Spinner } from "../../components/ui";

export function CustomerActivity() {
  const { data, loading } = useApi<any>("/api/customer/activity");
  const { events, connected } = useLive();
  const [liveRows, setLiveRows] = useState<any[]>([]);

  useEffect(() => {
    const mine = events.filter((e) => e.type === "txn" && e.direction) as LiveEvent[];
    if (!mine.length) return;
    setLiveRows((prev) => {
      const seen = new Set(prev.map((r) => r.ref));
      const fresh = mine.filter((e) => !seen.has(e.ref)).map((e) => ({
        ref: e.ref,
        ts: e.at,
        direction: e.direction,
        amount: e.amount,
        channel: e.channel,
        counterparty_vpa_masked: e.counterparty,
        purpose_code: e.purpose,
        bank_code: e.bank_code,
        live: true,
      }));
      return [...fresh, ...prev].slice(0, 60);
    });
  }, [events]);

  if (loading && !data) return <Spinner label="Loading your tokenised activity…" />;
  if (!data) return null;

  const rows = [...liveRows, ...data.transactions];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Activity</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-tight">What the platform can see about you</h1>
        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-[var(--muted)]">
          This is the complete tokenised view: amounts, channels, timestamps and masked counterparties.
          Your full statement stays inside each bank.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.025] px-3 py-2">
        <Radio size={13} className={connected ? "text-[var(--accent)]" : "text-[var(--muted)]"} />
        <span className="text-[11.5px] text-[var(--muted)]">
          {connected ? "Streaming your live transactions" : "Reconnecting to the live stream…"}
        </span>
        {liveRows.length > 0 && <span className="pill pill-accent ml-auto">{liveRows.length} new</span>}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Transactions (tokenised)" flush>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Bank</th>
                  <th>Direction</th>
                  <th className="text-right">Amount</th>
                  <th>Channel</th>
                  <th>Counterparty</th>
                  <th>Purpose</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <Empty title="No transactions yet" />
                    </td>
                  </tr>
                )}
                {rows.slice(0, 60).map((t: any, i: number) => (
                  <tr key={`${t.ref}-${i}`} className={t.live ? "flash-row row-hover" : "row-hover"}>
                    <td className="mono text-[11px] text-[var(--muted)]">{dt(t.ts)}</td>
                    <td>
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px]">{t.bank_code}</span>
                    </td>
                    <td>
                      <span className="flex items-center gap-1 text-[11.5px]">
                        {t.direction === "IN" ? (
                          <ArrowDownLeft size={12} className="text-[#4ade80]" />
                        ) : (
                          <ArrowUpRight size={12} className="text-[#fb923c]" />
                        )}
                        {t.direction}
                      </span>
                    </td>
                    <td className="mono text-right text-[12px]">{inr(t.amount)}</td>
                    <td className="text-[11.5px] text-[var(--muted)]">{t.channel}</td>
                    <td className="mono text-[11px] text-[var(--muted)]">{t.counterparty_vpa_masked}</td>
                    <td className="text-[11px] text-[var(--muted)]">{t.purpose_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Consent events" subtitle="Audit-linked" flush>
          <div className="max-h-[560px] overflow-y-auto px-4 py-3">
            {data.consent_events.length === 0 && <Empty title="No consent changes" />}
            <ol className="relative space-y-3 border-l border-[var(--line)] pl-4">
              {data.consent_events.map((e: any, i: number) => (
                <li key={i} className="relative">
                  <span
                    className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full"
                    style={{ background: e.action === "granted" ? "var(--low)" : "var(--high)" }}
                  />
                  <div className="text-[11.5px] font-medium">
                    {e.purpose.replace(/_/g, " ")} · {e.action}
                  </div>
                  <div className="text-[10px] text-[var(--muted)]">{rel(e.at)}</div>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-center gap-2 border-t border-[var(--line)] px-4 py-2.5 text-[10px] text-[var(--muted)]">
            <History size={11} /> Every event is hash-chained and shown to the regulator on request.
          </div>
        </Panel>
      </div>
    </div>
  );
}
