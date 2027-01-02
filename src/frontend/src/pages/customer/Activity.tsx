import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Fingerprint, History, Radio, ScanSearch, ShieldCheck } from "lucide-react";
import { useApi } from "../../lib/hooks";
import { useLive, type LiveEvent } from "../../lib/auth";
import { dt, inr, inrCompact, rel, titleCase } from "../../lib/format";
import { BandStat, Empty, Panel, Spinner, StatBand } from "../../components/ui";

const KYC_LABEL: Record<string, string> = {
  verified: "Verified",
  re_kyc_due: "Re-KYC due",
  expired: "Expired",
  pending: "Pending",
  rejected: "Rejected",
};

/** Audit details arrive as JSON blobs; render the key facts, not the braces. */
function detailText(raw: string): string {
  if (!raw) return "—";
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const parts = Object.entries(parsed)
        .filter(([k]) => k !== "ip")
        .slice(0, 3)
        .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`);
      return parts.join(" · ");
    }
  } catch {
    /* plain string */
  }
  return raw;
}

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
        <p className="eyebrow">Activity</p>
        <h1 className="display mt-2 text-[25px] font-semibold leading-tight tracking-tight sm:text-[30px]">What the platform can see about you</h1>
        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-[var(--muted)]">
          This is the complete tokenised view: amounts, channels, timestamps and masked counterparties.
          Your full statement stays inside each bank.
        </p>
      </div>

      <StatBand className="hidden sm:grid">
        <BandStat label="Transactions" value={data.summary?.transactions ?? 0} sub="tokenised records" tone="accent" />
        <BandStat label="Value screened" value={inrCompact(data.summary?.value ?? 0)} sub="all channels" />
        <BandStat label="Credits" value={data.summary?.credits ?? 0} sub="inbound" tone="low" />
        <BandStat label="Linked banks" value={(data.summary?.banks || []).length} sub={(data.summary?.banks || []).map((b: any) => b.code).join(" · ")} />
        <BandStat label="Audit entries" value={(data.audit_trail || []).length} sub="about your data" tone="medium" />
      </StatBand>

      <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.025] px-3 py-2">
        <Radio size={13} className={connected ? "text-[var(--accent)]" : "text-[var(--muted)]"} />
        <span className="text-[11.5px] text-[var(--muted)]">
          {connected ? "Streaming your live transactions" : "Reconnecting to the live stream…"}
        </span>
        {liveRows.length > 0 && <span className="pill pill-accent ml-auto">{liveRows.length} new</span>}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Transactions (tokenised)" flush>
          <div className="table-wrap max-h-[520px] overflow-y-auto">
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

      <div className="grid gap-5 xl:grid-cols-[1fr_1.05fr]">
        <Panel title="Audit trail" subtitle="Every action the platform took on your data" flush>
          <div className="max-h-[420px] overflow-y-auto px-4 py-3">
            {(data.audit_trail || []).length === 0 && <Empty title="No audit entries yet" />}
            <ol className="relative space-y-2.5 border-l border-[var(--line)] pl-4">
              {(data.audit_trail || []).map((e: any, i: number) => (
                <li key={`${e.at}-${i}`} className="relative">
                  <span
                    className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full"
                    style={{ background: "var(--accent)" }}
                  />
                  <div className="mono text-[11.5px]">{e.action}</div>
                  <div className="truncate text-[10px] text-[var(--muted)]">{detailText(e.detail)}</div>
                  <div className="text-[9.5px] text-[var(--faint)]">{dt(e.at)} · {rel(e.at)}</div>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-center gap-2 border-t border-[var(--line)] px-4 py-2.5 text-[10px] text-[var(--muted)]">
            <Fingerprint size={11} /> Scoped to your actor id — nobody else's entries appear here.
          </div>
        </Panel>

        <Panel title="KYC footprint" subtitle="Masked status per linked bank" flush>
          <div className="divide-y divide-[var(--line)]">
            {(data.summary?.banks || []).map((b: any) => (
              <div key={b.code} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <span className="flex items-center gap-2 text-[11.5px]">
                  <ShieldCheck size={12} style={{ color: "var(--accent)" }} /> {b.code}
                </span>
                <span className={`pill pill-${b.kyc_status === "verified" ? "low" : b.kyc_status === "expired" ? "critical" : "medium"}`}>
                  {KYC_LABEL[b.kyc_status] ?? titleCase(b.kyc_status)}
                </span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
              <ScanSearch size={11} /> {data.summary?.screenings ?? 0} records screened against the Negative UPI Registry
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
