import { useState } from "react";
import { Download, Info, Lock, ShieldCheck, Sparkles, ToggleLeft } from "lucide-react";
import { api, download } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { rel, titleCase } from "../../lib/format";
import { Button, Empty, Panel, Spinner, Toggle, useToast } from "../../components/ui";

const CATEGORY_TONE: Record<string, string> = {
  "Core service": "pill pill-info",
  "Fraud protection": "pill pill-accent",
  Statutory: "pill pill-medium",
  Optional: "pill pill-muted",
};

export function CustomerConsents() {
  const { data, loading, reload } = useApi<any>("/api/customer/consents");
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading consent record…" />;
  if (!data) return null;

  const state: Record<string, boolean> = {};
  data.consents.forEach((c: any) => (state[c.purpose] = !!c.granted));

  const toggle = async (purpose: string, granted: boolean) => {
    setBusy(purpose);
    try {
      const res = await api<any>("/api/customer/consents", { body: { purpose, granted } });
      toast.push(res.effect || `${titleCase(purpose)} ${granted ? "granted" : "withdrawn"}`, granted ? "ok" : "info");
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
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">DPDP Act 2023</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Consent, purpose by purpose</h1>
          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-[var(--muted)]">
            Every toggle is a separate lawful basis. Withdrawing cross-bank correlation removes your
            tokenised metadata from multi-bank analysis immediately — each bank still screens your
            activity on its own.
          </p>
        </div>
        <Button onClick={() => download("/api/customer/export", "kavachkyc-my-data.json")}>
          <Download size={13} /> Export my data
        </Button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Active consents" subtitle="Changes are effective instantly and appended to the audit chain">
          <div className="space-y-2.5">
            {data.purposes.map((p: any) => {
              const on = !!state[p.key];
              return (
                <div key={p.key} className="panel-flat flex items-start gap-3 p-3.5">
                  <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-white/[0.04]">
                    {p.locked ? <Lock size={13} className="text-[var(--muted)]" /> : <ToggleLeft size={13} style={{ color: "var(--accent)" }} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] font-semibold">{p.label}</span>
                      <span className={CATEGORY_TONE[p.category] || "pill pill-muted"}>{p.category}</span>
                      {p.locked && <span className="pill pill-muted">Required</span>}
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">{p.desc}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Toggle
                      on={on}
                      locked={p.locked || busy === p.key}
                      onChange={(next) => toggle(p.key, next)}
                      label={p.label}
                    />
                    <span className="text-[9.5px] text-[var(--muted)]">{on ? "granted" : "withdrawn"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Why this matters" subtitle="Privacy as an engineering property, not a promise">
            <div className="space-y-3 text-[11.5px] leading-relaxed text-[#b6c4d8]">
              <p className="flex gap-2">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#4ade80]" />
                Withdrawing a purpose blocks the matching processing path in the backend, not just a label in the UI.
              </p>
              <p className="flex gap-2">
                <Sparkles size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                Cross-bank correlation works on tokens: your PAN never leaves a bank's vault, yet split
                transfers are still caught.
              </p>
              <p className="flex gap-2">
                <Info size={14} className="mt-0.5 shrink-0 text-[#7dd3fc]" />
                Statutory reporting (PMLA) survives withdrawal by law — but you are told, and the basis is
                recorded in every RFI package.
              </p>
            </div>
          </Panel>

          <Panel title="Consent audit trail" subtitle="Immutable, newest first" flush>
            <div className="max-h-[340px] overflow-y-auto px-4 py-3">
              {data.history.length === 0 && <Empty title="No consent events yet" />}
              <ol className="relative space-y-3 border-l border-[var(--line)] pl-4">
                {data.history.map((h: any, i: number) => (
                  <li key={i} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full"
                      style={{ background: h.action === "granted" ? "var(--low)" : "var(--high)" }}
                    />
                    <div className="text-[11.5px] font-medium">
                      {titleCase(h.purpose)} · {h.action}
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">
                      {rel(h.at)} · by {h.actor}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
