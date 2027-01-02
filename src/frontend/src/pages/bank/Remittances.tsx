import { useState } from "react";
import { Calculator, Globe2, ShieldAlert } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { dt, inr, inrCompact, severityClass } from "../../lib/format";
import { Button, Empty, Field, Panel, Spinner, Stat, useToast } from "../../components/ui";

export function BankRemittances() {
  const { data, loading } = useApi<any>("/api/bank/remittances");
  const [form, setForm] = useState({ amount: "680000", country: "AE", purpose_code: "GIFT" });
  const [verdict, setVerdict] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading remittance metadata…" />;
  if (!data) return null;

  const flagged = data.remittances.filter((r: any) => r.flags.length > 0);

  const screen = async () => {
    setBusy(true);
    try {
      setVerdict(
        await api<any>("/api/bank/remittance/screen", {
          body: { amount: Number(form.amount), country: form.country, purpose_code: form.purpose_code },
        })
      );
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Cross-border</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Remittance metadata screening</h1>
        <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
          Only metadata is evaluated — amount, corridor, purpose code and channel. No beneficiary name or
          account number reaches the platform.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Outward remittances" value={data.remittances.length} sub="in the review window" icon={<Globe2 size={14} />} />
        <Stat label="Flagged" value={flagged.length} sub="at least one anomaly" tone="high" icon={<ShieldAlert size={14} />} />
        <Stat label="LRS line" value={inrCompact(data.lrs_threshold)} sub="declaration threshold" />
        <Stat label="Watch-list corridors" value={data.high_risk_countries.length} sub={data.high_risk_countries.join(", ")} tone="medium" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Panel title="Remittance book" subtitle="Newest first" flush>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Subject</th>
                  <th>Corridor</th>
                  <th className="text-right">Amount</th>
                  <th>Purpose</th>
                  <th>Flags</th>
                  <th>Risk</th>
                </tr>
              </thead>
              <tbody>
                {data.remittances.length === 0 && (
                  <tr><td colSpan={7}><Empty title="No cross-border activity" /></td></tr>
                )}
                {data.remittances.map((r: any) => (
                  <tr key={r.ref} className="row-hover">
                    <td className="mono text-[10.5px] text-[var(--muted)]">{dt(r.ts)}</td>
                    <td className="text-[11.5px]">{r.display_name}</td>
                    <td>
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px]">IN → {r.origin_country}</span>
                    </td>
                    <td className="mono text-right text-[11.5px]">{inr(r.amount)}</td>
                    <td className="text-[10.5px] text-[var(--muted)]">{r.purpose_code}</td>
                    <td className="max-w-[240px]">
                      {r.flags.length === 0 ? (
                        <span className="text-[10px] text-[var(--muted)]">—</span>
                      ) : (
                        <span className="text-[10px] text-[#fcd34d]">{r.flags.join(" · ")}</span>
                      )}
                    </td>
                    <td><span className={severityClass(r.risk)}>{r.risk}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Pre-release screen" subtitle="Score a remittance before it leaves">
            <div className="space-y-3">
              <Field label="Amount (₹)">
                <input className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Corridor">
                  <select className="select" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                    {["AE", "SG", "US", "GB", "KY", "PA", "NG", "RU"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Purpose code">
                  <select className="select" value={form.purpose_code} onChange={(e) => setForm({ ...form, purpose_code: e.target.value })}>
                    {["GIFT", "EDUCATION", "TRADE", "MEDICAL", "FAMILY"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Button variant="primary" className="w-full" loading={busy} onClick={screen}>
                <Calculator size={13} /> Evaluate
              </Button>
            </div>

            {verdict && (
              <div className="fade-up mt-3 rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[var(--muted)]">Verdict</span>
                  <span className={severityClass(verdict.severity)}>{verdict.severity}</span>
                </div>
                <div className="mono mt-1 text-[20px] font-semibold">{verdict.score}/100</div>
                <div className="mt-2 space-y-1">
                  {verdict.checks.map((c: any) => (
                    <div key={c.check} className="flex items-start gap-1.5 text-[10.5px]">
                      <span className={c.triggered ? "text-[#fda4af]" : "text-[#4ade80]"}>{c.triggered ? "●" : "○"}</span>
                      <span className={c.triggered ? "text-[#fecdd3]" : "text-[var(--muted)]"}>
                        {c.check} — {c.detail}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 rounded-lg bg-white/5 px-2 py-1.5 text-[10.5px] text-[var(--muted)]">
                  Recommendation: <b className="text-[var(--text)]">{verdict.recommendation}</b>
                </div>
              </div>
            )}
          </Panel>

          <Panel title="How the corridor score works" subtitle="Deterministic, auditable">
            <ul className="space-y-1.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
              <li>• Watch-list jurisdiction adds 30 points.</li>
              <li>• Amount parked just under the LRS line adds 30.</li>
              <li>• Purpose/value mismatch (GIFT or TRADE above ₹5L) adds 30.</li>
              <li>• Amount inside the sub-threshold band adds 30.</li>
              <li>• Every evaluation is logged with the threshold version used.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
