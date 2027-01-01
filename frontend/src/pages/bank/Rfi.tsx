import { useState } from "react";
import { CheckCircle2, Download, FileText, Send, ShieldCheck } from "lucide-react";
import { api, download } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { dateOnly, rel, statusClass, titleCase, truncate } from "../../lib/format";
import { Button, Empty, Field, Modal, Panel, Spinner, useToast } from "../../components/ui";

const DEFAULT_ITEMS = [
  "Beneficiary KYC extract",
  "Source-of-funds declaration",
  "Tokenised transaction extract",
  "Device and IP attribution",
];

export function BankRfi() {
  const { data, loading, reload } = useApi<any>("/api/bank/rfis");
  const { data: customers } = useApi<any>("/api/bank/customers");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [form, setForm] = useState({ customer_id: "", due_days: 7, items: [...DEFAULT_ITEMS] });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading RFI register…" />;
  if (!data) return null;

  const create = async () => {
    setBusy(true);
    try {
      const res = await api<any>("/api/bank/rfis", {
        body: { customer_id: Number(form.customer_id), requested_items: form.items, due_days: form.due_days },
      });
      toast.push(`Generated ${res.ref}`, "ok");
      setCreateOpen(false);
      reload(true);
      setDetailId(res.id);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (id: number) => {
    try {
      const res = await api<any>(`/api/bank/rfis/${id}/submit`, { method: "POST" });
      toast.push(`${res.ref} submitted to FIU-IND`, "ok");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Regulatory response</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">FIU-IND · Section 12A RFI packages</h1>
          <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            Auto-assembled from tokenised evidence with the exact threshold version in force. Identity
            annexures stay in the bank vault and travel out-of-band.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <FileText size={13} /> Generate package
        </Button>
      </div>

      <Panel flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Subject</th>
                <th>Section</th>
                <th>Status</th>
                <th>Due</th>
                <th>Prepared by</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.rfis.length === 0 && (
                <tr><td colSpan={7}><Empty title="No RFIs yet" hint="Generate one from an alert or with the button above." /></td></tr>
              )}
              {data.rfis.map((r: any) => (
                <tr key={r.id} className="row-hover">
                  <td className="mono text-[11px]">{r.ref}</td>
                  <td>
                    <div className="text-[11.5px]">{r.display_name}</div>
                    <div className="mono text-[9.5px] text-[var(--muted)]">{truncate(r.token, 18)}</div>
                  </td>
                  <td className="text-[11px]">{r.section}</td>
                  <td><span className={statusClass(r.status)}>{titleCase(r.status)}</span></td>
                  <td>
                    <div className="text-[10.5px]">{dateOnly(r.due_at)}</div>
                    <div className={`text-[9.5px] ${r.days_to_due < 0 ? "text-[#fda4af]" : r.days_to_due <= 3 ? "text-[#fcd34d]" : "text-[var(--muted)]"}`}>
                      {r.days_to_due < 0 ? `${Math.abs(r.days_to_due)}d overdue` : `${r.days_to_due}d left`}
                    </div>
                  </td>
                  <td className="text-[10.5px] text-[var(--muted)]">{r.officer}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" onClick={() => setDetailId(r.id)}>Open</Button>
                      <Button size="sm" onClick={() => download(`/api/bank/rfis/${r.id}/download`, `${r.ref.replace(/\//g, "_")}.json`)}>
                        <Download size={10} />
                      </Button>
                      {r.status !== "submitted" && (
                        <Button size="sm" variant="primary" onClick={() => submit(r.id)}>
                          <Send size={10} /> Submit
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Generate a Section 12A package">
        <div className="space-y-3">
          <Field label="Subject" hint="Only customers linked to your institution are selectable.">
            <select className="select" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">Select a customer…</option>
              {(customers?.customers || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.display_name} · {truncate(c.token, 14)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Response due in (days)">
            <input className="input" type="number" min={1} max={30} value={form.due_days} onChange={(e) => setForm({ ...form, due_days: Number(e.target.value) })} />
          </Field>
          <div>
            <span className="label">Information requested</span>
            <div className="space-y-1">
              {DEFAULT_ITEMS.map((item) => (
                <label key={item} className="flex items-center gap-2 text-[11.5px] text-[#c9d6e8]">
                  <input
                    type="checkbox"
                    checked={form.items.includes(item)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        items: e.target.checked ? [...form.items, item] : form.items.filter((i) => i !== item),
                      })
                    }
                  />
                  {item}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} disabled={!form.customer_id} onClick={create}>
              Assemble package
            </Button>
          </div>
        </div>
      </Modal>

      <RfiDetail id={detailId} onClose={() => setDetailId(null)} onSubmit={submit} />
    </div>
  );
}

function RfiDetail({ id, onClose, onSubmit }: { id: number | null; onClose: () => void; onSubmit: (id: number) => void }) {
  const { data } = useApi<any>(id ? `/api/bank/rfis/${id}` : null, [id]);
  if (!id) return null;
  return (
    <Modal open={!!id} onClose={onClose} title={data ? data.rfi.ref : "Loading package…"} width="max-w-4xl">
      {!data ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={statusClass(data.rfi.status)}>{titleCase(data.rfi.status)}</span>
            <span className="pill pill-muted">due {dateOnly(data.rfi.due_at)}</span>
            <span className="pill pill-muted">created {rel(data.rfi.created_at)}</span>
            <span className="pill pill-accent">SHA-256 {data.package_hash.slice(0, 12)}…</span>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <ShieldCheck size={11} /> Package contents
            </div>
            <div className="grid gap-2 text-[11px] sm:grid-cols-2">
              <div><span className="text-[var(--muted)]">Authority:</span> {data.package.header.authority}</div>
              <div><span className="text-[var(--muted)]">Legal basis:</span> {data.package.header.legal_basis}</div>
              <div><span className="text-[var(--muted)]">Subject token:</span> <span className="mono">{truncate(data.package.subject.customer_token, 20)}</span></div>
              <div><span className="text-[var(--muted)]">PAN:</span> {data.package.subject.pan_masked}</div>
              <div><span className="text-[var(--muted)]">Threshold version:</span> {data.package.reporting_entity.threshold_version}</div>
              <div><span className="text-[var(--muted)]">Consent basis:</span> {data.package.consent_basis.purpose} ({data.package.consent_basis.granted ? "granted" : "withdrawn — statutory override"})</div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Risk findings ({data.package.risk_findings.length})
            </div>
            <div className="space-y-1.5">
              {data.package.risk_findings.map((f: any, i: number) => (
                <div key={i} className="rounded-lg border border-[var(--line)] bg-white/[0.02] px-2.5 py-2">
                  <div className="flex items-center gap-2 text-[11px] font-medium">
                    <span className="mono text-[10px] text-[var(--muted)]">{f.rule}</span> {f.title}
                    <span className="pill pill-muted ml-auto">score {f.score}</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--muted)]">{f.narrative}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Tokenised extract ({data.package.tokenised_transaction_extract.length} rows)
            </div>
            <div className="max-h-[200px] overflow-y-auto rounded-lg border border-[var(--line)]">
              <table className="data">
                <thead><tr><th>Ref</th><th>When</th><th>Bank</th><th className="text-right">Amount</th><th>Counterparty</th></tr></thead>
                <tbody>
                  {data.package.tokenised_transaction_extract.slice(0, 12).map((t: any) => (
                    <tr key={t.ref}>
                      <td className="mono text-[10px]">{t.ref}</td>
                      <td className="text-[10px] text-[var(--muted)]">{t.ts?.slice(0, 16)}</td>
                      <td className="text-[10px]">{t.bank_code}</td>
                      <td className="mono text-right text-[10.5px]">₹{Math.round(t.amount).toLocaleString("en-IN")}</td>
                      <td className="mono text-[10px] text-[var(--muted)]">{t.counterparty_vpa_masked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line)] bg-white/[0.02] p-2.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
            <b className="text-[var(--text)]">Attestation.</b> {data.package.attestation.declaration}
          </div>

          <div className="flex justify-end gap-2">
            <Button onClick={() => download(`/api/bank/rfis/${id}/download`, `${data.rfi.ref.replace(/\//g, "_")}.json`)}>
              <Download size={12} /> Download JSON
            </Button>
            {data.rfi.status !== "submitted" && (
              <Button variant="primary" onClick={() => onSubmit(id)}>
                <CheckCircle2 size={12} /> Mark submitted
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
