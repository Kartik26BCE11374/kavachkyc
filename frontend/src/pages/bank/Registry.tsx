import { useState } from "react";
import { Ban, CheckCircle2, ListChecks, Plus, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { dt, inr, rel, statusClass, titleCase } from "../../lib/format";
import { Button, Empty, Field, Modal, Panel, Spinner, Stat, useToast } from "../../components/ui";

export function BankRegistry() {
  const { data, loading, reload } = useApi<any>("/api/bank/nur");
  const [vpa, setVpa] = useState("");
  const [result, setResult] = useState<any>(null);
  const [screening, setScreening] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ vpa: "", category: "Mule account", reason: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading registry…" />;
  if (!data) return null;

  const screen = async () => {
    if (!vpa.includes("@")) {
      toast.push("Enter a full UPI VPA (name@handle)", "err");
      return;
    }
    setScreening(true);
    try {
      setResult(await api<any>("/api/bank/nur/screen", { body: { vpa } }));
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setScreening(false);
    }
  };

  const add = async () => {
    setBusy(true);
    try {
      const res = await api<any>("/api/bank/nur", { body: form });
      toast.push(`${res.vpa_masked} listed · ${res.exposure_txns} exposures found`, "ok");
      setAddOpen(false);
      setForm({ vpa: "", category: "Mule account", reason: "" });
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (id: number, status: string) => {
    try {
      await api(`/api/bank/nur/${id}`, { method: "PATCH", body: { status } });
      toast.push(`Registry entry ${status}`, "ok");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    }
  };

  const active = data.entries.filter((e: any) => e.status === "active").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Consortium intelligence</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Negative UPI Registry</h1>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">
            One bank's confirmed mule is every bank's block. VPAs are stored tokenised — the registry itself
            never becomes a PII honeypot.
          </p>
        </div>
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <Plus size={13} /> Report a VPA
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Active entries" value={active} sub={`${data.entries.length} total registered`} tone="critical" icon={<ShieldAlert size={14} />} />
        <Stat label="Exposure in your bank" value={data.exposure_txns} sub="transactions touching listed VPAs" tone="high" />
        <Stat label="Sources" value={new Set(data.entries.map((e: any) => e.reported_by_code || "NPCI")).size} sub="banks + NPCI feeds" icon={<ListChecks size={14} />} />
      </div>

      <Panel title="Screen a VPA" subtitle="Real-time check before you release a credit">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[260px] flex-1">
            <Field label="UPI VPA">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  className="input pl-8"
                  placeholder="e.g. sunita.mule@okhdfcbank"
                  value={vpa}
                  onChange={(e) => setVpa(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && screen()}
                />
              </div>
            </Field>
          </div>
          <Button onClick={screen} loading={screening}>Screen</Button>
          <Button variant="ghost" onClick={() => { setVpa("sunita.mule@okhdfcbank"); setResult(null); }}>Use sample</Button>
        </div>

        {result && (
          <div className="fade-up mt-4">
            {result.listed ? (
              <div className="rounded-xl border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.08)] p-3.5">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#fda4af]">
                  <ShieldAlert size={14} /> LISTED · {result.vpa_masked}
                </div>
                <div className="mt-1 text-[11.5px] text-[#fecdd3]">
                  {result.entry.category} · {result.entry.reason}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[10.5px] text-[#fecdd3]/80">
                  <span className="pill pill-muted">status {result.entry.status}</span>
                  <span className="pill pill-muted">source {result.entry.source}</span>
                  <span className="pill pill-muted">{result.exposure.length} exposures · {inr(result.exposure_value)}</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[rgba(74,222,128,0.3)] bg-[rgba(74,222,128,0.07)] p-3.5">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#86efac]">
                  <ShieldCheck size={14} /> Not on the registry · {result.vpa_masked}
                </div>
                <div className="mt-1 text-[11px] text-[#86efac]/80">
                  No consortium entry. This is not an acquittal — screen against your own lists too.
                </div>
              </div>
            )}
            {result.exposure.length > 0 && (
              <div className="mt-2 table-wrap rounded-lg border border-[var(--line)]">
                <table className="data">
                  <thead>
                    <tr><th>Ref</th><th>When</th><th className="text-right">Amount</th><th>Direction</th></tr>
                  </thead>
                  <tbody>
                    {result.exposure.map((t: any) => (
                      <tr key={t.ref}>
                        <td className="mono text-[10.5px]">{t.ref}</td>
                        <td className="text-[10.5px] text-[var(--muted)]">{dt(t.ts)}</td>
                        <td className="mono text-right text-[11px]">{inr(t.amount)}</td>
                        <td className="text-[10.5px]">{t.direction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel title="Registry entries" subtitle="Shared across participating institutions" flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>VPA (masked)</th>
                <th>Category</th>
                <th>Reason</th>
                <th>Source</th>
                <th>Status</th>
                <th>Added</th>
                <th className="text-right">Controls</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.length === 0 && (
                <tr><td colSpan={7}><Empty title="Registry is empty" /></td></tr>
              )}
              {data.entries.map((e: any) => (
                <tr key={e.id} className="row-hover">
                  <td className="mono text-[11px]">{e.vpa_masked}</td>
                  <td className="text-[11.5px]">{e.category}</td>
                  <td className="max-w-[280px] truncate text-[10.5px] text-[var(--muted)]" title={e.reason}>{e.reason}</td>
                  <td className="text-[10.5px] text-[var(--muted)]">{e.reported_by_code || e.source}</td>
                  <td><span className={statusClass(e.status === "active" ? "open" : e.status === "blocked" ? "blocked" : "cleared")}>{titleCase(e.status)}</span></td>
                  <td className="text-[10.5px] text-[var(--muted)]">{rel(e.added_at)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      {e.status !== "blocked" && (
                        <Button size="sm" variant="danger" onClick={() => setStatus(e.id, "blocked")}>
                          <Ban size={10} /> Block
                        </Button>
                      )}
                      {e.status !== "active" && (
                        <Button size="sm" onClick={() => setStatus(e.id, "active")}>
                          <ShieldAlert size={10} /> Re-arm
                        </Button>
                      )}
                      {e.status === "active" && (
                        <Button size="sm" onClick={() => setStatus(e.id, "cleared")}>
                          <CheckCircle2 size={10} /> Clear
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Report a VPA to the consortium registry">
        <div className="space-y-3">
          <Field label="UPI VPA" hint="Tokenised on write — the platform stores only the token and a masked label.">
            <input className="input" value={form.vpa} onChange={(e) => setForm({ ...form, vpa: e.target.value })} placeholder="name@handle" />
          </Field>
          <Field label="Category">
            <select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {["Mule account", "Fake merchant QR", "Cyber fraud proceeds", "Account takeover", "Loan-app extortion", "Chargeback abuse"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Reason" hint="Visible to other banks' Principal Officers.">
            <textarea className="input" rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} disabled={!form.vpa.includes("@") || form.reason.length < 6} onClick={add}>
              Report & re-screen
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
